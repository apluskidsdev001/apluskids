package lk.apluskids.platform.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.net.URI;
import java.time.Duration;
import java.util.Map;
import lk.apluskids.platform.auth.dto.*;
import lk.apluskids.platform.common.error.ApiException;
import lk.apluskids.platform.security.SecurityConfiguration;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
    private final AuthService authService;
    private final boolean cookieSecure;
    private final String cookieSameSite;
    private final String configuredOrigin;

    public AuthController(
        AuthService authService,
        boolean cookieSecure,
        String cookieSameSite
    ) {
        this(authService, cookieSecure, cookieSameSite, "");
    }

    @Autowired
    public AuthController(
        AuthService authService,
        @Value("${aplus.auth.cookie-secure}") boolean cookieSecure,
        @Value("${aplus.auth.cookie-same-site}") String cookieSameSite,
        @Value("${aplus.frontend-origin:}") String frontendOrigin
    ) {
        this.authService = authService;
        this.cookieSecure = cookieSecure;
        this.cookieSameSite = cookieSameSite;
        this.configuredOrigin = normalizeOrigin(frontendOrigin);
    }

    @PostMapping("/login")
    LoginResponse login(@Valid @RequestBody LoginRequest request, HttpServletResponse servletResponse) {
        AuthService.LoginResult result = authService.login(request);
        setRefreshCookie(servletResponse, result);
        return result.response();
    }

    @PostMapping("/refresh")
    LoginResponse refresh(
        @CookieValue(name = "aplus_refresh", required = false) String refreshToken,
        HttpServletRequest servletRequest,
        HttpServletResponse servletResponse
    ) {
        verifySameSiteOrigin(servletRequest);
        AuthService.LoginResult result = authService.refresh(refreshToken);
        setRefreshCookie(servletResponse, result);
        return result.response();
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void logout(
        @CookieValue(name = "aplus_refresh", required = false) String refreshToken,
        HttpServletRequest servletRequest,
        HttpServletResponse servletResponse
    ) {
        verifySameSiteOrigin(servletRequest);
        authService.logout(refreshToken);
        ResponseCookie cleared = ResponseCookie.from("aplus_refresh", "")
            .httpOnly(true).secure(cookieSecure).sameSite(cookieSameSite)
            .path("/api/v1/auth").maxAge(Duration.ZERO).build();
        servletResponse.addHeader(HttpHeaders.SET_COOKIE, cleared.toString());
    }

    @PostMapping("/forgot-password")
    Map<String, String> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        authService.forgotPassword(request);
        return Map.of("message", "If that email is registered, a password reset code has been sent.");
    }

    @PostMapping("/password-reset/verify")
    Map<String, String> verifyPasswordResetCode(@Valid @RequestBody VerifyPasswordResetCodeRequest request) {
        authService.verifyPasswordResetCode(request);
        return Map.of("message", "Verification code confirmed.");
    }

    @PostMapping("/password-reset/confirm")
    Map<String, String> completePasswordReset(@Valid @RequestBody CompletePasswordResetRequest request) {
        authService.completePasswordReset(request);
        return Map.of("message", "Password reset successfully.");
    }

    @PostMapping("/reset-password")
    Map<String, String> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        authService.resetPassword(request);
        return Map.of("message", "Password reset successfully.");
    }

    @PostMapping("/register")
    ResponseEntity<RegisterResponse> register(@Valid @RequestBody RegisterRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.register(request));
    }

    @PostMapping("/quick-mobile-register")
    ResponseEntity<LoginResponse> quickMobileRegister(
        @Valid @RequestBody QuickMobileRegisterRequest request,
        HttpServletResponse servletResponse
    ) {
        AuthService.LoginResult result = authService.quickMobileRegister(request);
        setRefreshCookie(servletResponse, result);
        return ResponseEntity.status(HttpStatus.CREATED).body(result.response());
    }

    @PostMapping("/verify-email")
    Map<String, String> verifyEmail(@Valid @RequestBody VerifyEmailRequest request) {
        authService.verifyEmail(request);
        return Map.of("message", "Email verified successfully.");
    }

    @PostMapping("/resend-verification")
    Map<String, String> resendVerification(@Valid @RequestBody ResendVerificationRequest request) {
        authService.resendVerification(request);
        return Map.of("message", "If the account is awaiting verification, a new code has been sent.");
    }

    private void verifySameSiteOrigin(HttpServletRequest request) {
        if (request == null) return;
        String fetchSite = request.getHeader("Sec-Fetch-Site");
        if (fetchSite != null && "cross-site".equalsIgnoreCase(fetchSite.trim())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "CSRF_ORIGIN_REJECTED", "Cross-site session requests are not allowed.");
        }
        String origin = normalizeOrigin(request.getHeader(HttpHeaders.ORIGIN));
        if (origin.isEmpty()) {
            origin = extractOriginFromReferer(request.getHeader(HttpHeaders.REFERER));
        }
        if (origin.isEmpty()) return;
        if (!configuredOrigin.isEmpty() && configuredOrigin.equalsIgnoreCase(origin)) return;
        if (SecurityConfiguration.isSamePrivateHostOrigin(origin, request.getServerName())) return;
        if (matchesRequestOrigin(origin, request)) return;
        throw new ApiException(HttpStatus.FORBIDDEN, "CSRF_ORIGIN_REJECTED", "Cross-site session requests are not allowed.");
    }

    private static boolean matchesRequestOrigin(String origin, HttpServletRequest request) {
        try {
            URI parsed = URI.create(origin);
            String host = parsed.getHost();
            String serverName = request.getServerName();
            if (host == null || serverName == null || !host.equalsIgnoreCase(serverName)) return false;
            String scheme = parsed.getScheme();
            if (!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme)) return false;
            int originPort = parsed.getPort() > 0 ? parsed.getPort() : ("https".equalsIgnoreCase(scheme) ? 443 : 80);
            int serverPort = request.getServerPort() > 0 ? request.getServerPort() : ("https".equalsIgnoreCase(request.getScheme()) ? 443 : 80);
            return originPort == serverPort;
        } catch (IllegalArgumentException exception) {
            return false;
        }
    }

    private static String normalizeOrigin(String value) {
        return value == null ? "" : value.trim().replaceAll("/+$", "");
    }

    private static String extractOriginFromReferer(String referer) {
        if (referer == null || referer.isBlank()) return "";
        try {
            URI parsed = URI.create(referer.trim());
            if (parsed.getScheme() == null || parsed.getHost() == null) return "";
            return parsed.getScheme() + "://" + parsed.getHost() + (parsed.getPort() > 0 ? ":" + parsed.getPort() : "");
        } catch (IllegalArgumentException exception) {
            return "";
        }
    }

    private void setRefreshCookie(HttpServletResponse response, AuthService.LoginResult result) {
        ResponseCookie refreshCookie = ResponseCookie.from("aplus_refresh", result.refreshToken())
            .httpOnly(true).secure(cookieSecure).sameSite(cookieSameSite)
            .path("/api/v1/auth").maxAge(result.refreshLifetime()).build();
        response.addHeader(HttpHeaders.SET_COOKIE, refreshCookie.toString());
    }
}
