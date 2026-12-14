package lk.apluskids.platform.adminmanagement;

import java.util.List;
import java.util.Map;
import lk.apluskids.platform.common.error.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class AdministratorSessionController {
    @GetMapping("/api/v1/admin/session")
    Map<String, String> session(JwtAuthenticationToken auth) {
        List<String> roles = auth == null ? null : auth.getToken().getClaimAsStringList("roles");
        if (roles == null || roles.stream().noneMatch(r -> "ROLE_ADMIN".equals(r) || "ROLE_SUPER_ADMIN".equals(r))) {
            throw new ApiException(HttpStatus.FORBIDDEN, "ADMIN_SESSION_UNAVAILABLE", "Your administrator access has changed. Please log in again.");
        }
        return Map.of("status", "ACTIVE");
    }
}
