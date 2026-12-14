package lk.apluskids.platform.kidschamp;

import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.Instant;
import java.util.*;
import java.util.regex.Pattern;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import lk.apluskids.platform.common.error.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;

@Service
class KidsChampWhatsAppAdminService {
    private static final Logger log = LoggerFactory.getLogger(KidsChampWhatsAppAdminService.class);
    private static final Pattern GRAPH_VERSION_PATTERN = Pattern.compile("^v\\d{1,2}\\.\\d{1,2}$");
    private static final SecureRandom RANDOM = new SecureRandom();

    private final KidsChampWhatsAppConfigRepository repository;
    private final KidsChampWhatsAppTemplateRepository templates;
    private final byte[] encryptionKey;
    private final String fallbackVersion, fallbackPhoneId, fallbackAccountId, fallbackToken, fallbackVerifyToken, fallbackAppSecret;

    KidsChampWhatsAppAdminService(
        KidsChampWhatsAppConfigRepository repository,
        KidsChampWhatsAppTemplateRepository templates,
        @Value("${aplus.whatsapp.encryption-secret:}") String whatsappEncryptionSecret,
        @Value("${aplus.auth.jwt-secret}") String jwtSecret,
        @Value("${aplus.whatsapp.graph-api-version:v23.0}") String version,
        @Value("${aplus.whatsapp.phone-number-id:}") String phoneId,
        @Value("${aplus.whatsapp.business-account-id:}") String accountId,
        @Value("${aplus.whatsapp.access-token:}") String token,
        @Value("${aplus.whatsapp.webhook-verify-token:}") String verifyToken,
        @Value("${aplus.whatsapp.app-secret:}") String appSecret
    ) {
        this.repository = repository;
        this.templates = templates;
        fallbackVersion = version;
        fallbackPhoneId = phoneId;
        fallbackAccountId = accountId;
        fallbackToken = token;
        fallbackVerifyToken = verifyToken;
        fallbackAppSecret = appSecret;
        boolean usingFallbackKey = whatsappEncryptionSecret == null || whatsappEncryptionSecret.isBlank();
        if (usingFallbackKey) {
            log.warn("WHATSAPP_ENCRYPTION_SECRET is not set; falling back to JWT_SECRET for WhatsApp credential encryption. Configure a dedicated WHATSAPP_ENCRYPTION_SECRET so JWT rotations do not break saved WhatsApp tokens.");
        }
        String encryptionSecret = usingFallbackKey ? jwtSecret : whatsappEncryptionSecret;
        try {
            encryptionKey = MessageDigest.getInstance("SHA-256").digest(encryptionSecret.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException error) {
            throw new IllegalStateException(error);
        }
    }

    @Transactional(readOnly = true)
    ConfigResponse config() {
        return repository.findById((short) 1).map(item -> new ConfigResponse(
            item.getGraphApiVersion(), item.getPhoneNumberId(), item.getBusinessAccountId(),
            true, mask(decrypt(item.getAccessTokenEncrypted())),
            configured(item.getWebhookVerifyTokenEncrypted()), configured(item.getAppSecretEncrypted()),
            item.getLastTestStatus(), item.getLastTestMessage(), item.getLastTestedAt()
        )).orElse(new ConfigResponse(
            fallbackVersion, fallbackPhoneId, fallbackAccountId,
            !fallbackToken.isBlank(), mask(fallbackToken),
            !fallbackVerifyToken.isBlank(), !fallbackAppSecret.isBlank(),
            null, null, null
        ));
    }

    @Transactional
    ConfigResponse save(ConfigRequest request) {
        if (request == null) throw bad("WHATSAPP_CONFIG_REQUIRED", "WhatsApp configuration details are required.");
        String version = validGraphVersion(required(request.graphApiVersion(), "Graph API version"));
        String phone = digits(request.phoneNumberId());
        String account = digits(request.businessAccountId());
        if (phone.length() > 40) throw bad("WHATSAPP_PHONE_ID_INVALID", "Meta Phone Number ID must be 40 digits or fewer.");
        if (account.length() > 40) throw bad("WHATSAPP_ACCOUNT_ID_INVALID", "WhatsApp Business Account ID must be 40 digits or fewer.");
        KidsChampWhatsAppConfigEntity entity = repository.findById((short) 1).orElseGet(KidsChampWhatsAppConfigEntity::new);
        String token = request.accessToken() == null || request.accessToken().isBlank()
            ? (entity.getId() == null ? fallbackToken : decrypt(entity.getAccessTokenEncrypted()))
            : request.accessToken().trim();
        String verifyToken = request.webhookVerifyToken() == null || request.webhookVerifyToken().isBlank()
            ? (entity.getId() == null ? fallbackVerifyToken : decryptOptional(entity.getWebhookVerifyTokenEncrypted(), fallbackVerifyToken))
            : request.webhookVerifyToken().trim();
        String appSecret = request.appSecret() == null || request.appSecret().isBlank()
            ? (entity.getId() == null ? fallbackAppSecret : decryptOptional(entity.getAppSecretEncrypted(), fallbackAppSecret))
            : request.appSecret().trim();
        if (token.isBlank()) throw bad("WHATSAPP_TOKEN_REQUIRED", "WhatsApp access token is required.");
        entity.save(version, phone, account, encrypt(token));
        entity.webhookSecrets(encryptOptional(verifyToken), encryptOptional(appSecret));
        repository.save(entity);
        return config();
    }

    TestResponse test(String rawPhone, UUID templateId, List<String> parameters) {
        if (templateId == null) throw bad("WHATSAPP_TEMPLATE_REQUIRED", "Choose a synchronized WhatsApp template.");
        ActiveConfig active = active();
        if (active.phoneNumberId().isBlank() || active.token().isBlank()) {
            throw bad("WHATSAPP_CONFIG_INCOMPLETE", "Configure and save the Meta Phone Number ID and access token before sending a test message.");
        }
        String phone = normalizeSriLanka(rawPhone);
        if (phone.length() < 7 || phone.length() > 15) throw bad("WHATSAPP_PHONE_INVALID", "Enter a valid recipient mobile number.");
        KidsChampWhatsAppTemplateEntity template = templates.findByPublicId(templateId)
            .orElseThrow(() -> bad("WHATSAPP_TEMPLATE_NOT_FOUND", "Choose a synchronized WhatsApp template."));
        if (template.isDisabled() || !"APPROVED".equalsIgnoreCase(template.getStatus())) {
            throw bad("WHATSAPP_TEMPLATE_NOT_APPROVED", "Choose an enabled WhatsApp template approved by Meta.");
        }
        List<String> safeParameters = parameters == null ? List.of() : parameters.stream().map(value -> value == null ? "" : value.trim()).toList();
        if (template.getVariables().size() != safeParameters.size() || safeParameters.stream().anyMatch(String::isBlank)) {
            throw bad("WHATSAPP_TEMPLATE_PARAMETERS", "Complete every value required by the approved template.");
        }
        try {
            String id = sendTemplate(active, phone, template.getName(), template.getLanguageCode(), safeParameters);
            recordTestResult(true, "Accepted by Meta. Message ID: " + id);
            return new TestResponse(true, "Meta accepted the selected template message.", id, Instant.now());
        } catch (RuntimeException error) {
            String msg = safe(error.getMessage());
            recordTestResult(false, msg);
            return new TestResponse(false, msg, null, Instant.now());
        }
    }

    private void recordTestResult(boolean success, String message) {
        repository.findById((short) 1).ifPresent(existing -> {
            existing.testResult(success, message);
            repository.save(existing);
        });
    }

    ConnectionTestResponse connectionTest() {
        ActiveConfig active = active();
        if (active.phoneNumberId().isBlank() || active.token().isBlank()) {
            return new ConnectionTestResponse(
                false, "WhatsApp configuration is incomplete.",
                List.of("Enter the Phone Number ID and a permanent access token.", "Confirm the token has whatsapp_business_messaging permission."),
                Instant.now()
            );
        }
        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> response = graph(validGraphVersion(active.version())).get()
                .uri("/{id}?fields=id,display_phone_number,verified_name", active.phoneNumberId())
                .header("Authorization", "Bearer " + active.token()).retrieve().body(Map.class);
            String name = response == null ? "" : Objects.toString(response.get("verified_name"), "");
            return new ConnectionTestResponse(true, name.isBlank() ? "Meta connection is working." : "Connected to Meta as " + name + ".", List.of(), Instant.now());
        } catch (RuntimeException error) {
            String message = safe(error.getMessage());
            return new ConnectionTestResponse(
                false, message,
                List.of(
                    "Check that the Phone Number ID belongs to this WhatsApp Business Account.",
                    "Generate a new permanent system-user token with whatsapp_business_messaging and whatsapp_business_management permissions.",
                    "Confirm the app is live and the token has not expired."
                ),
                Instant.now()
            );
        }
    }

