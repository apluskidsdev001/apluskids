package lk.apluskids.platform.notification;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "mail_settings")
public class MailSettingsEntity {
    @Id
    private Short id = 1;

    @Column(nullable = false)
    private boolean enabled = true;

    @Column(nullable = false, length = 255)
    private String host;

    @Column(nullable = false)
    private int port = 587;

    @Column(nullable = false, length = 255)
    private String username = "";

    @Column(name = "encrypted_password", columnDefinition = "text")
    private String encryptedPassword;

    @Column(name = "from_address", nullable = false, length = 255)
    private String fromAddress;

    @Column(name = "starttls_enabled", nullable = false)
    private boolean starttlsEnabled = true;

    @Column(name = "ssl_enabled", nullable = false)
    private boolean sslEnabled = false;

    @Column(name = "last_test_status", length = 24)
    private String lastTestStatus;

    @Column(name = "last_test_message", length = 300)
    private String lastTestMessage;

    @Column(name = "last_tested_at")
    private Instant lastTestedAt;

    @Column(name = "updated_by_user_id")
    private Long updatedByUserId;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    public Short getId() { return id; }
    public boolean isEnabled() { return enabled; }
    public String getHost() { return host; }
    public int getPort() { return port; }
    public String getUsername() { return username; }
    public String getEncryptedPassword() { return encryptedPassword; }
    public String getFromAddress() { return fromAddress; }
    public boolean isStarttlsEnabled() { return starttlsEnabled; }
    public boolean isSslEnabled() { return sslEnabled; }
    public String getLastTestStatus() { return lastTestStatus; }
    public String getLastTestMessage() { return lastTestMessage; }
    public Instant getLastTestedAt() { return lastTestedAt; }
    public Long getUpdatedByUserId() { return updatedByUserId; }
    public Instant getUpdatedAt() { return updatedAt; }

    public void update(
        boolean enabled,
        String host,
        int port,
        String username,
        String encryptedPassword,
        String fromAddress,
        boolean starttlsEnabled,
        boolean sslEnabled,
        Long updatedByUserId
    ) {
        this.id = 1;
        this.enabled = enabled;
        this.host = host;
        this.port = port;
        this.username = username;
        this.encryptedPassword = encryptedPassword;
        this.fromAddress = fromAddress;
        this.starttlsEnabled = starttlsEnabled;
        this.sslEnabled = sslEnabled;
        this.updatedByUserId = updatedByUserId;
        this.updatedAt = Instant.now();
    }

    public void recordTest(String status, String message) {
        this.lastTestStatus = status;
        this.lastTestMessage = message == null ? null : message.substring(0, Math.min(message.length(), 300));
        this.lastTestedAt = Instant.now();
    }
}
