package lk.apluskids.platform.adminmanagement;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import jakarta.persistence.EntityManager;
import jakarta.servlet.FilterChain;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import lk.apluskids.platform.auth.AuthService;
import lk.apluskids.platform.auth.dto.ResetPasswordRequest;
import lk.apluskids.platform.auth.refresh.RefreshTokenRepository;
import lk.apluskids.platform.auth.verification.EmailVerificationTokenRepository;
import lk.apluskids.platform.auth.verification.PasswordResetMethod;
import lk.apluskids.platform.auth.verification.PasswordResetTokenEntity;
import lk.apluskids.platform.auth.verification.PasswordResetTokenRepository;
import lk.apluskids.platform.auth.verification.SecureTokenService;
import lk.apluskids.platform.child.ChildProfileRepository;
import lk.apluskids.platform.common.MediaCleanupService;
import lk.apluskids.platform.common.error.ApiException;
import lk.apluskids.platform.common.error.AuthenticationAttemptException;
import lk.apluskids.platform.common.normalization.InputNormalizer;
import lk.apluskids.platform.consent.ConsentRecordRepository;
import lk.apluskids.platform.kidschamp.KidsChampAdminService;
import lk.apluskids.platform.notification.AccountNotificationService;
import lk.apluskids.platform.notification.ProfileActionEmailListener;
import lk.apluskids.platform.profile.ProfileActionCodeEntity;
import lk.apluskids.platform.profile.ProfileActionCodeRepository;
import lk.apluskids.platform.profile.ProfileActionEmailRequested;
import lk.apluskids.platform.profile.ProfileActionPurpose;
import lk.apluskids.platform.profile.ProfileService;
import lk.apluskids.platform.profile.RequestProfileActionCode;
import lk.apluskids.platform.role.RoleEntity;
import lk.apluskids.platform.role.RoleRepository;
import lk.apluskids.platform.security.ActiveAdministratorFilter;
import lk.apluskids.platform.security.JwtTokenService;
import lk.apluskids.platform.security.PublicRequestRateLimitFilter;
import lk.apluskids.platform.security.SecurityAttemptBudget;
import lk.apluskids.platform.user.AccountStatus;
import lk.apluskids.platform.user.UserEntity;
import lk.apluskids.platform.user.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

class RemediationRegressionTests {

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void untrustedRemoteAddressCannotSpoofForwardedForHeaderToBypassRateLimit() throws Exception {
        PublicRequestRateLimitFilter filter = new PublicRequestRateLimitFilter("");
        FilterChain chain = mock(FilterChain.class);

        for (int i = 1; i <= 30; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/v1/kids-champ/submissions");
            req.setRemoteAddr("203.0.113.10");
            req.addHeader("X-Forwarded-For", "198.51.100." + i);
            MockHttpServletResponse res = new MockHttpServletResponse();
            filter.doFilter(req, res, chain);
            assertEquals(200, res.getStatus(), "Request " + i + " should be allowed");
        }

        MockHttpServletRequest blockedReq = new MockHttpServletRequest("POST", "/api/v1/kids-champ/submissions");
        blockedReq.setRemoteAddr("203.0.113.10");
        blockedReq.addHeader("X-Forwarded-For", "198.51.100.250");
        MockHttpServletResponse blockedRes = new MockHttpServletResponse();
        filter.doFilter(blockedReq, blockedRes, chain);

        assertEquals(429, blockedRes.getStatus());
        assertTrue(blockedRes.getContentAsString().contains("REQUEST_LIMIT"));
    }

    @Test
    void trustedReverseProxyUsesRightmostUntrustedClientAddressAndSeparateEndpointBuckets() throws Exception {
        PublicRequestRateLimitFilter filter = new PublicRequestRateLimitFilter("127.0.0.1,10.0.0.5");

        MockHttpServletRequest spoofedChain = new MockHttpServletRequest("POST", "/api/v1/auth/login");
        spoofedChain.setRemoteAddr("10.0.0.5");
        spoofedChain.addHeader("X-Forwarded-For", "198.51.100.99, 203.0.113.55, 127.0.0.1");
        assertEquals("203.0.113.55", filter.resolveClientIp(spoofedChain));

        FilterChain chain = mock(FilterChain.class);
        for (int i = 1; i <= 30; i++) {
            MockHttpServletRequest subReq = new MockHttpServletRequest("POST", "/api/v1/kids-champ/submissions");
            subReq.setRemoteAddr("10.0.0.5");
            subReq.addHeader("X-Forwarded-For", "203.0.113.77");
            MockHttpServletResponse subRes = new MockHttpServletResponse();
            filter.doFilter(subReq, subRes, chain);
            assertEquals(200, subRes.getStatus());
        }

        MockHttpServletRequest adReq = new MockHttpServletRequest("POST", "/api/v1/advertisements/test-ad/impression");
        adReq.setRemoteAddr("10.0.0.5");
        adReq.addHeader("X-Forwarded-For", "203.0.113.77");
        MockHttpServletResponse adRes = new MockHttpServletResponse();
        filter.doFilter(adReq, adRes, chain);
        assertEquals(200, adRes.getStatus(), "Advertisement impression bucket must be isolated from Kids Champ submission bucket");
    }

