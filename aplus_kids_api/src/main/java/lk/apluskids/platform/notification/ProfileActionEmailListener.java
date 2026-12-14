package lk.apluskids.platform.notification;

import java.time.Duration;
import lk.apluskids.platform.profile.ProfileActionEmailRequested;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.*;

@Component
public class ProfileActionEmailListener {
    private final DynamicMailDeliveryService delivery;
    private final JavaMailSender mailSender;
    private final String from;
    private final Duration actionCodeDuration;

    public ProfileActionEmailListener(JavaMailSender mailSender, String from) {
        this(mailSender, from, Duration.ofMinutes(10));
    }

    public ProfileActionEmailListener(JavaMailSender mailSender, String from, Duration actionCodeDuration) {
        this.delivery = null;
        this.mailSender = mailSender;
        this.from = from;
        this.actionCodeDuration = normalize(actionCodeDuration);
    }

    @Autowired
    public ProfileActionEmailListener(
        DynamicMailDeliveryService delivery,
        @Value("${aplus.profile.action-code-duration:PT10M}") Duration actionCodeDuration
    ) {
        this.delivery = delivery;
        this.mailSender = null;
        this.from = null;
        this.actionCodeDuration = normalize(actionCodeDuration);
    }

    private static Duration normalize(Duration duration) {
        return duration == null || duration.isNegative() || duration.isZero()
            ? Duration.ofMinutes(10)
            : duration;
    }

    @org.springframework.scheduling.annotation.Async("notificationExecutor")
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void send(ProfileActionEmailRequested event) {
        String action = switch (event.purpose()) {
            case CHANGE_PASSWORD -> "change your password";
            case DELETE_CHILD -> "remove a child profile";
            case VERIFY_EMAIL -> "verify and link this email address";
        };
        long minutes = Math.max(1L, actionCodeDuration.toMinutes());
        String expiryLabel = minutes == 1L ? "1 minute" : minutes + " minutes";
        String subject = "A Plus Kids security verification";
        String text = """
            Hello %s,

            Use this code to %s on your A Plus Kids account:

            %s

            This code expires in %s. If you did not request this, you can ignore this email.
            """.formatted(event.accountHolderName(), action, event.code(), expiryLabel);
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
