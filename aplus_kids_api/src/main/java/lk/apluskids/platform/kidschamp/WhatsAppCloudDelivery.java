package lk.apluskids.platform.kidschamp;

import java.time.*;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClientResponseException;

@Component
@Profile("!bootstrap")
@ConditionalOnProperty(prefix = "aplus.background-work", name = "enabled", havingValue = "true", matchIfMissing = true)
class WhatsAppCloudDelivery {
    private final KidsChampMessageRecipientRepository recipients;
    private final KidsChampWhatsAppAdminService whatsapp;
    private final KidsChampWhatsAppCampaignStatus campaignStatus;
    private final KidsChampWhatsAppPreferenceRepository preferences;
    private final org.springframework.transaction.support.TransactionTemplate transactions;
    private Instant nextDeliveryAt = Instant.EPOCH;

    WhatsAppCloudDelivery(KidsChampMessageRecipientRepository recipients, KidsChampWhatsAppAdminService whatsapp,
                          KidsChampWhatsAppCampaignStatus campaignStatus, KidsChampWhatsAppPreferenceRepository preferences, org.springframework.transaction.PlatformTransactionManager manager) {
        this.preferences=preferences; this.transactions=new org.springframework.transaction.support.TransactionTemplate(manager);
        this.recipients = recipients; this.whatsapp = whatsapp; this.campaignStatus = campaignStatus;
    }

    @Scheduled(fixedDelay = 1000)
    void deliverQueuedMessages() {
        var active=whatsapp.active();
        if(active.phoneNumberId().isBlank()||active.token().isBlank()||Instant.now().isBefore(nextDeliveryAt))return;
        var job=transactions.execute(status->{
            var next=recipients.findTop20QueuedWhatsAppRecipients(Instant.now()).stream().findFirst();
            if(next.isEmpty())return null;
            var recipient=next.get();
            if(preferences.findById(recipient.getParticipantReference()).map(p->"OPTED_OUT".equals(p.getStatus())).orElse(false)) {
                recipient.failed("Recipient opted out before delivery.");recipient.skip();campaignStatus.recalculate(recipient.getCampaign());return null;
            }
            if(recipient.getTemplateName()==null||recipient.getTemplateName().isBlank()) {
                recipient.failed("Business-initiated WhatsApp messages require an approved template.");campaignStatus.recalculate(recipient.getCampaign());return null;
            }
            recipient.sending();campaignStatus.event(recipient,"SENDING","sending",null);
            return new Delivery(recipient.getId(),recipient.getDestination(),recipient.getTemplateName(),recipient.getTemplateLanguageCode(),recipient.getTemplateParameters());
        });
        nextDeliveryAt=Instant.now().plusSeconds(ThreadLocalRandom.current().nextLong(1,11));
        if(job==null)return;
        String messageId=null,failure=null;boolean retry=false;
        try{messageId=whatsapp.sendTemplate(active,job.destination(),job.template(),job.language(),job.parameters());}
        catch(RestClientResponseException error){failure=friendlyProviderMessage(error.getStatusCode().value(),error.getResponseBodyAsString());retry=transientProviderError(error.getStatusCode().value());}
        catch(RuntimeException error){failure="The provider delivery could not be confirmed. Check delivery status before retrying.";}
        final String accepted=messageId,errorMessage=failure;final boolean mayRetry=retry;
        transactions.executeWithoutResult(status->recipients.findById(job.id()).ifPresent(recipient->{
            if(!"SENDING".equals(recipient.getStatus()))return;
            if(errorMessage==null){recipient.sent(accepted);campaignStatus.event(recipient,"SENT","accepted","Accepted by Meta");}
            else {recipient.failed(errorMessage);campaignStatus.event(recipient,"FAILED","failed",errorMessage);if(mayRetry)recipient.retryTransientFailure();}
            campaignStatus.recalculate(recipient.getCampaign());
        }));
    }
    private record Delivery(Long id,String destination,String template,String language,java.util.List<String> parameters){}

    @Scheduled(fixedDelay = 60000)
    @Transactional
    void recoverInterruptedMessages() {
        Instant cutoff = Instant.now().minus(Duration.ofMinutes(5));
        recipients.findAllByStatusAndLastAttemptAtBefore("SENDING", cutoff).forEach(recipient -> {
            if (recipient.recoverIfStale(cutoff)) {
                campaignStatus.event(recipient, recipient.getStatus(), "recovered", recipient.getFailureReason());
                campaignStatus.recalculate(recipient.getCampaign());
            }
        });
    }

    private static String friendlyProviderMessage(int status, String body) {
        String lower = body == null ? "" : body.toLowerCase();
        if (lower.contains("expected number of params") || lower.contains("template") && lower.contains("params")) return "WhatsApp template parameters do not match the approved template.";
        if (lower.contains("token") || status == 401 || status == 403) return "WhatsApp access token is invalid, expired, or not permitted.";
        if (lower.contains("recipient") || lower.contains("phone number")) return "The recipient phone number could not receive this WhatsApp message.";
        if (status == 429) return "WhatsApp rate limit reached. The message can be retried later.";
        return "WhatsApp rejected the message (HTTP " + status + ").";
    }
    private static boolean transientProviderError(int status) { return status == 429 || status >= 500; }
}
