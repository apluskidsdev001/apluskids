package lk.apluskids.platform.notification;

import java.net.InetAddress;
import java.net.UnknownHostException;
import java.time.Instant;
import java.util.Objects;
import java.util.Properties;
import java.util.UUID;
import java.util.regex.Pattern;
import lk.apluskids.platform.common.error.ApiException;
import lk.apluskids.platform.kidschamp.KidsChampAdminService;
import lk.apluskids.platform.user.UserEntity;
import lk.apluskids.platform.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.mail.MailAuthenticationException;
import org.springframework.mail.MailException;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Resolves live SMTP settings from PostgreSQL (when saved by a Super Admin) with automatic
 * fallback to Spring Boot's environment-configured JavaMailSender.
 */
@Service
public class DynamicMailDeliveryService {
    private static final Logger log = LoggerFactory.getLogger(DynamicMailDeliveryService.class);
    private static final Pattern HOST_PATTERN = Pattern.compile("^[A-Za-z0-9](?:[A-Za-z0-9.-]{0,253}[A-Za-z0-9])?$");
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^\\s@<>\"',;:\\p{Cntrl}]+@[^\\s@<>\"',;:\\p{Cntrl}]+\\.[^\\s@<>\"',;:\\p{Cntrl}]{2,}$");
    private static final int SMTP_TIMEOUT_MS = 10_000;

    private final JavaMailSender fallbackSender;
    private final MailSettingsRepository repository;
    private final MailSecretCipher cipher;
    private final ObjectProvider<KidsChampAdminService> auditProvider;
    private final ObjectProvider<UserRepository> userProvider;
    private final String envHost;
    private final int envPort;
    private final String envUsername;
    private final String envPassword;
    private final String envFrom;
    private final boolean envStarttls;
    private final boolean envSsl;

    private volatile CachedSender cachedSender;

    @Autowired
    public DynamicMailDeliveryService(
        JavaMailSender fallbackSender,
        MailSettingsRepository repository,
        MailSecretCipher cipher,
        ObjectProvider<KidsChampAdminService> auditProvider,
        ObjectProvider<UserRepository> userProvider,
        @Value("${spring.mail.host:}") String envHost,
        @Value("${spring.mail.port:587}") int envPort,
        @Value("${spring.mail.username:}") String envUsername,
        @Value("${spring.mail.password:}") String envPassword,
        @Value("${aplus.mail.from:}") String envFrom,
        @Value("${spring.mail.properties.mail.smtp.starttls.enable:true}") boolean envStarttls,
        @Value("${spring.mail.properties.mail.smtp.ssl.enable:false}") boolean envSsl
    ) {
        this.fallbackSender = fallbackSender;
        this.repository = repository;
        this.cipher = cipher;
        this.auditProvider = auditProvider;
        this.userProvider = userProvider;
        this.envHost = clean(envHost);
        this.envPort = envPort;
        this.envUsername = clean(envUsername);
        this.envPassword = envPassword == null ? "" : envPassword;
        this.envFrom = clean(envFrom);
        this.envStarttls = envStarttls;
        this.envSsl = envSsl;
    }

    /** Delivers a plain-text notification email using live DB settings or environment defaults. */
    public void send(String to, String subject, String text) {
        if (to == null || to.isBlank()) {
            return;
        }
        MailSettingsEntity configured = repository.findById((short) 1).orElse(null);
        if (configured == null) {
            if (envFrom.isBlank()) {
                return;
            }
            sendWith(fallbackSender, envFrom, to, subject, text);
            return;
        }
        if (!configured.isEnabled()) {
            log.info("Skipping outgoing email because Email / SMTP delivery is paused in admin settings.");
            return;
        }
        String from = clean(configured.getFromAddress());
        if (from.isBlank()) {
            return;
        }
        JavaMailSender sender = resolveSender(configured);
        sendWith(sender, from, to, subject, text);
    }

    @Transactional(readOnly = true)
    public MailSettingsView getSettings() {
        return repository.findById((short) 1)
            .map(this::toDatabaseView)
            .orElseGet(this::toEnvironmentView);
    }

    @Transactional
    public MailSettingsView save(UUID actorId, SaveMailSettingsRequest request) {
        if (request == null) {
            throw bad("MAIL_SETTINGS_REQUIRED", "Enter the SMTP configuration before saving.");
        }
        String host = validateHost(request.host());
        int port = validatePort(request.port());
        String username = validateHeaderSafe(request.username(), "SMTP username", 255, false);
        String fromAddress = validateEmail(request.fromAddress(), "From email address");
        boolean starttls = request.starttlsEnabled() != null ? request.starttlsEnabled() : true;
        boolean ssl = request.sslEnabled() != null && request.sslEnabled();
        if (starttls && ssl) {
            throw bad("MAIL_TLS_CONFLICT", "Choose either STARTTLS (port 587) or direct SSL/TLS (port 465), not both.");
        }
        boolean enabled = request.enabled() == null || request.enabled();

        MailSettingsEntity entity = repository.findById((short) 1).orElseGet(MailSettingsEntity::new);
        String newRawPassword = request.password();
        String encryptedPassword;
        if (newRawPassword != null && !newRawPassword.isBlank()) {
            if (newRawPassword.length() > 300) {
                throw bad("MAIL_PASSWORD_INVALID", "SMTP password is too long.");
            }
            encryptedPassword = cipher.encrypt(newRawPassword);
        } else if (Boolean.TRUE.equals(request.clearSavedPassword())) {
            encryptedPassword = null;
        } else {
            encryptedPassword = entity.getEncryptedPassword();
        }

        if (!username.isBlank() && isBlank(encryptedPassword) && envPassword.isBlank()) {
            throw bad("MAIL_PASSWORD_REQUIRED", "Enter an SMTP password or App Password for this username.");
        }

        Long actorDbId = resolveUserDbId(actorId);
        entity.update(enabled, host, port, username, encryptedPassword, fromAddress, starttls, ssl, actorDbId);
        repository.save(entity);
        cachedSender = null;
        audit(actorId, "MAIL_SETTINGS_UPDATED", "Updated runtime SMTP settings for host " + host + ":" + port + " (enabled=" + enabled + ").");
        return toDatabaseView(entity);
    }

    @Transactional
    public MailSettingsView resetToEnvironment(UUID actorId) {
        if (repository.existsById((short) 1)) {
            repository.deleteById((short) 1);
            cachedSender = null;
            audit(actorId, "MAIL_SETTINGS_RESET", "Reverted Email / SMTP settings to server environment defaults.");
        }
        return toEnvironmentView();
    }

    /** Executes SMTP delivery outside a DB transaction so network timeouts never pin Hikari connections. */
    public TestMailResponse sendTestEmail(UUID actorId, TestMailRequest request) {
        if (request == null) {
            throw bad("MAIL_TEST_REQUIRED", "Enter a recipient email address to send a test email.");
        }
        String recipient = validateEmail(request.recipient(), "Test recipient email");
        MailSettingsEntity existing = repository.findById((short) 1).orElse(null);

        String host = isBlank(request.host())
            ? (existing != null ? existing.getHost() : envHost)
            : request.host();
        host = validateHost(host);
        int port = validatePort(request.port() != null ? request.port() : (existing != null ? existing.getPort() : envPort));
        String username = request.username() != null
            ? validateHeaderSafe(request.username(), "SMTP username", 255, false)
            : (existing != null ? existing.getUsername() : envUsername);
        String fromAddress = validateEmail(
            isBlank(request.fromAddress()) ? (existing != null ? existing.getFromAddress() : envFrom) : request.fromAddress(),
            "From email address"
        );
        boolean starttls = request.starttlsEnabled() != null
            ? request.starttlsEnabled()
            : (existing != null ? existing.isStarttlsEnabled() : envStarttls);
        boolean ssl = request.sslEnabled() != null
            ? request.sslEnabled()
            : (existing != null ? existing.isSslEnabled() : envSsl);
        if (starttls && ssl) {
            throw bad("MAIL_TLS_CONFLICT", "Choose either STARTTLS (port 587) or direct SSL/TLS (port 465), not both.");
        }

        String rawPassword;
        if (request.password() != null && !request.password().isBlank()) {
            rawPassword = request.password();
        } else if (existing != null && !isBlank(existing.getEncryptedPassword())) {
            rawPassword = cipher.decrypt(existing.getEncryptedPassword());
        } else {
            rawPassword = envPassword;
        }
        if (!username.isBlank() && isBlank(rawPassword)) {
            throw bad("MAIL_PASSWORD_REQUIRED", "Enter an SMTP password or save credentials before sending a test email.");
        }

        JavaMailSenderImpl testSender = buildSender(host, port, username, rawPassword, starttls, ssl);
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(fromAddress);
            message.setTo(recipient);
            message.setSubject("A Plus Kids SMTP test email");
            message.setText(
                "Hello,\n\n"
                    + "This is a test message from the A Plus Kids TV admin panel confirming that your SMTP configuration ("
                    + host + ":" + port + ") can deliver verification and security emails.\n\n"
                    + "A+ Kids TV"
            );
            testSender.send(message);
            String okMsg = "Test email accepted by " + host + ":" + port + " for " + recipient + ".";
            persistTestOutcome("SUCCEEDED", okMsg);
            audit(actorId, "MAIL_SETTINGS_TESTED", "SMTP test email succeeded for host " + host + ":" + port + ".");
            return new TestMailResponse(true, "SUCCEEDED", okMsg, Instant.now());
        } catch (MailException failure) {
            String safeMessage = friendlyMailError(failure);
            persistTestOutcome("FAILED", safeMessage);
            audit(actorId, "MAIL_SETTINGS_TEST_FAILED", "SMTP test email failed for host " + host + ":" + port + " (" + failure.getClass().getSimpleName() + ").");
            throw new ApiException(HttpStatus.BAD_REQUEST, "MAIL_TEST_FAILED", safeMessage);
        }
    }

    private void persistTestOutcome(String status, String message) {
        repository.findById((short) 1).ifPresent(entity -> {
            entity.recordTest(status, message);
            repository.save(entity);
        });
    }

    private JavaMailSender resolveSender(MailSettingsEntity entity) {
        String key = entity.getUpdatedAt() + "|" + entity.getHost() + "|" + entity.getPort() + "|"
            + entity.getUsername() + "|" + entity.isStarttlsEnabled() + "|" + entity.isSslEnabled() + "|"
            + Objects.toString(entity.getEncryptedPassword(), "ENV");
        CachedSender current = cachedSender;
        if (current != null && current.cacheKey().equals(key)) {
            return current.sender();
        }
        String rawPassword = !isBlank(entity.getEncryptedPassword())
            ? cipher.decrypt(entity.getEncryptedPassword())
            : envPassword;
        JavaMailSenderImpl built = buildSender(
            entity.getHost(),
            entity.getPort(),
            entity.getUsername(),
            rawPassword,
            entity.isStarttlsEnabled(),
            entity.isSslEnabled()
        );
        cachedSender = new CachedSender(key, built);
        return built;
    }

    protected JavaMailSenderImpl buildSender(
        String host,
        int port,
        String username,
        String password,
        boolean starttls,
        boolean ssl
    ) {
        JavaMailSenderImpl sender = new JavaMailSenderImpl();
        sender.setHost(host);
        sender.setPort(port);
        sender.setDefaultEncoding("UTF-8");
        boolean auth = !isBlank(username);
        if (auth) {
            sender.setUsername(username);
            sender.setPassword(password == null ? "" : password);
        }
        Properties props = sender.getJavaMailProperties();
        props.put("mail.transport.protocol", "smtp");
        props.put("mail.smtp.auth", Boolean.toString(auth));
        props.put("mail.smtp.starttls.enable", Boolean.toString(starttls));
        props.put("mail.smtp.starttls.required", Boolean.toString(starttls));
        props.put("mail.smtp.ssl.enable", Boolean.toString(ssl));
        props.put("mail.smtp.ssl.checkserveridentity", "true");
        props.put("mail.smtp.connectiontimeout", Integer.toString(SMTP_TIMEOUT_MS));
        props.put("mail.smtp.timeout", Integer.toString(SMTP_TIMEOUT_MS));
        props.put("mail.smtp.writetimeout", Integer.toString(SMTP_TIMEOUT_MS));
        return sender;
    }

    private void sendWith(JavaMailSender sender, String from, String to, String subject, String text) {
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(to);
        message.setSubject(subject);
        message.setText(text);
        try {
            sender.send(message);
        } catch (MailException failure) {
            log.warn("Notification delivery failed ({}); provider details withheld.", failure.getClass().getSimpleName());
        }
    }

    private MailSettingsView toDatabaseView(MailSettingsEntity entity) {
        return new MailSettingsView(
            "DATABASE",
            cipher.configured(),
            entity.isEnabled(),
            entity.getHost(),
            entity.getPort(),
            entity.getUsername(),
            entity.getFromAddress(),
            entity.isStarttlsEnabled(),
            entity.isSslEnabled(),
            !isBlank(entity.getEncryptedPassword()),
            !envPassword.isBlank(),
            entity.getLastTestStatus(),
            entity.getLastTestMessage(),
            entity.getLastTestedAt(),
            entity.getUpdatedAt()
        );
    }

    private MailSettingsView toEnvironmentView() {
        return new MailSettingsView(
            "ENVIRONMENT",
            cipher.configured(),
            !envHost.isBlank() && !envFrom.isBlank(),
            envHost,
            envPort,
            envUsername,
            envFrom,
            envStarttls,
            envSsl,
            false,
            !envPassword.isBlank(),
            null,
            null,
            null,
            null
        );
    }

    private String validateHost(String raw) {
        String value = validateHeaderSafe(raw, "SMTP host", 255, true);
        if (!HOST_PATTERN.matcher(value).matches()) {
            throw bad("MAIL_HOST_INVALID", "Enter a valid SMTP server hostname (for example, smtp.gmail.com).");
        }
        String lower = value.toLowerCase();
        if (lower.equals("localhost") || lower.endsWith(".localhost") || lower.equals("0.0.0.0") || lower.startsWith("169.254.") || lower.equals("metadata.google.internal")) {
            throw bad("MAIL_HOST_FORBIDDEN", "Local or link-local metadata addresses cannot be configured as an external SMTP host.");
        }
        try {
            for (InetAddress address : InetAddress.getAllByName(value)) {
                if (isRestrictedNetworkAddress(address)) {
                    throw bad("MAIL_HOST_FORBIDDEN", "That SMTP host resolves to a restricted network address.");
                }
            }
        } catch (UnknownHostException ignored) {
            // Allow saving valid hostnames when DNS is temporarily offline; sendTestEmail verifies reachability.
        }
        return value;
    }

    private static boolean isRestrictedNetworkAddress(InetAddress address) {
        if (address.isLoopbackAddress() || address.isLinkLocalAddress() || address.isAnyLocalAddress()
            || address.isMulticastAddress() || address.isSiteLocalAddress()) {
            return true;
        }
        byte[] bytes = address.getAddress();
        if (bytes.length == 4) {
            int b0 = bytes[0] & 0xff;
            int b1 = bytes[1] & 0xff;
            if (b0 == 100 && (b1 & 0xc0) == 64) return true; // 100.64.0.0/10 CGNAT
        } else if (bytes.length == 16) {
            if ((bytes[0] & 0xfe) == 0xfc) return true; // fc00::/7 IPv6 ULA
        }
        return false;
    }

    private int validatePort(Integer port) {
        if (port == null || port < 1 || port > 65535) {
            throw bad("MAIL_PORT_INVALID", "Enter a valid SMTP port between 1 and 65535 (commonly 587 or 465).");
        }
        return port;
    }

    private String validateEmail(String raw, String label) {
        String value = validateHeaderSafe(raw, label, 255, true);
        if (!EMAIL_PATTERN.matcher(value).matches()) {
            throw bad("MAIL_EMAIL_INVALID", "Enter a valid " + label + ".");
        }
        return value;
    }

    private String validateHeaderSafe(String raw, String label, int maxLen, boolean required) {
        String value = clean(raw);
        if (required && value.isBlank()) {
            throw bad("MAIL_FIELD_REQUIRED", label + " is required.");
        }
        if (value.length() > maxLen || value.indexOf('\r') >= 0 || value.indexOf('\n') >= 0) {
            throw bad("MAIL_FIELD_INVALID", label + " contains invalid characters or exceeds " + maxLen + " characters.");
        }
        return value;
    }

    private String friendlyMailError(MailException failure) {
        if (failure instanceof MailAuthenticationException) {
            return "SMTP authentication failed. Check the username and password/App Password.";
        }
        if (failure instanceof MailSendException) {
            return "Could not connect or send via the configured SMTP server. Check host, port, and TLS/SSL settings.";
        }
        return "SMTP delivery failed. Verify host, port, TLS/SSL mode, and credentials.";
    }

    private Long resolveUserDbId(UUID actorId) {
        UserRepository users = userProvider.getIfAvailable();
        if (actorId == null || users == null) {
            return null;
        }
        return users.findByPublicId(actorId).map(UserEntity::getId).orElse(null);
    }

    private void audit(UUID actorId, String action, String message) {
        KidsChampAdminService audit = auditProvider.getIfAvailable();
        if (actorId != null && audit != null) {
            audit.auditAdministratorAction(actorId, action, "MAIL_SETTINGS", new UUID(0L, 3L), message);
        }
    }

    private static String clean(String value) {
        return value == null ? "" : value.trim();
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private static ApiException bad(String code, String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, code, message);
    }

    private record CachedSender(String cacheKey, JavaMailSenderImpl sender) {}

    public record MailSettingsView(
        String source,
        boolean encryptionConfigured,
        boolean enabled,
        String host,
        int port,
        String username,
        String fromAddress,
        boolean starttlsEnabled,
        boolean sslEnabled,
        boolean hasSavedPassword,
        boolean hasEnvironmentPassword,
        String lastTestStatus,
        String lastTestMessage,
        Instant lastTestedAt,
        Instant updatedAt
    ) {}

    public record SaveMailSettingsRequest(
        Boolean enabled,
        String host,
        Integer port,
        String username,
        String password,
        Boolean clearSavedPassword,
        String fromAddress,
        Boolean starttlsEnabled,
        Boolean sslEnabled
    ) {
        @Override
        public String toString() {
            return "SaveMailSettingsRequest[enabled=" + enabled + ", host=" + host + ", port=" + port
                + ", username=" + username + ", password=[REDACTED], fromAddress=" + fromAddress
                + ", starttlsEnabled=" + starttlsEnabled + ", sslEnabled=" + sslEnabled + "]";
        }
    }

    public record TestMailRequest(
        String recipient,
        String host,
        Integer port,
        String username,
        String password,
        String fromAddress,
        Boolean starttlsEnabled,
        Boolean sslEnabled
    ) {
        @Override
        public String toString() {
            return "TestMailRequest[recipient=" + recipient + ", host=" + host + ", port=" + port
                + ", username=" + username + ", password=[REDACTED], fromAddress=" + fromAddress + "]";
        }
    }

    public record TestMailResponse(boolean ok, String status, String message, Instant testedAt) {}
}
