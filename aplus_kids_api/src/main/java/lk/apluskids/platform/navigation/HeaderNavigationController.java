package lk.apluskids.platform.navigation;

import java.util.List;
import lk.apluskids.platform.common.error.ApiException;
import org.springframework.http.*;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.bind.annotation.*;

@RestController
public class HeaderNavigationController {
    private final HeaderNavigationService service;
    public HeaderNavigationController(HeaderNavigationService service) { this.service = service; }
    @GetMapping("/api/v1/header-navigation")
    public ResponseEntity<List<HeaderNavigationService.PublicView>> published() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.published());
    }
    @GetMapping("/api/v1/admin/header-navigation")
    public List<HeaderNavigationService.View> all(JwtAuthenticationToken auth) { admin(auth); return service.all(); }
    @PutMapping("/api/v1/admin/header-navigation")
    public List<HeaderNavigationService.View> save(JwtAuthenticationToken auth, @RequestBody HeaderNavigationService.SaveRequest request) {
        admin(auth);
        if (request == null) throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Header navigation payload is required.");
        return service.save(request);
    }
    public record Visibility(Boolean enabled) {}
    public record Order(List<String> order) {}
    @PatchMapping("/api/v1/admin/header-navigation/{id}/visibility")
    public List<HeaderNavigationService.View> visibility(JwtAuthenticationToken auth, @PathVariable String id, @RequestBody Visibility request) {
        admin(auth);
        if (request == null || request.enabled() == null) throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Visibility value is required.");
        return service.visibility(id, request.enabled());
    }
    @PutMapping("/api/v1/admin/header-navigation/order")
    public List<HeaderNavigationService.View> order(JwtAuthenticationToken auth, @RequestBody Order request) {
        admin(auth);
        if (request == null || request.order() == null) throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Navigation order list is required.");
        return service.order(request.order());
    }
    static void admin(JwtAuthenticationToken auth) {
        List<String> roles = auth == null ? null : auth.getToken().getClaimAsStringList("roles");
        if (roles == null || roles.stream().noneMatch(r -> r.equals("ROLE_ADMIN") || r.equals("ROLE_SUPER_ADMIN")))
            throw new ApiException(HttpStatus.FORBIDDEN, "ADMIN_REQUIRED", "Administrator access is required.");
    }
}
