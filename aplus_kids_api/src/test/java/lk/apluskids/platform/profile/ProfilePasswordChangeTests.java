package lk.apluskids.platform.profile;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import lk.apluskids.platform.auth.refresh.RefreshTokenRepository;
import lk.apluskids.platform.auth.verification.SecureTokenService;
import lk.apluskids.platform.child.ChildProfileRepository;
import lk.apluskids.platform.common.error.ApiException;
import lk.apluskids.platform.common.normalization.InputNormalizer;
import lk.apluskids.platform.notification.AccountNotificationService;
import lk.apluskids.platform.role.RoleEntity;
import lk.apluskids.platform.user.AccountStatus;
import lk.apluskids.platform.user.UserEntity;
import lk.apluskids.platform.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;

class ProfilePasswordChangeTests {
    private final UUID userId = UUID.randomUUID();
    private UserEntity user;
    private ProfileActionCodeRepository actionCodes;
    private PasswordEncoder passwordEncoder;
    private AccountNotificationService notifications;
    private ProfileService profiles;

    @BeforeEach
    void setup() {
        UserRepository users = mock(UserRepository.class);
        user = mock(UserEntity.class);
        actionCodes = mock(ProfileActionCodeRepository.class);
        passwordEncoder = mock(PasswordEncoder.class);
        notifications = mock(AccountNotificationService.class);
        RefreshTokenRepository refreshTokens = mock(RefreshTokenRepository.class);
        SecureTokenService secureTokens = mock(SecureTokenService.class);

        when(users.findByPublicId(userId)).thenReturn(Optional.of(user));
        when(users.findLockedByPublicId(userId)).thenReturn(Optional.of(user));
        when(user.getId()).thenReturn(42L);
        when(user.getPublicId()).thenReturn(userId);
        when(user.getStatus()).thenReturn(AccountStatus.ACTIVE);
        when(user.getPasswordHash()).thenReturn("current-hash");
        when(secureTokens.hash(anyString())).thenReturn("code-hash");
        when(refreshTokens.findAllByUserId(42L)).thenReturn(List.of());

        profiles = new ProfileService(
            users,
            mock(ChildProfileRepository.class),
            mock(InputNormalizer.class),
            passwordEncoder,
            refreshTokens,
            actionCodes,
            secureTokens,
            mock(ApplicationEventPublisher.class),
            notifications,
            mock(lk.apluskids.platform.security.SecurityAttemptBudget.class)
        );
    }

    @Test
    void passwordCannotChangeBeforeOtpConfirmation() {
        ProfileActionCodeEntity token = usableToken();
        when(actionCodes.findByCodeHash("code-hash")).thenReturn(Optional.of(token));
        allowValidPasswords();

        ApiException error = assertThrows(ApiException.class, () -> profiles.changePassword(userId, passwordRequest()));

        assertEquals("INVALID_SECURITY_CODE", error.getCode());
        verify(user, never()).setPasswordHash(anyString());
    }

    @Test
    void confirmedOtpUnlocksPasswordChangeAndIsConsumed() {
        ProfileActionCodeEntity token = usableToken();
        when(actionCodes.findByCodeHash("code-hash")).thenReturn(Optional.of(token));
        allowValidPasswords();
        when(passwordEncoder.encode("NewPass123!")).thenReturn("new-hash");

        profiles.verifyPasswordChangeCode(userId, new VerifyProfileActionRequest("123456"));
        profiles.changePassword(userId, passwordRequest());

        assertNotNull(token.getVerifiedAt());
        assertNotNull(token.getConsumedAt());
        verify(user).setPasswordHash("new-hash");
        verify(notifications).create(user, "PASSWORD_CHANGED", "Password changed", "Your account password was changed successfully.");
    }

    @Test
    void expiredOtpCannotBeConfirmed() {
        ProfileActionCodeEntity token = usableToken();
        token.setExpiresAt(Instant.now().minusSeconds(1));
        when(actionCodes.findByCodeHash("code-hash")).thenReturn(Optional.of(token));

        ApiException error = assertThrows(ApiException.class,
            () -> profiles.verifyPasswordChangeCode(userId, new VerifyProfileActionRequest("123456")));

        assertEquals("INVALID_SECURITY_CODE", error.getCode());
        assertNull(token.getVerifiedAt());
    }

