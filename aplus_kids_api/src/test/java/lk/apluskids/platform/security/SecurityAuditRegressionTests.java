package lk.apluskids.platform.security;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import jakarta.servlet.FilterChain;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import lk.apluskids.platform.adminmanagement.AdministratorMembershipEntity;
import lk.apluskids.platform.adminmanagement.AdministratorMembershipRepository;
import lk.apluskids.platform.adminmanagement.AdministratorMembershipStatus;
import lk.apluskids.platform.role.RoleEntity;
import lk.apluskids.platform.user.AccountStatus;
import lk.apluskids.platform.user.UserEntity;
import lk.apluskids.platform.user.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

class SecurityAuditRegressionTests {

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void requestPathsDecodesPercentEncodedAdminAndAuthPaths() {
        MockHttpServletRequest adminEncoded = new MockHttpServletRequest("GET", "/%61pi/v1/admin/site-content/home");
        assertEquals("/api/v1/admin/site-content/home", RequestPaths.normalized(adminEncoded));

        MockHttpServletRequest authEncoded = new MockHttpServletRequest("POST", "/api/v1/auth/%6cogin");
        assertEquals("/api/v1/auth/login", RequestPaths.normalized(authEncoded));

        MockHttpServletRequest trackEncoded = new MockHttpServletRequest("GET", "/api/v1/kids-champ/tr%61ck/KC-123");
        assertEquals("/api/v1/kids-champ/track/KC-123", RequestPaths.normalized(trackEncoded));
    }

    @Test
    void activeAdministratorFilterBlocksPercentEncodedAdminRouteAndSuspendedMembership() throws Exception {
        UUID userId = UUID.randomUUID();
        RoleEntity adminRole = mock(RoleEntity.class);
        when(adminRole.getName()).thenReturn("ROLE_ADMIN");
        UserEntity user = mock(UserEntity.class);
        when(user.getPublicId()).thenReturn(userId);
        when(user.getStatus()).thenReturn(AccountStatus.ACTIVE);
        when(user.getRoles()).thenReturn(Set.of(adminRole));
        when(user.isBootstrapPending()).thenReturn(false);
        when(user.getCredentialsChangedAt()).thenReturn(null);

        AdministratorMembershipEntity membership = mock(AdministratorMembershipEntity.class);
        when(membership.getStatus()).thenReturn(AdministratorMembershipStatus.SUSPENDED);

        UserRepository users = mock(UserRepository.class);
        when(users.findByPublicId(userId)).thenReturn(Optional.of(user));
        AdministratorMembershipRepository memberships = mock(AdministratorMembershipRepository.class);
        when(memberships.findByUserPublicId(userId)).thenReturn(Optional.of(membership));

        Jwt jwt = Jwt.withTokenValue("synthetic-token")
            .header("alg", "HS256")
            .subject(userId.toString())
            .claim("roles", List.of("ROLE_ADMIN"))
            .issuedAt(Instant.now())
            .expiresAt(Instant.now().plusSeconds(300))
            .build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt));

        ActiveAdministratorFilter filter = new ActiveAdministratorFilter(users, memberships);
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/%61pi/v1/admin/youtube/dashboard");
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);

        filter.doFilter(request, response, chain);

        assertEquals(403, response.getStatus());
        assertTrue(response.getContentAsString().contains("ADMIN_SESSION_UNAVAILABLE"));
        verifyNoInteractions(chain);
    }

    @Test
    void rateLimitFilterNormalizesEncodedPathsIgnoresSpoofedForwardedForAndBucketsIpv6() throws Exception {
        PublicRequestRateLimitFilter filter = new PublicRequestRateLimitFilter("127.0.0.1/32");

        // Encoded birthday request resolves to BIRTHDAY_REQUEST (limit 5/min)
        MockHttpServletRequest encodedBirthday = new MockHttpServletRequest("POST", "/%61pi/v1/birthd%61y/requests");
        var policy = filter.resolvePolicy(encodedBirthday);
        assertNotNull(policy);
        assertEquals("BIRTHDAY_REQUEST", policy.category());
        assertEquals(5, policy.limitPerMinute());

        // Untrusted remote IP cannot spoof X-Forwarded-For to bypass limit
        FilterChain chain = mock(FilterChain.class);
        for (int i = 0; i < 5; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/v1/birthday/requests");
            req.setRemoteAddr("198.51.100.10");
            req.addHeader("X-Forwarded-For", "203.0.113." + (i + 1));
            MockHttpServletResponse res = new MockHttpServletResponse();
            filter.doFilter(req, res, chain);
            assertEquals(200, res.getStatus());
        }
        MockHttpServletRequest blockedReq = new MockHttpServletRequest("POST", "/api/v1/birthday/requests");
        blockedReq.setRemoteAddr("198.51.100.10");
        blockedReq.addHeader("X-Forwarded-For", "203.0.113.99");
        MockHttpServletResponse blockedRes = new MockHttpServletResponse();
        filter.doFilter(blockedReq, blockedRes, chain);
        assertEquals(429, blockedRes.getStatus());

        // IPv6 clients sharing the same /64 prefix share the same bucket
        for (int i = 0; i < 5; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/v1/birthday/requests");
            req.setRemoteAddr("2001:db8:abcd:0012::" + (i + 1));
            MockHttpServletResponse res = new MockHttpServletResponse();
            filter.doFilter(req, res, chain);
            assertEquals(200, res.getStatus());
        }
        MockHttpServletRequest ipv6Sixth = new MockHttpServletRequest("POST", "/api/v1/birthday/requests");
        ipv6Sixth.setRemoteAddr("2001:db8:abcd:0012::ffff");
        MockHttpServletResponse ipv6SixthRes = new MockHttpServletResponse();
        filter.doFilter(ipv6Sixth, ipv6SixthRes, chain);
        assertEquals(429, ipv6SixthRes.getStatus());
    }
}