    @Test
    void legacyResetPasswordRejectsOtpTokensAndRevokesExpiredLinkTokensAfterFiveFailedAttempts() {
        UserRepository users = mock(UserRepository.class);
        PasswordResetTokenRepository resetTokens = mock(PasswordResetTokenRepository.class);
        PasswordEncoder passwordEncoder = mock(PasswordEncoder.class);
        SecureTokenService secureTokens = mock(SecureTokenService.class);
        RefreshTokenRepository refreshTokens = mock(RefreshTokenRepository.class);
        SecurityAttemptBudget budget = mock(SecurityAttemptBudget.class);

        AuthService auth = new AuthService(
            users,
            mock(RoleRepository.class),
            mock(ChildProfileRepository.class),
            mock(ConsentRecordRepository.class),
            mock(EmailVerificationTokenRepository.class),
            passwordEncoder,
            mock(InputNormalizer.class),
            secureTokens,
            mock(ApplicationEventPublisher.class),
            refreshTokens,
            mock(JwtTokenService.class),
            resetTokens,
            Duration.ofMinutes(10),
            Duration.ofDays(1),
            Duration.ofDays(30),
            Duration.ofMinutes(10),
            budget
        );

        UserEntity user = mock(UserEntity.class);
        when(user.getId()).thenReturn(99L);
        when(user.getPublicId()).thenReturn(UUID.randomUUID());

        PasswordResetTokenEntity otpToken = new PasswordResetTokenEntity();
        otpToken.setUser(user);
        otpToken.setResetMethod(PasswordResetMethod.OTP);
        otpToken.setTokenHash("otp-hash");
        otpToken.setIssuedAt(Instant.now().minusSeconds(30));
        otpToken.setExpiresAt(Instant.now().plusSeconds(300));

        when(secureTokens.hash("otp-raw")).thenReturn("otp-hash");
        when(resetTokens.findByTokenHash("otp-hash")).thenReturn(Optional.of(otpToken));

        AuthenticationAttemptException otpRejected = assertThrows(
            AuthenticationAttemptException.class,
            () -> auth.resetPassword(new ResetPasswordRequest("otp-raw", "NewPass123!", "NewPass123!"))
        );
        assertEquals("INVALID_RESET_TOKEN", otpRejected.getCode());
        assertEquals(1, otpToken.getFailedAttempts());
        verify(user, never()).setPasswordHash(anyString());

        PasswordResetTokenEntity expiredLinkToken = new PasswordResetTokenEntity();
        expiredLinkToken.setUser(user);
        expiredLinkToken.setResetMethod(PasswordResetMethod.LINK);
        expiredLinkToken.setTokenHash("link-hash");
        expiredLinkToken.setIssuedAt(Instant.now().minusSeconds(900));
        expiredLinkToken.setExpiresAt(Instant.now().minusSeconds(60));
        expiredLinkToken.setFailedAttempts(4);

        when(secureTokens.hash("link-raw")).thenReturn("link-hash");
        when(resetTokens.findByTokenHash("link-hash")).thenReturn(Optional.of(expiredLinkToken));

        assertThrows(
            AuthenticationAttemptException.class,
            () -> auth.resetPassword(new ResetPasswordRequest("link-raw", "NewPass123!", "NewPass123!"))
        );
        assertEquals(5, expiredLinkToken.getFailedAttempts());
        assertNotNull(expiredLinkToken.getRevokedAt());
    }

