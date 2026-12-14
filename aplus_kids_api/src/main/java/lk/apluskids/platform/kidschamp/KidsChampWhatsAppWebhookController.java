package lk.apluskids.platform.kidschamp;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.interceptor.TransactionAspectSupport;
import org.springframework.web.bind.annotation.*;

/** Meta Cloud API delivery callback. Configure the verification token and app secret before registering this URL in Meta. */
@RestController
@RequestMapping("/api/v1/webhooks/whatsapp")
class KidsChampWhatsAppWebhookController {
    private final KidsChampMessageRecipientRepository recipients;
    private final KidsChampWhatsAppCampaignStatus campaignStatus;
    private final KidsChampWhatsAppAdminService whatsapp;
    private final KidsChampAdminService admin;
    private final ObjectMapper mapper = new ObjectMapper();

    KidsChampWhatsAppWebhookController(
        KidsChampMessageRecipientRepository recipients,
        KidsChampWhatsAppCampaignStatus campaignStatus,
        KidsChampWhatsAppAdminService whatsapp,
        KidsChampAdminService admin
    ) {
        this.recipients = recipients;
        this.campaignStatus = campaignStatus;
        this.whatsapp = whatsapp;
        this.admin = admin;
    }

    @GetMapping
    ResponseEntity<String> verify(
        @RequestParam(name = "hub.mode", required = false) String mode,
        @RequestParam(name = "hub.verify_token", required = false) String token,
        @RequestParam(name = "hub.challenge", required = false) String challenge
    ) {
        String verifyToken = whatsapp.webhook().verifyToken();
        return !verifyToken.isBlank()
            && "subscribe".equals(mode)
            && MessageDigest.isEqual(verifyToken.getBytes(StandardCharsets.UTF_8), String.valueOf(token).getBytes(StandardCharsets.UTF_8))
            ? ResponseEntity.ok(challenge == null ? "" : challenge)
            : ResponseEntity.status(HttpStatus.FORBIDDEN).build();
    }

    @PostMapping
    @Transactional
    ResponseEntity<Void> receive(
        @RequestHeader(name = "X-Hub-Signature-256", required = false) String signature,
        @RequestBody String body
    ) {
        String appSecret = whatsapp.webhook().appSecret();
        if (appSecret.isBlank() || !validSignature(appSecret, signature, body)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        JsonNode root;
        try {
            root = mapper.readTree(body);
        } catch (Exception malformed) {
            return ResponseEntity.badRequest().build();
        }
        if (root == null || !root.isObject()) {
            return ResponseEntity.badRequest().build();
        }
        try {
            for (JsonNode entry : root.path("entry")) {
                for (JsonNode change : entry.path("changes")) {
                    JsonNode value = change.path("value");
                    for (JsonNode status : value.path("statuses")) update(status);
                    for (JsonNode message : value.path("messages")) processInboundMessage(message);
                }
            }
        } catch (RuntimeException error) {
            TransactionAspectSupport.currentTransactionStatus().setRollbackOnly();
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
        }
        return ResponseEntity.ok().build();
    }

    private void update(JsonNode status) {
        String id = status.path("id").asText();
        String value = status.path("status").asText();
        if (id.isBlank() || value.isBlank()) return;
        Instant providerTime = parseProviderTimestamp(status.path("timestamp"));
        recipients.findByProviderMessageId(id).ifPresent(recipient -> {
            boolean changed = false;
            String reason = null;
            if ("delivered".equals(value)) changed = recipient.delivered(providerTime);
            else if ("read".equals(value)) changed = recipient.read(providerTime);
            else if ("failed".equals(value)) {
                reason = status.path("errors").path(0).path("title").asText("WhatsApp delivery failed.");
                changed = recipient.failed(reason);
            }
            if (changed) {
                campaignStatus.event(recipient, recipient.getStatus(), value, reason, providerTime);
                campaignStatus.recalculate(recipient.getCampaign());
            }
        });
    }

    private static Instant parseProviderTimestamp(JsonNode node) {
        if (node == null || node.isMissingNode() || node.isNull()) return null;
        if (node.canConvertToLong()) return Instant.ofEpochSecond(node.asLong());
        String raw = node.asText("").trim();
        if (raw.isEmpty()) return null;
        try {
            return Instant.ofEpochSecond(Long.parseLong(raw));
        } catch (NumberFormatException ignored) {
            return null;
        }
    }

    private void processInboundMessage(JsonNode message) {
        String text = message.path("text").path("body").asText("").trim().toUpperCase(java.util.Locale.ROOT);
        if (java.util.Set.of("STOP", "UNSUBSCRIBE", "CANCEL", "END", "QUIT").contains(text)) {
            admin.optOutWhatsAppByPhone(message.path("from").asText());
        }
    }

    private boolean validSignature(String appSecret, String header, String body) {
        if (header == null || !header.startsWith("sha256=")) return false;
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(appSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            String expected = "sha256=" + java.util.HexFormat.of().formatHex(mac.doFinal(body.getBytes(StandardCharsets.UTF_8)));
            return MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), header.getBytes(StandardCharsets.UTF_8));
        } catch (Exception error) {
            return false;
        }
    }
}
