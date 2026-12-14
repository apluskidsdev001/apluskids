package lk.apluskids.platform.notification;

import lk.apluskids.platform.auth.verification.PasswordResetEmailRequested;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.*;

@Component
public class PasswordResetEmailListener {
    private final DynamicMailDeliveryService delivery;
    private final JavaMailSender mailSender;
    private final String from;

    public PasswordResetEmailListener(JavaMailSender mailSender, String from) {
        this.delivery = null;
        this.mailSender = mailSender;
        this.from = from;
    }

    @Autowired
    public PasswordResetEmailListener(DynamicMailDeliveryService delivery) {
        this.delivery = delivery;
        this.mailSender = null;
        this.from = null;
    }

    @org.springframework.scheduling.annotation.Async("notificationExecutor")
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void send(PasswordResetEmailRequested event) {
        String subject = "A Plus Kids security verification";
        String text = """
            Hello %s,

            Use this verification code in the A Plus Kids login screen to reset your password:
            %s

            This code expires in %d minutes. If you did not request it, do not share the code.
            """.formatted(event.accountHolderName(), event.code(), event.expiresInMinutes());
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
