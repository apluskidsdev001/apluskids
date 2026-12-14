package lk.apluskids.platform.auth;

import java.time.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.UUID;
import lk.apluskids.platform.adminmanagement.AdministratorMembershipRepository;
import lk.apluskids.platform.security.SecurityAttemptBudget;
import java.util.Set;
import lk.apluskids.platform.auth.dto.*;
import lk.apluskids.platform.auth.verification.*;
import lk.apluskids.platform.auth.refresh.*;
import lk.apluskids.platform.child.*;
import lk.apluskids.platform.common.error.ApiException;
import lk.apluskids.platform.common.error.AuthenticationAttemptException;
import lk.apluskids.platform.common.normalization.InputNormalizer;
import lk.apluskids.platform.consent.*;
import lk.apluskids.platform.role.*;
import lk.apluskids.platform.user.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import lk.apluskids.platform.security.JwtTokenService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {
    private static final Duration REFRESH_REUSE_GRACE = Duration.ofSeconds(2);
    private final SecurityAttemptBudget attemptBudget;
    private final UserRepository users;
    private final RoleRepository roles;
    private final ChildProfileRepository children;
    private final ConsentRecordRepository consents;
    private final EmailVerificationTokenRepository verificationTokens;
    private final PasswordEncoder passwordEncoder;
    private final String dummyPasswordHash;
    private final InputNormalizer normalizer;
    private final SecureTokenService tokens;
    private final ApplicationEventPublisher events;
    private final Duration verificationDuration;
    private final Duration refreshDuration;
    private final Duration rememberMeDuration;
    private final RefreshTokenRepository refreshTokens;
    private final JwtTokenService jwtTokens;
    private final PasswordResetTokenRepository passwordResetTokens;
    private final Duration passwordResetDuration;
    private final AdministratorMembershipRepository administratorMemberships;

    public AuthService(
        UserRepository users,
        RoleRepository roles,
        ChildProfileRepository children,
        ConsentRecordRepository consents,
        EmailVerificationTokenRepository verificationTokens,
        PasswordEncoder passwordEncoder,
        InputNormalizer normalizer,
        SecureTokenService tokens,
        ApplicationEventPublisher events,
        RefreshTokenRepository refreshTokens,
        JwtTokenService jwtTokens,
        PasswordResetTokenRepository passwordResetTokens,
        Duration verificationDuration,
        Duration refreshDuration,
        Duration rememberMeDuration,
        Duration passwordResetDuration,
        SecurityAttemptBudget attemptBudget
    ) {
        this(
            users, roles, children, consents, verificationTokens, passwordEncoder, normalizer,
            tokens, events, refreshTokens, jwtTokens, passwordResetTokens,
            verificationDuration, refreshDuration, rememberMeDuration, passwordResetDuration,
            attemptBudget, null
        );
    }

    @Autowired
    public AuthService(
        UserRepository users,
        RoleRepository roles,
        ChildProfileRepository children,
        ConsentRecordRepository consents,
        EmailVerificationTokenRepository verificationTokens,
        PasswordEncoder passwordEncoder,
        InputNormalizer normalizer,
        SecureTokenService tokens,
        ApplicationEventPublisher events,
        RefreshTokenRepository refreshTokens,
        JwtTokenService jwtTokens,
        PasswordResetTokenRepository passwordResetTokens,
        @Value("${aplus.auth.email-verification-duration}") Duration verificationDuration,
        @Value("${aplus.auth.refresh-token-duration}") Duration refreshDuration,
        @Value("${aplus.auth.remember-me-duration}") Duration rememberMeDuration,
        @Value("${aplus.auth.password-reset-duration}") Duration passwordResetDuration,
        SecurityAttemptBudget attemptBudget,
        AdministratorMembershipRepository administratorMemberships
    ) {
        this.attemptBudget = attemptBudget;
        this.users = users;
        this.roles = roles;
        this.children = children;
        this.consents = consents;
        this.verificationTokens = verificationTokens;
        this.passwordEncoder = passwordEncoder;
        this.dummyPasswordHash = passwordEncoder.encode(java.util.UUID.randomUUID().toString());
        this.normalizer = normalizer;
        this.tokens = tokens;
        this.events = events;
        this.verificationDuration = verificationDuration;
        this.refreshTokens = refreshTokens;
        this.jwtTokens = jwtTokens;
        this.refreshDuration = refreshDuration;
        this.rememberMeDuration = rememberMeDuration;
        this.passwordResetTokens = passwordResetTokens;
        this.passwordResetDuration = passwordResetDuration;
        this.administratorMemberships = administratorMemberships;
    }

    @Transactional(noRollbackFor = ApiException.class)
    public LoginResult login(LoginRequest request) {
        String identifier = request.login().trim();
        UserEntity user = identifier.contains("@")
            ? users.findLockedByEmail(normalizer.email(identifier)).orElse(null)
            : users.findLockedByPhone(normalizer.phone(identifier)).orElse(null);
        Instant now = Instant.now();

        if (user != null && user.getLockedUntil() != null && user.getLockedUntil().isAfter(now)) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "ACCOUNT_TEMPORARILY_LOCKED", "Too many failed attempts. Try again later.");
        }
        if (user != null && user.getLockedUntil() != null) {
            user.setFailedLoginCount(0);
            user.setLockedUntil(null);
        }
        boolean passwordMatches=passwordEncoder.matches(request.password(), user==null?dummyPasswordHash:user.getPasswordHash());
        if (user == null || !passwordMatches) {
            if (user != null) {
                int failedCount = user.getFailedLoginCount() + 1;
                user.setFailedLoginCount(failedCount);
                if (failedCount >= 5) user.setLockedUntil(now.plus(Duration.ofMinutes(15)));
            }
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "Incorrect email, phone number, or password.");
        }

        if (user.getLockedUntil() != null && user.getLockedUntil().isAfter(now)) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "ACCOUNT_TEMPORARILY_LOCKED", "Too many failed attempts. Try again later.");
        }
        if (user.getStatus() == AccountStatus.PENDING_VERIFICATION) {
            throw new ApiException(HttpStatus.FORBIDDEN, "EMAIL_NOT_VERIFIED", "Please verify your email before logging in.");
        }
        if (user.getStatus() != AccountStatus.ACTIVE || user.isBootstrapPending()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "ACCOUNT_UNAVAILABLE", "This account is not available.");
        }

        user.setFailedLoginCount(0);
        user.setLockedUntil(null);
        user.setLastLoginAt(now);

        JwtTokenService.AccessToken accessToken = jwtTokens.create(user);
        String rawRefreshToken = tokens.generate();
        Duration refreshLifetime = request.rememberMe() ? rememberMeDuration : refreshDuration;
        RefreshTokenEntity refreshToken = new RefreshTokenEntity();
        refreshToken.setUser(user);
        refreshToken.setTokenHash(tokens.hash(rawRefreshToken));
        refreshToken.setRememberMe(request.rememberMe());
        refreshToken.setIssuedAt(now);
        refreshToken.setExpiresAt(now.plus(refreshLifetime));
        refreshTokens.save(refreshToken);

        Set<String> roleNames = user.getRoles().stream().map(RoleEntity::getName).collect(java.util.stream.Collectors.toSet());
        LoginResponse response = new LoginResponse(
            accessToken.value(),
            "Bearer",
            accessToken.expiresIn(),
            new LoginResponse.UserSummary(user.getPublicId(), user.getAccountHolderName(), user.getEmail(), roleNames)
        );
        return new LoginResult(response, rawRefreshToken, refreshLifetime);
    }

    @Transactional
    public LoginResult quickMobileRegister(QuickMobileRegisterRequest request) {
        String name = normalizer.name(request.fullName());
        if (name == null || name.length() < 2 || name.length() > 120) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_NAME", "Please enter your full name (2 to 120 characters).");
        }
        String phone = normalizer.phone(request.phone());
        String password = request.password() == null ? "" : request.password();
        boolean hasLetter = password.chars().anyMatch(Character::isLetter);
        boolean hasDigit = password.chars().anyMatch(Character::isDigit);
        if (password.length() < 8 || password.length() > 128 || !hasLetter || !hasDigit) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "WEAK_PASSWORD", "Password must be at least 8 characters and include both a letter and a number.");
        }
        if (users.existsByPhoneE164(phone)) {
            throw new ApiException(HttpStatus.CONFLICT, "PHONE_ALREADY_REGISTERED", "This mobile number is already registered. Sign in with your mobile number and password.");
        }
        RoleEntity userRole = roles.findByName("ROLE_USER")
            .orElseThrow(() -> new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "ROLE_MISSING", "Default user role is not configured."));

        Instant now = Instant.now();
        UserEntity user = new UserEntity();
        user.setAccountHolderName(name);
        user.setEmail(null);
        user.setPhoneE164(phone);
        user.setPasswordHash(passwordEncoder.encode(password));
        user.setStatus(AccountStatus.ACTIVE);
        user.setHometown(request.hometown() == null || request.hometown().isBlank() ? null : normalizer.name(request.hometown()));
        user.setRegistrationChannel("MOBILE_QUICK");
        user.setLastLoginAt(now);
        user.getRoles().add(userRole);
        user = users.saveAndFlush(user);

        JwtTokenService.AccessToken accessToken = jwtTokens.create(user);
        String rawRefreshToken = tokens.generate();
        Duration refreshLifetime = request.rememberMe() ? rememberMeDuration : refreshDuration;
        RefreshTokenEntity refreshToken = new RefreshTokenEntity();
        refreshToken.setUser(user);
        refreshToken.setTokenHash(tokens.hash(rawRefreshToken));
        refreshToken.setRememberMe(request.rememberMe());
        refreshToken.setIssuedAt(now);
        refreshToken.setExpiresAt(now.plus(refreshLifetime));
        refreshTokens.save(refreshToken);

        Set<String> roleNames = user.getRoles().stream().map(RoleEntity::getName).collect(java.util.stream.Collectors.toSet());
        LoginResponse response = new LoginResponse(
            accessToken.value(),
            "Bearer",
            accessToken.expiresIn(),
            new LoginResponse.UserSummary(user.getPublicId(), user.getAccountHolderName(), user.getEmail(), roleNames)
        );
        return new LoginResult(response, rawRefreshToken, refreshLifetime);
    }

    @Transactional(noRollbackFor = AuthenticationAttemptException.class)
    public LoginResult refresh(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "REFRESH_TOKEN_REQUIRED", "Your session has expired. Please log in again.");
        }
        RefreshTokenEntity current = refreshTokens.findForRotation(tokens.hash(rawToken))
            .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_REFRESH_TOKEN", "Your session has expired. Please log in again."));
        Instant now = Instant.now();
        if (current.getRevokedAt() != null) {
            if ("ROTATED".equals(current.getRevocationReason())
                && current.getTokenFamilyId() != null
                && current.getRevokedAt().plus(REFRESH_REUSE_GRACE).isBefore(now)) {
                refreshTokens.findAllByTokenFamilyId(current.getTokenFamilyId()).forEach(familyToken -> {
                    if (familyToken.getRevokedAt() == null) {
                        familyToken.setRevokedAt(now);
                        familyToken.setRevocationReason("TOKEN_REUSE_DETECTED");
                    }
                });
                throw new AuthenticationAttemptException(HttpStatus.UNAUTHORIZED, "INVALID_REFRESH_TOKEN", "Your session has expired. Please log in again.");
            }
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_REFRESH_TOKEN", "Your session has expired. Please log in again.");
        }
        if (!current.getExpiresAt().isAfter(now)) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_REFRESH_TOKEN", "Your session has expired. Please log in again.");
        }
        UserEntity user = current.getUser();
        if (user.getStatus() != AccountStatus.ACTIVE || user.isBootstrapPending()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "ACCOUNT_UNAVAILABLE", "This account is not available.");
        }
        if (user.getCredentialsChangedAt() != null
            && current.getIssuedAt() != null
            && current.getIssuedAt().plusSeconds(1).isBefore(user.getCredentialsChangedAt())) {
            current.setRevokedAt(now);
            current.setRevocationReason("CREDENTIALS_CHANGED");
            throw new AuthenticationAttemptException(HttpStatus.UNAUTHORIZED, "INVALID_REFRESH_TOKEN", "Your session has expired. Please log in again.");
        }

        current.setLastUsedAt(now);
        current.setRevokedAt(now);
        current.setRevocationReason("ROTATED");

        JwtTokenService.AccessToken accessToken = jwtTokens.create(user);
        String nextRawToken = tokens.generate();
        Duration lifetime = current.isRememberMe() ? rememberMeDuration : refreshDuration;
        RefreshTokenEntity next = new RefreshTokenEntity();
        next.setUser(user);
        next.setTokenHash(tokens.hash(nextRawToken));
        next.setTokenFamilyId(current.getTokenFamilyId());
        next.setRememberMe(current.isRememberMe());
        next.setIssuedAt(now);
        next.setExpiresAt(now.plus(lifetime));
        refreshTokens.save(next);

        Set<String> roleNames = user.getRoles().stream().map(RoleEntity::getName).collect(java.util.stream.Collectors.toSet());
        LoginResponse response = new LoginResponse(
            accessToken.value(), "Bearer", accessToken.expiresIn(),
            new LoginResponse.UserSummary(user.getPublicId(), user.getAccountHolderName(), user.getEmail(), roleNames)
        );
        return new LoginResult(response, nextRawToken, lifetime);
    }

    @Transactional
    public void logout(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) return;
        refreshTokens.findByTokenHash(tokens.hash(rawToken)).ifPresent(token -> {
            if (token.getRevokedAt() == null) {
                token.setRevokedAt(Instant.now());
                token.setRevocationReason("LOGOUT");
            }
        });
    }

    @Transactional
    public void forgotPassword(ForgotPasswordRequest request) {
        UserEntity user = users.findByEmailIgnoreCase(normalizer.email(request.email())).orElse(null);
        if (user == null || user.getStatus() != AccountStatus.ACTIVE || user.isBootstrapPending()) return;

        Instant now = Instant.now();
        var latest = passwordResetTokens.findFirstByUserIdAndResetMethodOrderByIssuedAtDesc(user.getId(), PasswordResetMethod.OTP);
        if (latest.isPresent() && latest.get().getIssuedAt().plus(Duration.ofMinutes(1)).isAfter(now)) return;

        passwordResetTokens.findAllByUserIdAndConsumedAtIsNullAndRevokedAtIsNull(user.getId())
            .forEach(token -> token.setRevokedAt(now));

        String code;
        String codeHash;
        do {
            code = tokens.generateNumericCode();
            codeHash = passwordResetCodeHash(user, code);
        } while (passwordResetTokens.existsByTokenHash(codeHash));

        PasswordResetTokenEntity resetToken = new PasswordResetTokenEntity();
        resetToken.setUser(user);
        resetToken.setTokenHash(codeHash);
        resetToken.setResetMethod(PasswordResetMethod.OTP);
        resetToken.setIssuedAt(now);
        resetToken.setExpiresAt(now.plus(passwordResetDuration));
        passwordResetTokens.save(resetToken);
        events.publishEvent(new PasswordResetEmailRequested(
            user.getEmail(), user.getAccountHolderName(), code, passwordResetDuration.toMinutes()
        ));
    }

    @Transactional(noRollbackFor = AuthenticationAttemptException.class)
    public void verifyPasswordResetCode(VerifyPasswordResetCodeRequest request) {
        UserEntity user = passwordResetUser(request.email());
        attemptBudget.attempt(user.getPublicId(), "PASSWORD_RESET");
        Instant now = Instant.now();
        PasswordResetTokenEntity resetToken = passwordResetToken(user, request.code(), now, true);
        resetToken.setVerifiedAt(now);
    }

    @Transactional(noRollbackFor = AuthenticationAttemptException.class)
    public void completePasswordReset(CompletePasswordResetRequest request) {
        if (!request.password().equals(request.confirmPassword())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "PASSWORDS_DO_NOT_MATCH", "Passwords do not match.");
        }
        UserEntity user = passwordResetUser(request.email());
        attemptBudget.attempt(user.getPublicId(), "PASSWORD_RESET");
        Instant now = Instant.now();
        PasswordResetTokenEntity resetToken = passwordResetToken(user, request.code(), now, false);
        if (resetToken.getVerifiedAt() == null
            || !resetToken.getVerifiedAt().plus(Duration.ofMinutes(5)).isAfter(now)) {
            throw invalidPasswordResetCode();
        }
        applyPasswordReset(user, resetToken, request.password(), now);
    }

    @Transactional(noRollbackFor = AuthenticationAttemptException.class)
    public void resetPassword(ResetPasswordRequest request) {
        if (!request.password().equals(request.confirmPassword())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "PASSWORDS_DO_NOT_MATCH", "Passwords do not match.");
        }
        PasswordResetTokenEntity resetToken = passwordResetTokens.findByTokenHash(tokens.hash(request.token()))
            .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "INVALID_RESET_TOKEN", "This password reset link is invalid or expired."));
        UserEntity user = resetToken.getUser();
        attemptBudget.attempt(user.getPublicId(), "PASSWORD_RESET");
        Instant now = Instant.now();
        if (user.getStatus() != AccountStatus.ACTIVE
            || user.isBootstrapPending()
            || resetToken.getResetMethod() != PasswordResetMethod.LINK
            || resetToken.getFailedAttempts() >= 5
            || !isUsablePasswordReset(resetToken, now)
            || !resetToken.getExpiresAt().isAfter(now)) {
            int failedAttempts = Math.min(5, resetToken.getFailedAttempts() + 1);
            resetToken.setFailedAttempts(failedAttempts);
            if (failedAttempts >= 5 && resetToken.getRevokedAt() == null) {
                resetToken.setRevokedAt(now);
            }
            throw new AuthenticationAttemptException(HttpStatus.BAD_REQUEST, "INVALID_RESET_TOKEN", "This password reset link is invalid or expired.");
        }
        applyPasswordReset(user, resetToken, request.password(), now);
    }

    private void applyPasswordReset(UserEntity user, PasswordResetTokenEntity resetToken, String password, Instant now) {
        if (user.getStatus() != AccountStatus.ACTIVE || user.isBootstrapPending()) {
            throw invalidPasswordResetCode();
        }
        user.setPasswordHash(passwordEncoder.encode(password));
        user.setCredentialsChangedAt(now);
        user.setFailedLoginCount(0);
        user.setLockedUntil(null);
        var outstandingResets = passwordResetTokens.findAllByUserIdAndConsumedAtIsNullAndRevokedAtIsNull(user.getId());
        resetToken.setConsumedAt(now);
        outstandingResets.stream()
            .filter(token -> !java.util.Objects.equals(token.getId(), resetToken.getId()))
            .forEach(token -> token.setRevokedAt(now));
        refreshTokens.findAllByUserId(user.getId()).forEach(token -> {
            if (token.getRevokedAt() == null) {
                token.setRevokedAt(now);
                token.setRevocationReason("PASSWORD_RESET");
            }
        });
    }

    private UserEntity passwordResetUser(String rawEmail) {
        String email = normalizer.email(rawEmail);
        UserEntity user = users.findByEmailIgnoreCase(email).orElse(null);
        if (user == null || user.getStatus() != AccountStatus.ACTIVE || user.isBootstrapPending()) {
            attemptBudget.attempt(syntheticBudgetKey("missing-reset:" + (email == null ? "" : email)), "PASSWORD_RESET");
            throw invalidPasswordResetCode();
        }
        return user;
    }

    private PasswordResetTokenEntity passwordResetToken(UserEntity user, String code, Instant now, boolean requireUnexpired) {
        PasswordResetTokenEntity resetToken = passwordResetTokens
            .findFirstByUserIdAndResetMethodOrderByIssuedAtDesc(user.getId(), PasswordResetMethod.OTP)
            .orElseThrow(this::invalidPasswordResetCode);
        if (!isUsablePasswordReset(resetToken, now) || resetToken.getFailedAttempts() >= 5
            || (requireUnexpired && !resetToken.getExpiresAt().isAfter(now))) {
            throw invalidPasswordResetCode();
        }
        String suppliedHash = passwordResetCodeHash(user, code);
        if (!MessageDigest.isEqual(
            resetToken.getTokenHash().getBytes(StandardCharsets.UTF_8),
            suppliedHash.getBytes(StandardCharsets.UTF_8)
        )) {
            int failedAttempts = Math.min(5, resetToken.getFailedAttempts() + 1);
            resetToken.setFailedAttempts(failedAttempts);
            if (failedAttempts >= 5) resetToken.setRevokedAt(now);
            throw new AuthenticationAttemptException(HttpStatus.BAD_REQUEST,"INVALID_PASSWORD_RESET_CODE","The password reset code is incorrect or expired.");
        }
        return resetToken;
    }

    private boolean isUsablePasswordReset(PasswordResetTokenEntity resetToken, Instant now) {
        return resetToken.getConsumedAt() == null && resetToken.getRevokedAt() == null
            && resetToken.getIssuedAt() != null && !resetToken.getIssuedAt().isAfter(now);
    }

    private String passwordResetCodeHash(UserEntity user, String code) {
        return tokens.hash(user.getPublicId() + ":PASSWORD_RESET:" + code);
    }

    private ApiException invalidPasswordResetCode() {
        return new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PASSWORD_RESET_CODE", "The password reset code is incorrect or expired.");
    }

    public record LoginResult(LoginResponse response, String refreshToken, Duration refreshLifetime) {}

    @Transactional
    public RegisterResponse register(RegisterRequest request) {
        if (!request.password().equals(request.confirmPassword())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "PASSWORDS_DO_NOT_MATCH", "Passwords do not match.");
        }

        String email = normalizer.email(request.email());
        String phone = normalizer.phone(request.phone());
        if (users.existsByEmailIgnoreCase(email)) {
            throw new ApiException(HttpStatus.CONFLICT, "EMAIL_ALREADY_REGISTERED", "This email address is already registered.");
        }
        if (users.existsByPhoneE164(phone)) {
            throw new ApiException(HttpStatus.CONFLICT, "PHONE_ALREADY_REGISTERED", "This phone number is already registered.");
        }

        RoleEntity userRole = roles.findByName("ROLE_USER").orElseThrow(() ->
            new IllegalStateException("ROLE_USER has not been seeded")
        );

        UserEntity user = new UserEntity();
        user.setAccountHolderName(normalizer.name(request.accountHolderName()));
        user.setEmail(email);
        user.setPhoneE164(phone);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setStatus(AccountStatus.PENDING_VERIFICATION);
        user.getRoles().add(userRole);
        users.save(user);

        var createdChildren = request.children().stream().map(childRequest -> {
            ChildProfileEntity child = new ChildProfileEntity();
            child.setUser(user);
            child.setFullName(normalizer.name(childRequest.fullName()));
            child.setDateOfBirth(childRequest.dateOfBirth());
            child.setGender(childRequest.gender());
            child.setCountryCode(childRequest.countryCode().toUpperCase(Locale.ROOT));
            child.setProvince(normalizer.name(childRequest.province()));
            child.setHometown(normalizer.name(childRequest.hometown()));
            child.setAddress(blankToNull(childRequest.address()));
            children.save(child);
            return child;
        }).toList();

        saveConsent(user, ConsentType.PARENT_GUARDIAN_ATTESTATION, "registration-v1");
        saveConsent(user, ConsentType.TERMS_OF_USE, request.consent().termsVersion());
        saveConsent(user, ConsentType.PRIVACY_POLICY, request.consent().privacyVersion());

        issueVerificationCode(user);

        return new RegisterResponse(
            new RegisterResponse.UserSummary(
                user.getPublicId(), user.getAccountHolderName(), user.getEmail(), user.getPhoneE164(),
                user.getStatus(), Set.of("ROLE_USER")
            ),
            createdChildren.stream()
                .map(child -> new RegisterResponse.ChildSummary(child.getPublicId(), child.getFullName()))
                .toList(),
            true
        );
    }

    @Transactional
    public void verifyEmail(VerifyEmailRequest request) {
        String email = normalizer.email(request.email());
        UserEntity requestedUser = users.findByEmailIgnoreCase(email).orElse(null);
        if (requestedUser == null) {
            attemptBudget.attempt(syntheticBudgetKey("missing-verify:" + (email == null ? "" : email)), "VERIFY_EMAIL");
            throw invalidVerificationCode();
        }
        attemptBudget.attempt(requestedUser.getPublicId(), "VERIFY_EMAIL");
        if (requestedUser.isBootstrapPending() || isAdminAccount(requestedUser) || requestedUser.getStatus() != AccountStatus.PENDING_VERIFICATION) {
            throw invalidVerificationCode();
        }
        EmailVerificationTokenEntity token = verificationTokens
            .findByTokenHash(verificationCodeHash(requestedUser, request.code()))
            .orElseThrow(this::invalidVerificationCode);
        Instant now = Instant.now();
        if (token.getConsumedAt() != null || token.getRevokedAt() != null || !token.getExpiresAt().isAfter(now)) {
            throw invalidVerificationCode();
        }
        UserEntity user = token.getUser();
        if (user.isBootstrapPending() || isAdminAccount(user) || user.getStatus() != AccountStatus.PENDING_VERIFICATION) {
            throw invalidVerificationCode();
        }
        token.setConsumedAt(now);
        user.setEmailVerifiedAt(now);
        user.setStatus(AccountStatus.ACTIVE);
    }

    @Transactional
    public void resendVerification(ResendVerificationRequest request) {
        UserEntity user = users.findByEmailIgnoreCase(normalizer.email(request.email())).orElse(null);
        if (user == null || user.getStatus() != AccountStatus.PENDING_VERIFICATION || user.isBootstrapPending() || isAdminAccount(user)) return;

        Instant now = Instant.now();
        boolean tooSoon = verificationTokens.findFirstByUserIdOrderByIssuedAtDesc(user.getId())
            .map(latest -> latest.getIssuedAt().plus(Duration.ofMinutes(1)).isAfter(now))
            .orElse(false);
        if (tooSoon) return;
        verificationTokens.findAllByUserIdAndConsumedAtIsNullAndRevokedAtIsNull(user.getId())
            .forEach(token -> token.setRevokedAt(now));
        issueVerificationCode(user);
    }

    private boolean isAdminAccount(UserEntity user) {
        if (administratorMemberships != null && user.getId() != null && administratorMemberships.existsByUserId(user.getId())) {
            return true;
        }
        return user.getRoles().stream().anyMatch(role -> "ROLE_ADMIN".equals(role.getName()) || "ROLE_SUPER_ADMIN".equals(role.getName()));
    }

    private UUID syntheticBudgetKey(String key) {
        return UUID.nameUUIDFromBytes(key.getBytes(StandardCharsets.UTF_8));
    }

    private void issueVerificationCode(UserEntity user) {
        String code;
        String codeHash;
        do {
            code = tokens.generateNumericCode();
            codeHash = verificationCodeHash(user, code);
        } while (verificationTokens.existsByTokenHash(codeHash));

        Instant now = Instant.now();
        EmailVerificationTokenEntity verification = new EmailVerificationTokenEntity();
        verification.setUser(user);
        verification.setTokenHash(codeHash);
        verification.setIssuedAt(now);
        verification.setExpiresAt(now.plus(verificationDuration));
        verificationTokens.save(verification);
        events.publishEvent(new VerificationEmailRequested(user.getEmail(), user.getAccountHolderName(), code));
    }

    private String verificationCodeHash(UserEntity user, String code) {
        return tokens.hash(user.getPublicId() + ":" + code);
    }

    private ApiException invalidVerificationCode() {
        return new ApiException(HttpStatus.BAD_REQUEST, "INVALID_VERIFICATION_CODE", "The verification code is incorrect or expired.");
    }

    private void saveConsent(UserEntity user, ConsentType type, String version) {
        ConsentRecordEntity record = new ConsentRecordEntity();
        record.setUser(user);
        record.setConsentType(type);
        record.setPolicyVersion(version);
        record.setAccepted(true);
        consents.save(record);
    }

    private String blankToNull(String value) {
        if (value == null || value.isBlank()) return null;
        return normalizer.name(value);
    }
}
