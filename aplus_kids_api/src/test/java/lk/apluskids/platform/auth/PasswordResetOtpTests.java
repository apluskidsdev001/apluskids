package lk.apluskids.platform.auth;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lk.apluskids.platform.auth.dto.CompletePasswordResetRequest;
import lk.apluskids.platform.auth.dto.ForgotPasswordRequest;
import lk.apluskids.platform.auth.dto.VerifyPasswordResetCodeRequest;
import lk.apluskids.platform.auth.refresh.RefreshTokenEntity;
import lk.apluskids.platform.auth.refresh.RefreshTokenRepository;
import lk.apluskids.platform.auth.verification.*;
import lk.apluskids.platform.child.ChildProfileRepository;
import lk.apluskids.platform.common.error.ApiException;
import lk.apluskids.platform.common.normalization.InputNormalizer;
import lk.apluskids.platform.consent.ConsentRecordRepository;
import lk.apluskids.platform.notification.PasswordResetEmailListener;
import lk.apluskids.platform.role.RoleRepository;
import lk.apluskids.platform.security.JwtTokenService;
import lk.apluskids.platform.user.UserEntity;
import lk.apluskids.platform.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;

class PasswordResetOtpTests {
    private static final String EMAIL = "parent@example.com";
    private static final String CODE = "123456";

    private UserRepository users;
    private UserEntity user;
    private PasswordResetTokenRepository passwordResetTokens;
    private PasswordEncoder passwordEncoder;
    private SecureTokenService secureTokens;
    private ApplicationEventPublisher events;
    private RefreshTokenRepository refreshTokens;
    private AuthService auth;

    @BeforeEach
    void setup() {
        users = mock(UserRepository.class);
        user = mock(UserEntity.class);
        passwordResetTokens = mock(PasswordResetTokenRepository.class);
        passwordEncoder = mock(PasswordEncoder.class);
        secureTokens = mock(SecureTokenService.class);
        events = mock(ApplicationEventPublisher.class);
        refreshTokens = mock(RefreshTokenRepository.class);
        InputNormalizer normalizer = mock(InputNormalizer.class);

        when(normalizer.email(anyString())).thenAnswer(invocation -> invocation.getArgument(0, String.class).trim().toLowerCase());
        when(user.getId()).thenReturn(42L);
        when(user.getPublicId()).thenReturn(UUID.randomUUID());
        when(user.getEmail()).thenReturn(EMAIL);
        when(user.getAccountHolderName()).thenReturn("Parent Account");
        when(user.getStatus()).thenReturn(lk.apluskids.platform.user.AccountStatus.ACTIVE);
        when(secureTokens.hash(anyString())).thenAnswer(invocation ->
            invocation.getArgument(0, String.class).endsWith(CODE) ? "otp-hash" : "wrong-hash"
        );
        when(refreshTokens.findAllByUserId(42L)).thenReturn(List.of());

        auth = new AuthService(
            users,
            mock(RoleRepository.class),
            mock(ChildProfileRepository.class),
            mock(ConsentRecordRepository.class),
            mock(EmailVerificationTokenRepository.class),
            passwordEncoder,
            normalizer,
            secureTokens,
            events,
            refreshTokens,
            mock(JwtTokenService.class),
            passwordResetTokens,
            Duration.ofMinutes(10),
            Duration.ofDays(1),
            Duration.ofDays(30),
            Duration.ofMinutes(10),
            mock(lk.apluskids.platform.security.SecurityAttemptBudget.class)
        );
    }

    @Test
    void forgotPasswordSendsAHashedOtpInsteadOfALink() {
        when(users.findByEmailIgnoreCase(EMAIL)).thenReturn(Optional.of(user));
        when(passwordResetTokens.findFirstByUserIdAndResetMethodOrderByIssuedAtDesc(42L, PasswordResetMethod.OTP))
            .thenReturn(Optional.empty());
        when(passwordResetTokens.findAllByUserIdAndConsumedAtIsNullAndRevokedAtIsNull(42L)).thenReturn(List.of());
        when(secureTokens.generateNumericCode()).thenReturn(CODE);

        auth.forgotPassword(new ForgotPasswordRequest(EMAIL));

        ArgumentCaptor<PasswordResetTokenEntity> tokenCaptor = ArgumentCaptor.forClass(PasswordResetTokenEntity.class);
        verify(passwordResetTokens).save(tokenCaptor.capture());
        assertEquals(PasswordResetMethod.OTP, tokenCaptor.getValue().getResetMethod());
        verify(secureTokens, never()).generate();

        ArgumentCaptor<PasswordResetEmailRequested> eventCaptor = ArgumentCaptor.forClass(PasswordResetEmailRequested.class);
        verify(events).publishEvent(eventCaptor.capture());
        assertEquals(CODE, eventCaptor.getValue().code());
        assertEquals(10, eventCaptor.getValue().expiresInMinutes());
    }