    @Transactional(readOnly = true)
    ActiveConfig active() {
        return repository.findById((short) 1)
            .map(item -> new ActiveConfig(item.getGraphApiVersion(), item.getPhoneNumberId(), item.getBusinessAccountId(), decrypt(item.getAccessTokenEncrypted())))
            .orElse(new ActiveConfig(fallbackVersion, fallbackPhoneId, fallbackAccountId, fallbackToken));
    }

    @Transactional(readOnly = true)
    WebhookConfig webhook() {
        return repository.findById((short) 1)
            .map(item -> new WebhookConfig(decryptOptional(item.getWebhookVerifyTokenEncrypted(), fallbackVerifyToken), decryptOptional(item.getAppSecretEncrypted(), fallbackAppSecret)))
            .orElse(new WebhookConfig(fallbackVerifyToken, fallbackAppSecret));
    }

    @Transactional(readOnly = true)
    ReadinessResponse readiness() {
        ActiveConfig active = active();
        WebhookConfig webhook = webhook();
        long approved = templates.findAllByOrderByNameAscLanguageCodeAsc().stream()
            .filter(item -> !item.isDisabled() && "APPROVED".equalsIgnoreCase(item.getStatus())).count();
        List<String> issues = new ArrayList<>();
        if (active.phoneNumberId().isBlank()) issues.add("Add a Meta Phone Number ID.");
        if (active.businessAccountId().isBlank()) issues.add("Add a WhatsApp Business Account ID.");
        if (active.token().isBlank()) issues.add("Add a permanent Meta system-user token.");
        if (webhook.verifyToken().isBlank()) issues.add("Configure the webhook verification token.");
        if (webhook.appSecret().isBlank()) issues.add("Configure the Meta App Secret for signed webhooks.");
        if (approved == 0) issues.add("Synchronize at least one approved Meta template.");
        return new ReadinessResponse(issues.isEmpty(), !active.token().isBlank(), !webhook.verifyToken().isBlank() && !webhook.appSecret().isBlank(), approved, issues);
    }

