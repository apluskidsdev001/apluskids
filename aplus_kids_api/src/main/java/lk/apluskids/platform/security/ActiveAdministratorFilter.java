package lk.apluskids.platform.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import lk.apluskids.platform.adminmanagement.AdministratorMembershipEntity;
import lk.apluskids.platform.adminmanagement.AdministratorMembershipRepository;
import lk.apluskids.platform.adminmanagement.AdministratorMembershipStatus;
import lk.apluskids.platform.role.RoleEntity;
import lk.apluskids.platform.user.AccountStatus;
import lk.apluskids.platform.user.UserEntity;
import lk.apluskids.platform.user.UserRepository;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Rechecks authenticated sessions against current database account state.
 * Administrator requests and tokens carrying administrator claims receive administrator-specific 403 responses,
 * while ordinary family sessions receive non-admin 401 session expiration responses.
 */
public class ActiveAdministratorFilter extends OncePerRequestFilter {
    private static final Set<String> ADMIN_ROLES = Set.of("ROLE_ADMIN", "ROLE_SUPER_ADMIN");
    private final UserRepository users;
    private final AdministratorMembershipRepository memberships;

    public ActiveAdministratorFilter(UserRepository users) {
        this(users, null);
    }

    public ActiveAdministratorFilter(UserRepository users, AdministratorMembershipRepository memberships) {
        this.users = users;
        this.memberships = memberships;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !RequestPaths.normalized(request).startsWith("/api/v1/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
        throws ServletException, IOException {
        Authentication authentication = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (!(authentication instanceof JwtAuthenticationToken jwt)) {
            chain.doFilter(request, response);
            return;
        }
        UserEntity user;
        try {
            user = users.findByPublicId(UUID.fromString(jwt.getToken().getSubject())).orElse(null);
        } catch (IllegalArgumentException exception) {
            user = null;
        }
        boolean adminRequest = RequestPaths.normalized(request).startsWith("/api/v1/admin/");
        Set<String> claimed = privileged(jwt.getToken().getClaimAsStringList("roles"));
        Set<String> current = user == null ? Set.of() : user.getRoles().stream().map(RoleEntity::getName)
            .filter(ADMIN_ROLES::contains).collect(java.util.stream.Collectors.toSet());
        AdministratorMembershipEntity membership = (user == null || memberships == null)
            ? null
            : memberships.findByUserPublicId(user.getPublicId()).orElse(null);
        boolean nonActiveMembership = membership != null && membership.getStatus() != AdministratorMembershipStatus.ACTIVE;

        Instant issuedAt = jwt.getToken().getIssuedAt();
        boolean staleCredentials = user != null && issuedAt != null && user.getCredentialsChangedAt() != null
            && issuedAt.plusSeconds(1).isBefore(user.getCredentialsChangedAt());
        boolean invalidAccountState = user == null || user.getStatus() != AccountStatus.ACTIVE || user.isBootstrapPending() || staleCredentials || issuedAt == null;
        boolean invalidAdminState = !claimed.equals(current) || nonActiveMembership;

        if (adminRequest || !claimed.isEmpty() || membership != null) {
            if (invalidAccountState || (adminRequest && claimed.isEmpty()) || invalidAdminState) {
                response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                response.getWriter().write("{\"code\":\"ADMIN_SESSION_UNAVAILABLE\",\"message\":\"Your administrator access has changed. Please log in again.\"}");
                return;
            }
        } else if (invalidAccountState) {
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.getWriter().write("{\"code\":\"SESSION_UNAVAILABLE\",\"message\":\"Your session is no longer valid. Please log in again.\"}");
            return;
        }
        chain.doFilter(request, response);
    }

    private Set<String> privileged(List<String> roles) {
        if (roles == null) return Set.of();
        return roles.stream().filter(ADMIN_ROLES::contains).collect(java.util.stream.Collectors.toSet());
    }
}