    @Test
    void permanentDeletionRejectsAdministratorMembershipEvenWithoutUserRoles() {
        UserRepository users = mock(UserRepository.class);
        ChildProfileRepository children = mock(ChildProfileRepository.class);
        ProfileActionCodeRepository profileCodes = mock(ProfileActionCodeRepository.class);
        AccountDeletionConfirmationRepository confirmations = mock(AccountDeletionConfirmationRepository.class);
        KidsChampAdminService kidsChamp = mock(KidsChampAdminService.class);
        SecureTokenService tokens = mock(SecureTokenService.class);
        ApplicationEventPublisher events = mock(ApplicationEventPublisher.class);
        EntityManager em = mock(EntityManager.class);
        AdministratorMembershipRepository memberships = mock(AdministratorMembershipRepository.class);

        AccountPermanentDeletionService service = new AccountPermanentDeletionService(
            users, children, profileCodes, confirmations, kidsChamp, tokens, events, em, memberships
        );

        UUID requesterId = UUID.randomUUID();
        RoleEntity superAdminRole = mock(RoleEntity.class);
        when(superAdminRole.getName()).thenReturn("ROLE_SUPER_ADMIN");
        UserEntity requester = mock(UserEntity.class);
        when(requester.getId()).thenReturn(1L);
        when(requester.getPublicId()).thenReturn(requesterId);
        when(requester.getStatus()).thenReturn(AccountStatus.ACTIVE);
        when(requester.getEmailVerifiedAt()).thenReturn(Instant.now());
        when(requester.isBootstrapPending()).thenReturn(false);
        when(requester.getRoles()).thenReturn(Set.of(superAdminRole));
        when(users.findByPublicId(requesterId)).thenReturn(Optional.of(requester));

        UUID pendingAdminPublicId = UUID.randomUUID();
        UserEntity pendingAdmin = mock(UserEntity.class);
        when(pendingAdmin.getId()).thenReturn(55L);
        when(pendingAdmin.getPublicId()).thenReturn(pendingAdminPublicId);
        when(pendingAdmin.getRoles()).thenReturn(Set.of());
        when(users.findByPublicId(pendingAdminPublicId)).thenReturn(Optional.of(pendingAdmin));
        when(memberships.existsByUserId(55L)).thenReturn(true);

        ApiException error = assertThrows(
            ApiException.class,
            () -> service.request(
                requesterId,
                List.of(new AccountPermanentDeletionService.DeletionTarget("REGISTERED", pendingAdminPublicId))
            )
        );
        assertEquals(HttpStatus.FORBIDDEN, error.getStatus());
        assertEquals("ADMIN_ACCOUNT_PERMANENT_DELETION_FORBIDDEN", error.getCode());
    }

    @Test
    void profileActionCodeDefaultsToTenMinutesAndFormatsNotificationAccordingly() {
        UserRepository users = mock(UserRepository.class);
        ProfileActionCodeRepository actionCodes = mock(ProfileActionCodeRepository.class);
        SecureTokenService secureTokens = mock(SecureTokenService.class);
        ApplicationEventPublisher events = mock(ApplicationEventPublisher.class);

        UUID userId = UUID.randomUUID();
        UserEntity user = mock(UserEntity.class);
        when(user.getId()).thenReturn(42L);
        when(user.getPublicId()).thenReturn(userId);
        when(user.getEmail()).thenReturn("parent@example.com");
        when(user.getAccountHolderName()).thenReturn("Parent Account");
        when(user.getStatus()).thenReturn(AccountStatus.ACTIVE);
        when(users.findByPublicId(userId)).thenReturn(Optional.of(user));
        when(actionCodes.findFirstByUserIdAndPurposeOrderByIssuedAtDesc(42L, ProfileActionPurpose.CHANGE_PASSWORD))
            .thenReturn(Optional.empty());
        when(actionCodes.findAllByUserIdAndPurposeAndConsumedAtIsNullAndRevokedAtIsNull(42L, ProfileActionPurpose.CHANGE_PASSWORD))
            .thenReturn(List.of());
        when(secureTokens.generateNumericCode()).thenReturn("654321");
        when(secureTokens.hash("654321")).thenReturn("code-hash");

        ProfileService profiles = new ProfileService(
            users,
            mock(ChildProfileRepository.class),
            mock(InputNormalizer.class),
            mock(PasswordEncoder.class),
            mock(RefreshTokenRepository.class),
            actionCodes,
            secureTokens,
            events,
            mock(AccountNotificationService.class),
            mock(SecurityAttemptBudget.class)
        );

        profiles.requestActionCode(userId, new RequestProfileActionCode(ProfileActionPurpose.CHANGE_PASSWORD));

        ArgumentCaptor<ProfileActionCodeEntity> savedCode = ArgumentCaptor.forClass(ProfileActionCodeEntity.class);
        verify(actionCodes).save(savedCode.capture());
        assertEquals(
            10L,
            Duration.between(savedCode.getValue().getIssuedAt(), savedCode.getValue().getExpiresAt()).toMinutes()
        );

        JavaMailSender mailSender = mock(JavaMailSender.class);
        ProfileActionEmailListener listener = new ProfileActionEmailListener(
            mailSender, "no-reply@apluskids.lk", Duration.ofMinutes(10)
        );
        listener.send(new ProfileActionEmailRequested(
            "parent@example.com", "Parent Account", "654321", ProfileActionPurpose.CHANGE_PASSWORD
        ));
        ArgumentCaptor<SimpleMailMessage> emailCaptor = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(emailCaptor.capture());
        assertTrue(emailCaptor.getValue().getText().contains("expires in 10 minutes"));
    }

