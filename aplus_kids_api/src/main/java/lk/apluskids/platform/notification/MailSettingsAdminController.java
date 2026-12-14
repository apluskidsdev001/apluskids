package lk.apluskids.platform.notification;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import lk.apluskids.platform.common.error.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin/mail-settings")
public class MailSettingsAdminController {
    private final DynamicMailDeliveryService service;

    public MailSettingsAdminController(DynamicMailDeliveryService service) {
        this.service = service;
    }

    @GetMapping("/permissions")
    public Map<String, Boolean> permissions(JwtAuthenticationToken auth) {
        requireAdminOrSuper(auth);
        List<String> roles = auth.getToken().getClaimAsStringList("roles");
        boolean isSuperAdmin = roles != null && roles.contains("ROLE_SUPER_ADMIN");
        return Map.of("canManageMailSettings", isSuperAdmin);
    }

    @GetMapping
    public DynamicMailDeliveryService.MailSettingsView get(JwtAuthenticationToken auth) {
        requireSuperAdmin(auth);
        return service.getSettings();
    }

    @PutMapping
    public DynamicMailDeliveryService.MailSettingsView save(
        JwtAuthenticationToken auth,
        @RequestBody DynamicMailDeliveryService.SaveMailSettingsRequest request
    ) {
        return service.save(requireSuperAdmin(auth), request);
    }

    @PostMapping("/test")
    public DynamicMailDeliveryService.TestMailResponse test(
        JwtAuthenticationToken auth,
        @RequestBody DynamicMailDeliveryService.TestMailRequest request
    ) {
        return service.sendTestEmail(requireSuperAdmin(auth), request);
    }

    @DeleteMapping
    public DynamicMailDeliveryService.MailSettingsView reset(JwtAuthenticationToken auth) {
        return service.resetToEnvironment(requireSuperAdmin(auth));
    }

    private void requireAdminOrSuper(JwtAuthenticationToken auth) {
        if (auth == null || !auth.isAuthenticated()) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "AUTHENTICATION_REQUIRED", "Sign in to continue.");
        }
        List<String> roles = auth.getToken().getClaimAsStringList("roles");
        if (roles == null || (!roles.contains("ROLE_SUPER_ADMIN") && !roles.contains("ROLE_ADMIN"))) {
            throw new ApiException(HttpStatus.FORBIDDEN, "ADMIN_REQUIRED", "Administrator access is required.");
        }
    }

    private UUID requireSuperAdmin(JwtAuthenticationToken auth) {
        if (auth == null || !auth.isAuthenticated()) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "AUTHENTICATION_REQUIRED", "Sign in to continue.");
        }
        List<String> roles = auth.getToken().getClaimAsStringList("roles");
        if (roles == null || !roles.contains("ROLE_SUPER_ADMIN")) {
            throw new ApiException(
                HttpStatus.FORBIDDEN,
                "MAIL_SUPER_ADMIN_ONLY",
                "Super Admin access is required to view or modify Email / SMTP settings."
            );
        }
        try {
            return UUID.fromString(auth.getToken().getSubject());
        } catch (IllegalArgumentException error) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "AUTHENTICATION_REQUIRED", "Sign in again to continue.");
        }
    }
}
