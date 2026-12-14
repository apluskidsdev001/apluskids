package lk.apluskids.platform.notification;

import lk.apluskids.platform.adminmanagement.AccountDeletionCodeEmailRequested;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.event.TransactionPhase;

@Component
public class AccountDeletionCodeEmailListener {
    private final DynamicMailDeliveryService delivery;
    private final JavaMailSender mailSender;
    private final String from;

    public AccountDeletionCodeEmailListener(JavaMailSender mailSender, String from) {
        this.delivery = null;
        this.mailSender = mailSender;
        this.from = from;
    }

    @Autowired
    public AccountDeletionCodeEmailListener(DynamicMailDeliveryService delivery) {
        this.delivery = delivery;
        this.mailSender = null;
        this.from = null;
    }

    @org.springframework.scheduling.annotation.Async("notificationExecutor")
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void send(AccountDeletionCodeEmailRequested event) {
        String subject = "A Plus Kids permanent account deletion confirmation";
        String text = """
            Hello %s,

            A request was made to permanently delete selected A Plus Kids family or guest accounts.

            Verification code: %s

            This code expires in %d minutes. Do not share it. If you did not request this deletion, sign out and contact another Super Admin immediately.
            """.formatted(event.name(), event.code(), event.expiresInMinutes());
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