    @Test
    void mediaCleanupBoundsRetriesAndPurgesExpiredTokens() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        when(jdbc.queryForList(anyString(), eq(MediaCleanupService.MAX_ATTEMPTS))).thenReturn(List.of());

        MediaCleanupService cleanup = new MediaCleanupService(
            jdbc, "./target/test-media/kids", "./target/test-media/ads", "./target/test-media/events"
        );
        cleanup.processPending();

        verify(jdbc).queryForList(
            "select id,storage_scope,filename,attempts from media_cleanup_jobs where attempts < ? order by attempts asc, id asc limit 100 for update skip locked",
            MediaCleanupService.MAX_ATTEMPTS
        );

        Instant cutoff = Instant.parse("2026-10-15T00:00:00Z");
        Timestamp expectedTs = Timestamp.from(cutoff);
        when(jdbc.update(anyString(), any(Object[].class))).thenReturn(2);

        int purged = cleanup.purgeExpiredTokens(cutoff);
        assertEquals(12, purged);
        verify(jdbc).update(
            "delete from refresh_tokens where expires_at < ? or (revoked_at is not null and revoked_at < ?)",
            expectedTs, expectedTs
        );
        verify(jdbc).update(
            "delete from email_verification_tokens where expires_at < ? or (consumed_at is not null and consumed_at < ?) or (revoked_at is not null and revoked_at < ?)",
            expectedTs, expectedTs, expectedTs
        );
        verify(jdbc).update(
            "delete from password_reset_tokens where expires_at < ? or (consumed_at is not null and consumed_at < ?) or (revoked_at is not null and revoked_at < ?)",
            expectedTs, expectedTs, expectedTs
        );
        verify(jdbc).update(
            "delete from profile_action_codes where expires_at < ? or (consumed_at is not null and consumed_at < ?) or (revoked_at is not null and revoked_at < ?)",
            expectedTs, expectedTs, expectedTs
        );
        verify(jdbc).update(
            "delete from account_deletion_confirmations where expires_at < ? or (consumed_at is not null and consumed_at < ?) or (revoked_at is not null and revoked_at < ?)",
            expectedTs, expectedTs, expectedTs
        );
        verify(jdbc).update(
            "delete from security_attempt_budgets where window_started_at < ?",
            expectedTs
        );
    }

    @Test
    void activeAdministratorFilterDistinguishesFamilyAndAdminSessions() throws Exception {
        UserRepository users = mock(UserRepository.class);
        AdministratorMembershipRepository memberships = mock(AdministratorMembershipRepository.class);
        ActiveAdministratorFilter filter = new ActiveAdministratorFilter(users, memberships);
        FilterChain chain = mock(FilterChain.class);

        UUID familyUserId = UUID.randomUUID();
        UserEntity suspendedFamilyUser = mock(UserEntity.class);
        when(suspendedFamilyUser.getPublicId()).thenReturn(familyUserId);
        when(suspendedFamilyUser.getStatus()).thenReturn(AccountStatus.SUSPENDED);
        when(suspendedFamilyUser.getRoles()).thenReturn(Set.of());
        when(users.findByPublicId(familyUserId)).thenReturn(Optional.of(suspendedFamilyUser));
        when(memberships.findByUserPublicId(familyUserId)).thenReturn(Optional.empty());

        Jwt familyJwt = new Jwt(
            "token-family",
            Instant.now().minusSeconds(60),
            Instant.now().plusSeconds(600),
            Map.of("alg", "HS256"),
            Map.of("sub", familyUserId.toString(), "roles", List.of("ROLE_USER"))
        );
        SecurityContextHolder.getContext().setAuthentication(
            new JwtAuthenticationToken(familyJwt, List.of(new SimpleGrantedAuthority("ROLE_USER")))
        );

        MockHttpServletRequest familyReq = new MockHttpServletRequest("GET", "/api/v1/profile");
        MockHttpServletResponse familyRes = new MockHttpServletResponse();
        filter.doFilter(familyReq, familyRes, chain);

        assertEquals(401, familyRes.getStatus());
        assertTrue(familyRes.getContentAsString().contains("\"code\":\"SESSION_UNAVAILABLE\""));

        UUID adminUserId = UUID.randomUUID();
        UserEntity demotedAdmin = mock(UserEntity.class);
        when(demotedAdmin.getPublicId()).thenReturn(adminUserId);
        when(demotedAdmin.getStatus()).thenReturn(AccountStatus.ACTIVE);
        when(demotedAdmin.getRoles()).thenReturn(Set.of());
        when(users.findByPublicId(adminUserId)).thenReturn(Optional.of(demotedAdmin));
        when(memberships.findByUserPublicId(adminUserId)).thenReturn(Optional.empty());

        Jwt adminJwt = new Jwt(
            "token-admin",
            Instant.now().minusSeconds(60),
            Instant.now().plusSeconds(600),
            Map.of("alg", "HS256"),
            Map.of("sub", adminUserId.toString(), "roles", List.of("ROLE_ADMIN"))
        );
        SecurityContextHolder.getContext().setAuthentication(
            new JwtAuthenticationToken(adminJwt, List.of(new SimpleGrantedAuthority("ROLE_ADMIN")))
        );

        MockHttpServletRequest adminReq = new MockHttpServletRequest("GET", "/api/v1/admin/kids-champ/overview");
        MockHttpServletResponse adminRes = new MockHttpServletResponse();
        filter.doFilter(adminReq, adminRes, chain);

        assertEquals(403, adminRes.getStatus());
        assertTrue(adminRes.getContentAsString().contains("\"code\":\"ADMIN_SESSION_UNAVAILABLE\""));
    }

    @Test
    void accountManagementReturnsAdminRequiredForNonAdminAndSuperAdminRequiredForPermanentDeletion() {
        AccountManagementAdminController controller = new AccountManagementAdminController(
            mock(UserRepository.class),
            mock(ChildProfileRepository.class),
            mock(KidsChampAdminService.class),
            mock(AdministratorMembershipRepository.class),
            mock(AccountPermanentDeletionService.class)
        );

        Jwt userJwt = new Jwt(
            "token-user",
            Instant.now().minusSeconds(30),
            Instant.now().plusSeconds(300),
            Map.of("alg", "HS256"),
            Map.of("sub", UUID.randomUUID().toString(), "roles", List.of("ROLE_USER"))
        );
        JwtAuthenticationToken userAuth = new JwtAuthenticationToken(userJwt);

        ApiException nonAdminError = assertThrows(ApiException.class, () -> controller.overview(userAuth));
        assertEquals(HttpStatus.FORBIDDEN, nonAdminError.getStatus());
        assertEquals("ADMIN_REQUIRED", nonAdminError.getCode());

        Jwt adminJwt = new Jwt(
            "token-admin",
            Instant.now().minusSeconds(30),
            Instant.now().plusSeconds(300),
            Map.of("alg", "HS256"),
            Map.of("sub", UUID.randomUUID().toString(), "roles", List.of("ROLE_ADMIN"))
        );
        JwtAuthenticationToken adminAuth = new JwtAuthenticationToken(adminJwt);

        ApiException regularAdminPermanentDeleteError = assertThrows(
            ApiException.class,
            () -> controller.requestPermanentDeletionCode(adminAuth, List.of())
        );
        assertEquals(HttpStatus.FORBIDDEN, regularAdminPermanentDeleteError.getStatus());
        assertEquals("SUPER_ADMIN_REQUIRED", regularAdminPermanentDeleteError.getCode());
    }
}