    @Test
    void expiredOtpCannotBeConfirmed() {
        PasswordResetTokenEntity token = otpToken();
        token.setExpiresAt(Instant.now().minusSeconds(1));
        prepareExistingToken(token);

        ApiException error = assertThrows(ApiException.class,
            () -> auth.verifyPasswordResetCode(new VerifyPasswordResetCodeRequest(EMAIL, CODE)));

        assertEquals("INVALID_PASSWORD_RESET_CODE", error.getCode());
        assertNull(token.getVerifiedAt());
    }

    @Test
    void passwordCannotChangeBeforeOtpConfirmation() {
        PasswordResetTokenEntity token = otpToken();
        prepareExistingToken(token);

        ApiException error = assertThrows(ApiException.class,
            () -> auth.completePasswordReset(completeRequest()));

        assertEquals("INVALID_PASSWORD_RESET_CODE", error.getCode());
        verify(user, never()).setPasswordHash(anyString());
    }

    @Test
    void confirmedOtpChangesPasswordOnceAndRevokesSessions() {
        PasswordResetTokenEntity token = otpToken();
        RefreshTokenEntity session = mock(RefreshTokenEntity.class);
        prepareExistingToken(token);
        when(passwordEncoder.encode("NewPass123!")).thenReturn("new-hash");
        when(passwordResetTokens.findAllByUserIdAndConsumedAtIsNullAndRevokedAtIsNull(42L)).thenReturn(List.of(token));
        when(refreshTokens.findAllByUserId(42L)).thenReturn(List.of(session));

        auth.verifyPasswordResetCode(new VerifyPasswordResetCodeRequest(EMAIL, CODE));
        auth.completePasswordReset(completeRequest());

        assertNotNull(token.getVerifiedAt());
        assertNotNull(token.getConsumedAt());
        verify(user).setPasswordHash("new-hash");
        verify(user).setFailedLoginCount(0);
        verify(user).setLockedUntil(null);
        verify(session).setRevocationReason("PASSWORD_RESET");

        ApiException replay = assertThrows(ApiException.class,
            () -> auth.completePasswordReset(completeRequest()));
        assertEquals("INVALID_PASSWORD_RESET_CODE", replay.getCode());
    }

    @Test
    void passwordResetEmailContainsOtpAndNoResetLink() {
        JavaMailSender mailSender = mock(JavaMailSender.class);
        PasswordResetEmailListener listener = new PasswordResetEmailListener(mailSender, "security@apluskids.test");

        listener.send(new PasswordResetEmailRequested(EMAIL, "Parent Account", CODE, 10));

        ArgumentCaptor<SimpleMailMessage> messageCaptor = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(messageCaptor.capture());
        assertNotNull(messageCaptor.getValue().getText());
        assertTrue(messageCaptor.getValue().getText().contains(CODE));
        assertFalse(messageCaptor.getValue().getText().contains("/reset-password"));
        assertFalse(messageCaptor.getValue().getText().contains("http"));
    }

    @Test
    void fiveIncorrectCodesRevokeTheOtp() {
        PasswordResetTokenEntity token = otpToken();
        prepareExistingToken(token);

        for (int attempt = 1; attempt <= 5; attempt++) {
            ApiException error = assertThrows(ApiException.class,
                () -> auth.verifyPasswordResetCode(new VerifyPasswordResetCodeRequest(EMAIL, "654321")));
            assertEquals("INVALID_PASSWORD_RESET_CODE", error.getCode());
        }

        assertEquals(5, token.getFailedAttempts());
        assertNotNull(token.getRevokedAt());
        assertThrows(ApiException.class,
            () -> auth.verifyPasswordResetCode(new VerifyPasswordResetCodeRequest(EMAIL, CODE)));
    }

    private void prepareExistingToken(PasswordResetTokenEntity token) {
        when(users.findByEmailIgnoreCase(EMAIL)).thenReturn(Optional.of(user));
        when(passwordResetTokens.findFirstByUserIdAndResetMethodOrderByIssuedAtDesc(42L, PasswordResetMethod.OTP))
            .thenReturn(Optional.of(token));
    }

    private PasswordResetTokenEntity otpToken() {
        PasswordResetTokenEntity token = new PasswordResetTokenEntity();
        token.setUser(user);
        token.setTokenHash("otp-hash");
        token.setResetMethod(PasswordResetMethod.OTP);
        token.setIssuedAt(Instant.now().minusSeconds(5));
        token.setExpiresAt(Instant.now().plusSeconds(595));
        return token;
    }

    private CompletePasswordResetRequest completeRequest() {
        return new CompletePasswordResetRequest(EMAIL, CODE, "NewPass123!", "NewPass123!");
    }
}
