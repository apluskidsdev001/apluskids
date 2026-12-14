package lk.apluskids.platform.kidschamp;

import lk.apluskids.platform.notification.DynamicMailDeliveryService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.*;

@Component
class KidsChampStatusEmailListener {
    private static final Logger log = LoggerFactory.getLogger(KidsChampStatusEmailListener.class);
    private final DynamicMailDeliveryService delivery;
    private final JavaMailSender sender;
    private final String from;

    KidsChampStatusEmailListener(JavaMailSender sender, String from) {
        this.delivery = null;
        this.sender = sender;
        this.from = from;
    }

    @Autowired
    KidsChampStatusEmailListener(DynamicMailDeliveryService delivery) {
        this.delivery = delivery;
        this.sender = null;
        this.from = null;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    @Async("notificationExecutor")
    void send(KidsChampStatusEmailRequested event) {
        if (event.email() == null || event.email().isBlank()) return;
        String text = "Hello,\n\n" + event.message() + "\n\nChild: " + event.childName() + "\nTracking code: " + event.trackingCode() + "\n\nA+ Kids TV";
        if (delivery != null) {
            delivery.send(event.email(), event.subject(), text);
            return;
        }
        if (from == null || from.isBlank()) return;
        try {
            SimpleMailMessage mail = new SimpleMailMessage();
            mail.setFrom(from);
            mail.setTo(event.email());
            mail.setSubject(event.subject());
            mail.setText(text);
            sender.send(mail);
        } catch (MailException exception) {
            log.warn("Kids Champ status email could not be sent ({})", exception.getClass().getSimpleName());
        }
    }
}