    @Test
    void confirmedOtpCannotChangePasswordAfterFiveMinutes() {
        ProfileActionCodeEntity token = usableToken();
        token.setVerifiedAt(Instant.now().minusSeconds(301));
        when(actionCodes.findByCodeHash("code-hash")).thenReturn(Optional.of(token));
        allowValidPasswords();

        ApiException error = assertThrows(ApiException.class, () -> profiles.changePassword(userId, passwordRequest()));

        assertEquals("INVALID_SECURITY_CODE", error.getCode());
        verify(user, never()).setPasswordHash(anyString());
    }

    @Test
    void requestActionCodeBlocksVerifyEmailPurpose() {
        ApiException error = assertThrows(ApiException.class,
            () -> profiles.requestActionCode(userId, new RequestProfileActionCode(ProfileActionPurpose.VERIFY_EMAIL)));

        assertEquals(HttpStatus.BAD_REQUEST, error.getStatus());
        assertEquals("INVALID_PURPOSE", error.getCode());
        verify(actionCodes, never()).save(any());
    }

    @Test
    void verifyEmailRejectsAdminAccounts() {
        RoleEntity adminRole = mock(RoleEntity.class);
        when(adminRole.getName()).thenReturn("ROLE_ADMIN");
        when(user.getRoles()).thenReturn(Set.of(adminRole));

        ApiException requestError = assertThrows(ApiException.class,
            () -> profiles.requestEmailVerification(userId, "admin-new@example.com"));
        assertEquals(HttpStatus.FORBIDDEN, requestError.getStatus());
        assertEquals("ADMIN_EMAIL_INVITATION_REQUIRED", requestError.getCode());

        ApiException verifyError = assertThrows(ApiException.class,
            () -> profiles.verifyAddedEmail(userId, "123456"));
        assertEquals(HttpStatus.FORBIDDEN, verifyError.getStatus());
        assertEquals("ADMIN_EMAIL_INVITATION_REQUIRED", verifyError.getCode());
    }

    @Test
    void verifyPendingEmailBindsOtpHashToPendingTargetEmail() {
        SecureTokenService secureTokens = mock(SecureTokenService.class);
        when(secureTokens.hash(anyString())).thenAnswer(inv -> "HASH:" + inv.getArgument(0, String.class));
        UserRepository users = mock(UserRepository.class);
        when(users.findByPublicId(userId)).thenReturn(Optional.of(user));
        when(users.findLockedByPublicId(userId)).thenReturn(Optional.of(user));
        when(user.getRoles()).thenReturn(Set.of());
        when(user.getPendingEmail()).thenReturn("victim@example.com");

        ProfileService boundProfiles = new ProfileService(
            users,
            mock(ChildProfileRepository.class),
            mock(InputNormalizer.class),
            passwordEncoder,
            mock(RefreshTokenRepository.class),
            actionCodes,
            secureTokens,
            mock(ApplicationEventPublisher.class),
            notifications,
            mock(lk.apluskids.platform.security.SecurityAttemptBudget.class)
        );

        ProfileActionCodeEntity attackerToken = usableToken();
        when(actionCodes.findByCodeHash("HASH:" + userId + ":VERIFY_EMAIL:attacker@example.com:123456"))
            .thenReturn(Optional.of(attackerToken));
        when(actionCodes.findByCodeHash("HASH:" + userId + ":VERIFY_EMAIL:victim@example.com:123456"))
            .thenReturn(Optional.empty());

        ApiException error = assertThrows(ApiException.class,
            () -> boundProfiles.verifyAddedEmail(userId, "123456"));

        assertEquals("INVALID_SECURITY_CODE", error.getCode());
        verify(user, never()).setEmail(anyString());
    }

    private ProfileActionCodeEntity usableToken() {
        ProfileActionCodeEntity token = new ProfileActionCodeEntity();
        token.setIssuedAt(Instant.now().minusSeconds(5));
        token.setExpiresAt(Instant.now().plusSeconds(55));
        return token;
    }

    private void allowValidPasswords() {
        when(passwordEncoder.matches("CurrentPass1!", "current-hash")).thenReturn(true);
        when(passwordEncoder.matches("NewPass123!", "current-hash")).thenReturn(false);
    }

    private ChangePasswordRequest passwordRequest() {
        return new ChangePasswordRequest("CurrentPass1!", "NewPass123!", "NewPass123!", "123456");
    }
}