    @Transactional(readOnly = true)
    List<TemplateResponse> templates() {
        return templates.findAllByOrderByNameAscLanguageCodeAsc().stream().map(TemplateResponse::from).toList();
    }

    List<TemplateResponse> syncTemplates() {
        ActiveConfig active = active();
        if (active.businessAccountId().isBlank() || active.token().isBlank()) {
            throw bad("WHATSAPP_CONFIG_INCOMPLETE", "WhatsApp Business Account ID and access token are required before templates can be synchronized.");
        }
        Map<String, Object> response;
        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> body = graph(validGraphVersion(active.version())).get()
                .uri(uriBuilder -> uriBuilder.path("/{id}/message_templates").queryParam("fields", "id,name,language,status,category,components").queryParam("limit", 100).build(active.businessAccountId()))
                .header("Authorization", "Bearer " + active.token()).retrieve().body(Map.class);
            response = body;
        } catch (RuntimeException error) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "WHATSAPP_SYNC_FAILED", "Could not synchronize templates from Meta: " + safe(error.getMessage()));
        }
        Object data = response == null ? null : response.get("data");
        if (!(data instanceof List<?> values)) throw new ApiException(HttpStatus.BAD_GATEWAY, "WHATSAPP_SYNC_FAILED", "Meta did not return WhatsApp templates.");
        for (Object raw : values) {
            if (!(raw instanceof Map<?, ?> item)) continue;
            String name = Objects.toString(item.get("name"), "");
            String language = Objects.toString(item.get("language"), "");
            if (name.isBlank() || language.isBlank()) continue;
            String body = "";
            Object components = item.get("components");
            if (components instanceof List<?> parts) {
                for (Object part : parts) {
                    if (part instanceof Map<?, ?> component && "BODY".equals(Objects.toString(component.get("type"), ""))) {
                        body = Objects.toString(component.get("text"), "");
                    }
                }
            }
            List<String> variables = new ArrayList<>();
            java.util.regex.Matcher matcher = java.util.regex.Pattern.compile("\\{\\{(\\d+)}}").matcher(body);
            while (matcher.find()) if (!variables.contains(matcher.group(1))) variables.add(matcher.group(1));
            KidsChampWhatsAppTemplateEntity entity = templates.findByNameAndLanguageCode(name, language).orElseGet(KidsChampWhatsAppTemplateEntity::new);
            entity.sync(Objects.toString(item.get("id"), null), name, language, Objects.toString(item.get("category"), "UTILITY"), Objects.toString(item.get("status"), "UNKNOWN"), body, variables);
            templates.save(entity);
        }
        return templates();
    }

    @Transactional
    TemplateResponse disableTemplate(UUID id, boolean disabled) {
        KidsChampWhatsAppTemplateEntity entity = templates.findByPublicId(id)
            .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "WHATSAPP_TEMPLATE_NOT_FOUND", "WhatsApp template was not found."));
        entity.setDisabled(disabled);
        return TemplateResponse.from(entity);
    }

    String send(ActiveConfig active, String destination, String message) {
        if (active.phoneNumberId().isBlank() || active.token().isBlank()) throw new IllegalStateException("WhatsApp configuration is incomplete.");
        @SuppressWarnings("unchecked")
        Map<String, Object> response = graph(validGraphVersion(active.version())).post().uri("/{id}/messages", active.phoneNumberId())
            .header("Authorization", "Bearer " + active.token()).contentType(MediaType.APPLICATION_JSON)
            .body(Map.of("messaging_product", "whatsapp", "recipient_type", "individual", "to", normalizeSriLanka(destination), "type", "text", "text", Map.of("preview_url", false, "body", message))).retrieve().body(Map.class);
        Object messages = response == null ? null : response.get("messages");
        if (messages instanceof List<?> list && !list.isEmpty() && list.getFirst() instanceof Map<?, ?> value && value.get("id") != null) {
            return value.get("id").toString();
        }
        throw new IllegalStateException("Meta did not return a message ID.");
    }

    String sendTemplate(ActiveConfig active, String destination, String name, String languageCode, List<String> parameters) {
        if (active.phoneNumberId().isBlank() || active.token().isBlank()) throw new IllegalStateException("WhatsApp configuration is incomplete.");
        List<Map<String, String>> values = parameters.stream().map(value -> Map.of("type", "text", "text", value)).toList();
        Map<String, Object> template = new LinkedHashMap<>();
        template.put("name", name);
        template.put("language", Map.of("code", languageCode));
        if (!values.isEmpty()) template.put("components", List.of(Map.of("type", "body", "parameters", values)));
        @SuppressWarnings("unchecked")
        Map<String, Object> response = graph(validGraphVersion(active.version())).post().uri("/{id}/messages", active.phoneNumberId())
            .header("Authorization", "Bearer " + active.token()).contentType(MediaType.APPLICATION_JSON)
            .body(Map.of("messaging_product", "whatsapp", "to", normalizeSriLanka(destination), "type", "template", "template", template)).retrieve().body(Map.class);
        Object messages = response == null ? null : response.get("messages");
        if (messages instanceof List<?> list && !list.isEmpty() && list.getFirst() instanceof Map<?, ?> value && value.get("id") != null) {
            return value.get("id").toString();
        }
        throw new IllegalStateException("Meta did not return a message ID.");
    }

    private static RestClient graph(String version) {
        String safeVersion = validGraphVersion(version);
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(10000);
        factory.setReadTimeout(20000);
        return RestClient.builder().baseUrl("https://graph.facebook.com/" + safeVersion).requestFactory(factory).build();
    }

    static String validGraphVersion(String value) {
        String trimmed = value == null ? "" : value.trim();
        if (!GRAPH_VERSION_PATTERN.matcher(trimmed).matches()) {
            throw bad("WHATSAPP_GRAPH_VERSION_INVALID", "Graph API version must follow the vXX.Y format (for example v23.0).");
        }
        return trimmed;
    }

    private String encrypt(String value) {
        try {
            byte[] iv = new byte[12];
            RANDOM.nextBytes(iv);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(encryptionKey, "AES"), new GCMParameterSpec(128, iv));
            return Base64.getEncoder().encodeToString(iv) + "." + Base64.getEncoder().encodeToString(cipher.doFinal(value.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException("Token encryption failed.", e);
        }
    }

    private String decrypt(String value) {
        try {
            String[] parts = value.split("\\.", 2);
            byte[] iv = Base64.getDecoder().decode(parts[0]);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(encryptionKey, "AES"), new GCMParameterSpec(128, iv));
            return new String(cipher.doFinal(Base64.getDecoder().decode(parts[1])), StandardCharsets.UTF_8);
        } catch (Exception e) {
            throw new IllegalStateException("Saved token could not be decrypted.", e);
        }
    }

    private String decryptOptional(String value, String fallback) { return value == null || value.isBlank() ? fallback : decrypt(value); }
    private String encryptOptional(String value) { return value == null || value.isBlank() ? null : encrypt(value); }
    private static boolean configured(String value) { return value != null && !value.isBlank(); }
    private static String required(String value, String label) { if (value == null || value.isBlank()) throw bad("WHATSAPP_FIELD_REQUIRED", label + " is required."); return value.trim(); }
    private static String digits(String value) { return value == null ? "" : value.replaceAll("[^0-9]", ""); }
    private static String normalizeSriLanka(String value) { String phone = digits(value); return phone.startsWith("0") ? "94" + phone.substring(1) : phone; }
    private static String mask(String value) { return value == null || value.isBlank() ? "" : value.substring(0, Math.min(6, value.length())) + "••••••••"; }
    private static String safe(String value) { if (value == null || value.isBlank()) return "WhatsApp request failed."; return value.substring(0, Math.min(value.length(), 600)); }
    private static ApiException bad(String code, String message) { return new ApiException(HttpStatus.BAD_REQUEST, code, message); }

    record ActiveConfig(String version, String phoneNumberId, String businessAccountId, String token) {}
    record WebhookConfig(String verifyToken, String appSecret) {}
    record ConfigRequest(String graphApiVersion, String phoneNumberId, String businessAccountId, String accessToken, String webhookVerifyToken, String appSecret) {}
    record ConfigResponse(String graphApiVersion, String phoneNumberId, String businessAccountId, boolean tokenConfigured, String maskedToken, boolean webhookVerifyTokenConfigured, boolean appSecretConfigured, String lastTestStatus, String lastTestMessage, Instant lastTestedAt) {}
    record ReadinessResponse(boolean ready, boolean tokenConfigured, boolean webhookConfigured, long approvedTemplateCount, List<String> issues) {}
    record TestResponse(boolean success, String message, String providerMessageId, Instant testedAt) {}
    record ConnectionTestResponse(boolean success, String message, List<String> solutions, Instant testedAt) {}
    record TemplateResponse(UUID id, String metaTemplateId, String name, String languageCode, String category, String status, String body, List<String> variables, boolean disabled, Instant syncedAt) {
        static TemplateResponse from(KidsChampWhatsAppTemplateEntity e) {
            return new TemplateResponse(e.getPublicId(), e.getMetaTemplateId(), e.getName(), e.getLanguageCode(), e.getCategory(), e.getStatus(), e.getBody(), e.getVariables(), e.isDisabled(), e.getSyncedAt());
        }
    }
}
