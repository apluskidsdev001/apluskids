package lk.apluskids.platform.notification;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import lk.apluskids.platform.auth.verification.VerificationEmailRequested;
import lk.apluskids.platform.common.error.ApiException;
import lk.apluskids.platform.kidschamp.KidsChampAdminService;
import lk.apluskids.platform.security.PublicRequestRateLimitFilter;
import lk.apluskids.platform.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

class MailSettingsServiceAndControllerTests {

    private static String randomMasterKey() {
        byte[] bytes = new byte[32];
        for (int i = 0; i < 32; i++) bytes[i] = (byte) (i + 17);
        return Base64.getEncoder().encodeToString(bytes);
    }

    @SuppressWarnings("unchecked")
    private static <T> ObjectProvider<T> emptyProvider() {
        ObjectProvider<T> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(null);
        return provider;
    }

    private static JwtAuthenticationToken jwtWithRoles(String... roles) {
        Jwt jwt = new Jwt(
            "test-token",
            Instant.now().minusSeconds(10),
            Instant.now().plusSeconds(300),
            Map.of("alg", "HS256"),
            Map.of("sub", UUID.randomUUID().toString(), "roles", List.of(roles))
        );
        return new JwtAuthenticationToken(jwt, List.of());
    }

    @Test
    void cipherEncryptsDecryptsAndDetectsTamperingAndMissingKey() {
        MailSecretCipher cipher = new MailSecretCipher(randomMasterKey());
        assertTrue(cipher.configured());

        String encryptedA = cipher.encrypt("super-secret-app-pass");
        String encryptedB = cipher.encrypt("super-secret-app-pass");
        assertNotEquals(encryptedA, encryptedB, "Random 96-bit nonce must produce distinct ciphertexts");
        assertTrue(encryptedA.startsWith("v1."));
        assertEquals("super-secret-app-pass", cipher.decrypt(encryptedA));

        String tampered = encryptedA.substring(0, encryptedA.length() - 2) + (encryptedA.endsWith("A") ? "B" : "A");
        ApiException tamperError = assertThrows(ApiException.class, () -> cipher.decrypt(tampered));
        assertEquals("MAIL_KEY_UNAVAILABLE", tamperError.getCode());

        MailSecretCipher unconfigured = new MailSecretCipher("");
        assertFalse(unconfigured.configured());
        ApiException missingError = assertThrows(ApiException.class, () -> unconfigured.encrypt("secret"));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, missingError.getStatus());
        assertEquals("MAIL_MASTER_KEY_MISSING", missingError.getCode());
    }

    @Test
    void controllerEnforcesSuperAdminOnlyOnSettingsMutations() {
        DynamicMailDeliveryService service = mock(DynamicMailDeliveryService.class);
        MailSettingsAdminController controller = new MailSettingsAdminController(service);

        JwtAuthenticationToken regularAdmin = jwtWithRoles("ROLE_ADMIN");
        assertEquals(Map.of("canManageMailSettings", false), controller.permissions(regularAdmin));
        ApiException deniedGet = assertThrows(ApiException.class, () -> controller.get(regularAdmin));
        assertEquals(HttpStatus.FORBIDDEN, deniedGet.getStatus());
        assertEquals("MAIL_SUPER_ADMIN_ONLY", deniedGet.getCode());

        assertThrows(ApiException.class, () -> controller.save(regularAdmin, null));
        assertThrows(ApiException.class, () -> controller.test(regularAdmin, null));
        assertThrows(ApiException.class, () -> controller.reset(regularAdmin));

        JwtAuthenticationToken superAdmin = jwtWithRoles("ROLE_SUPER_ADMIN");
        assertEquals(Map.of("canManageMailSettings", true), controller.permissions(superAdmin));
    }

    @Test
    void saveEncryptsPasswordRedactsLogsAndSwitchesDeliveryImmediately() {
        JavaMailSender fallbackSender = mock(JavaMailSender.class);
        JavaMailSenderImpl dynamicSenderSpy = mock(JavaMailSenderImpl.class);
        MailSettingsRepository repo = mock(MailSettingsRepository.class);
        AtomicReference<MailSettingsEntity> stored = new AtomicReference<>();
        when(repo.findById((short) 1)).thenAnswer(inv -> Optional.ofNullable(stored.get()));
        when(repo.existsById((short) 1)).thenAnswer(inv -> stored.get() != null);
        when(repo.save(any(MailSettingsEntity.class))).thenAnswer(inv -> {
            MailSettingsEntity entity = inv.getArgument(0);
            stored.set(entity);
            return entity;
        });
        doAnswer(inv -> { stored.set(null); return null; }).when(repo).deleteById((short) 1);

        MailSecretCipher cipher = new MailSecretCipher(randomMasterKey());
        ObjectProvider<KidsChampAdminService> auditProvider = emptyProvider();
        ObjectProvider<UserRepository> userProvider = emptyProvider();

        DynamicMailDeliveryService service = new DynamicMailDeliveryService(
            fallbackSender, repo, cipher, auditProvider, userProvider,
            "env.smtp.example.com", 587, "env@example.com", "env-pass", "env-from@example.com", true, false
        ) {
            @Override
            protected JavaMailSenderImpl buildSender(String host, int port, String username, String password, boolean starttls, boolean ssl) {
                assertEquals("smtp.gmail.com", host);
                assertEquals(587, port);
                assertEquals("sender@aplustv.lk", username);
                assertEquals("gmail-app-password-16", password);
                assertTrue(starttls);
                assertFalse(ssl);
                return dynamicSenderSpy;
            }
        };

        // Before saving DB settings, uses environment fallback
        service.send("user@example.com", "Verify", "Code 111111");
        verify(fallbackSender, times(1)).send(any(SimpleMailMessage.class));
        verify(dynamicSenderSpy, never()).send(any(SimpleMailMessage.class));

        // Save new runtime SMTP configuration
        var saveReq = new DynamicMailDeliveryService.SaveMailSettingsRequest(
            true, "smtp.gmail.com", 587, "sender@aplustv.lk", "gmail-app-password-16", false, "noreply@aplustv.lk", true, false
        );
        assertFalse(saveReq.toString().contains("gmail-app-password-16"), "Request toString must redact password");

        var view = service.save(UUID.randomUUID(), saveReq);
        assertEquals("DATABASE", view.source());
        assertTrue(view.hasSavedPassword());
        assertEquals("smtp.gmail.com", view.host());
        assertNotNull(stored.get().getEncryptedPassword());
        assertNotEquals("gmail-app-password-16", stored.get().getEncryptedPassword());

        // Subsequent email immediately uses live DB sender
        service.send("user@example.com", "Verify", "Code 222222");
        ArgumentCaptor<SimpleMailMessage> msgCaptor = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(dynamicSenderSpy, times(1)).send(msgCaptor.capture());
        assertEquals("noreply@aplustv.lk", msgCaptor.getValue().getFrom());

        // Pausing delivery halts sending
        service.save(UUID.randomUUID(), new DynamicMailDeliveryService.SaveMailSettingsRequest(
            false, "smtp.gmail.com", 587, "sender@aplustv.lk", null, false, "noreply@aplustv.lk", true, false
        ));
        service.send("user@example.com", "Verify", "Code 333333");
        verify(dynamicSenderSpy, times(1)).send(any(SimpleMailMessage.class));

        // Resetting reverts cleanly back to environment defaults
        var reverted = service.resetToEnvironment(UUID.randomUUID());
        assertEquals("ENVIRONMENT", reverted.source());
        service.send("user@example.com", "Verify", "Code 444444");
        verify(fallbackSender, times(2)).send(any(SimpleMailMessage.class));
    }

    @Test
    void rejectsForbiddenHostsAndConflictingTlsModes() {
        MailSettingsRepository repo = mock(MailSettingsRepository.class);
        when(repo.findById((short) 1)).thenReturn(Optional.empty());
        DynamicMailDeliveryService service = new DynamicMailDeliveryService(
            mock(JavaMailSender.class), repo, new MailSecretCipher(randomMasterKey()),
            emptyProvider(), emptyProvider(), "", 587, "", "", "", true, false
        );

        UUID actor = UUID.randomUUID();
        assertThrows(ApiException.class, () -> service.save(actor, new DynamicMailDeliveryService.SaveMailSettingsRequest(
            true, "localhost", 587, "user@example.com", "pass1234", false, "from@example.com", true, false
        )));
        assertThrows(ApiException.class, () -> service.save(actor, new DynamicMailDeliveryService.SaveMailSettingsRequest(
            true, "169.254.169.254", 587, "user@example.com", "pass1234", false, "from@example.com", true, false
        )));
        for (String privateHost : List.of("10.0.0.1", "172.16.0.1", "192.168.1.10", "100.64.0.1", "fc00::1")) {
            assertThrows(ApiException.class, () -> service.save(actor, new DynamicMailDeliveryService.SaveMailSettingsRequest(
                true, privateHost, 587, "user@example.com", "pass1234", false, "from@example.com", true, false
            )), "Expected SSRF rejection for host: " + privateHost);
        }
        assertThrows(ApiException.class, () -> service.save(actor, new DynamicMailDeliveryService.SaveMailSettingsRequest(
            true, "smtp.gmail.com", 587, "user@example.com", "pass1234", false, "from@example.com", true, true
        )));
        assertThrows(ApiException.class, () -> service.save(actor, new DynamicMailDeliveryService.SaveMailSettingsRequest(
            true, "smtp.gmail.com", 587, "user@example.com", "pass1234", false, "bad\r\nheader@example.com", true, false
        )));
    }

    @Test
    void rateLimitFilterAndVerificationEmailListenerUseNewMailSettingsFlow() {
        PublicRequestRateLimitFilter filter = new PublicRequestRateLimitFilter("");
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/v1/admin/mail-settings/test");
        PublicRequestRateLimitFilter.Policy policy = filter.resolvePolicy(req);
        assertNotNull(policy);
        assertEquals("MAIL_SETTINGS_ADMIN", policy.category());

        DynamicMailDeliveryService delivery = mock(DynamicMailDeliveryService.class);
        VerificationEmailListener listener = new VerificationEmailListener(delivery, Duration.ofMinutes(10));
        listener.send(new VerificationEmailRequested("parent@example.com", "Parent", "123456"));
        ArgumentCaptor<String> textCaptor = ArgumentCaptor.forClass(String.class);
        verify(delivery).send(eq("parent@example.com"), eq("A Plus Kids security verification"), textCaptor.capture());
        assertTrue(textCaptor.getValue().contains("123456"));
        assertTrue(textCaptor.getValue().contains("10 minutes"));
    }
}
