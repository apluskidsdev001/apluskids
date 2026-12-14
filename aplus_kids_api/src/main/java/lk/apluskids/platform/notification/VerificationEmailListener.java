package lk.apluskids.platform.notification;

import java.time.Duration;
import lk.apluskids.platform.auth.verification.VerificationEmailRequested;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.*;

@Component
public class VerificationEmailListener {
    private final DynamicMailDeliveryService delivery;
    private final JavaMailSender mailSender;
    private final String from;
    private final Duration verificationDuration;

    public VerificationEmailListener(JavaMailSender mailSender, String from) {
        this.delivery = null;
        this.mailSender = mailSender;
        this.from = from;
        this.verificationDuration = Duration.ofMinutes(10);
    }

    @Autowired
    public VerificationEmailListener(
        DynamicMailDeliveryService delivery,
        @Value("${aplus.auth.email-verification-duration:PT10M}") Duration verificationDuration
    ) {
        this.delivery = delivery;
        this.mailSender = null;
        this.from = null;
        this.verificationDuration = verificationDuration == null || verificationDuration.isNegative() || verificationDuration.isZero()
            ? Duration.ofMinutes(10)
            : verificationDuration;
    }

    @org.springframework.scheduling.annotation.Async("notificationExecutor")
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void send(VerificationEmailRequested event) {
        long minutes = Math.max(1L, verificationDuration.toMinutes());
        String expiryLabel = minutes == 1L ? "1 minute" : minutes + " minutes";
        String subject = "A Plus Kids security verification";
        String text = """
            Hello %s,

            Your A Plus Kids verification code is:

            %s

            This code expires in %s. If you did not create this account, you can ignore this email.
            """.formatted(event.accountHolderName(), event.code(), expiryLabel);
        if (delivery != null) {
            delivery.send(event.email(), subject, text);
            return;
        }
        if (from == null || from.isBlank()) return;
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(event.email());
        message.setSubject(subject);
        message.setText(text);
        try { mailSender.send(message); } catch (org.springframework.mail.MailException failure) { org.slf4j.LoggerFactory.getLogger(getClass()).warn("Notification delivery failed; use the supported resend flow. Provider details withheld."); }
    }
}
