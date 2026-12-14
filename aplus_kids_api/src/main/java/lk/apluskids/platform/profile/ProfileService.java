package lk.apluskids.platform.profile;

import java.util.Locale;
import lk.apluskids.platform.security.SecurityAttemptBudget;
import java.util.UUID;
import java.time.Instant;
import java.time.Duration;
import lk.apluskids.platform.auth.refresh.RefreshTokenRepository;
import lk.apluskids.platform.auth.verification.SecureTokenService;
import lk.apluskids.platform.child.*;
import lk.apluskids.platform.common.error.ApiException;
import lk.apluskids.platform.common.normalization.InputNormalizer;
import lk.apluskids.platform.user.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.context.ApplicationEventPublisher;
import lk.apluskids.platform.notification.AccountNotificationService;

@Service
public class ProfileService {
    private final SecurityAttemptBudget attemptBudget;
    private final UserRepository users;
    private final ChildProfileRepository children;
    private final InputNormalizer normalizer;
    private final PasswordEncoder passwordEncoder;
    private final RefreshTokenRepository refreshTokens;
    private final ProfileActionCodeRepository actionCodes;
    private final SecureTokenService secureTokens;
    private final ApplicationEventPublisher events;
    private final AccountNotificationService notifications;
    private final Duration actionCodeDuration;
    @Autowired
    private lk.apluskids.platform.directory.DirectoryAccountActions directoryAccountActions;

    public ProfileService(
        UserRepository users,
        ChildProfileRepository children,
        InputNormalizer normalizer,
        PasswordEncoder passwordEncoder,
        RefreshTokenRepository refreshTokens,
        ProfileActionCodeRepository actionCodes,
        SecureTokenService secureTokens,
        ApplicationEventPublisher events,
        AccountNotificationService notifications,
        SecurityAttemptBudget attemptBudget
    ) {
        this(
            users,
            children,
            normalizer,
            passwordEncoder,
            refreshTokens,
            actionCodes,
            secureTokens,
            events,
            notifications,
            attemptBudget,
            Duration.ofMinutes(10)
        );
    }

    @Autowired
    public ProfileService(
        UserRepository users,
        ChildProfileRepository children,
        InputNormalizer normalizer,
        PasswordEncoder passwordEncoder,
        RefreshTokenRepository refreshTokens,
        ProfileActionCodeRepository actionCodes,
        SecureTokenService secureTokens,
        ApplicationEventPublisher events,
        AccountNotificationService notifications,
        SecurityAttemptBudget attemptBudget,
        @Value("${aplus.profile.action-code-duration:PT10M}") Duration actionCodeDuration
    ) {
        this.attemptBudget = attemptBudget;
        this.users = users;
        this.children = children;
        this.normalizer = normalizer;
        this.passwordEncoder = passwordEncoder;
        this.refreshTokens = refreshTokens;
        this.actionCodes = actionCodes;
        this.secureTokens = secureTokens;
        this.events = events;
        this.notifications = notifications;
        this.actionCodeDuration = actionCodeDuration == null || actionCodeDuration.isNegative() || actionCodeDuration.isZero()
            ? Duration.ofMinutes(10)
            : actionCodeDuration;
    }

    @Transactional(readOnly = true)
    public ProfileResponse get(UUID userId) {
        return response(requireUser(userId));
    }

    @Transactional
    public ProfileResponse update(UUID userId, UpdateProfileRequest request) {
        UserEntity user = requireUser(userId);
        String phone = normalizer.phone(request.phone());
        if (users.existsByPhoneE164AndIdNot(phone, user.getId())) {
            throw new ApiException(HttpStatus.CONFLICT, "PHONE_ALREADY_REGISTERED", "This phone number is already registered.");
        }
        user.setAccountHolderName(normalizer.name(request.accountHolderName()));
        if(!phone.equals(user.getPhoneE164()))user.setPhoneVerifiedAt(null);
        user.setPhoneE164(phone);
        notifications.create(user, "PROFILE_UPDATED", "Account details updated", "Your parent account information was changed successfully.");
        return response(user);
    }

    @Transactional
    public ProfileResponse.ChildSummary addChild(UUID userId, ChildProfileRequest request) {
        UserEntity user = requireLockedUser(userId);
        if (children.findAllByUserPublicIdAndDeletedAtIsNull(userId).size() >= 10) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "MAX_CHILDREN_REACHED", "You can keep up to 10 active child profiles on one parent account.");
        }
        ChildProfileEntity child = new ChildProfileEntity();
        child.setUser(user);
        apply(child, request);
        children.save(child);
        notifications.create(user, "CHILD_ADDED", "Child profile added", child.getFullName() + " was added to your family account.");
        return childSummary(child);
    }

    @Transactional
    public ProfileResponse.ChildSummary updateChild(UUID userId, UUID childId, ChildProfileRequest request) {
        UserEntity user = requireUser(userId);
        ChildProfileEntity child = children.findByPublicIdAndUserPublicIdAndDeletedAtIsNull(childId, userId)
            .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "CHILD_NOT_FOUND", "Child profile was not found."));
        apply(child, request);
        notifications.create(user, "CHILD_UPDATED", "Child profile updated", child.getFullName() + "'s information was updated.");
        return childSummary(child);
    }

    private static final java.util.regex.Pattern EMAIL_PATTERN = java.util.regex.Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$");

    @Transactional
    public void requestActionCode(UUID userId, RequestProfileActionCode request) {
        if (request.purpose() == ProfileActionPurpose.VERIFY_EMAIL) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PURPOSE", "Use the email verification endpoint to verify an email address.");
        }
        UserEntity user = requireLockedUser(userId);
        if (user.getEmail() == null || user.getEmail().isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "EMAIL_REQUIRED", "Add and verify your email address before requesting email security codes.");
        }
        issueActionCode(user, request.purpose(), user.getEmail());
    }

    @Transactional
    public ProfileResponse requestEmailVerification(UUID userId, String rawEmail) {
        UserEntity user = requireLockedUser(userId);
        if (isAdministrator(user)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "ADMIN_EMAIL_INVITATION_REQUIRED", "Administrator email addresses can only be changed through an administrator invitation.");
        }
        String email = normalizer.email(rawEmail);
        if (email == null || email.length() > 254 || !EMAIL_PATTERN.matcher(email).matches()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_EMAIL", "Enter a valid email address.");
        }
        if (users.existsByEmailIgnoreCaseAndIdNot(email, user.getId())) {
            throw new ApiException(HttpStatus.CONFLICT, "EMAIL_ALREADY_REGISTERED", "This email address is already linked to another account.");
        }
        if (email.equalsIgnoreCase(user.getEmail()) && user.getEmailVerifiedAt() != null) {
            throw new ApiException(HttpStatus.CONFLICT, "EMAIL_ALREADY_VERIFIED", "This email address is already verified on your account.");
        }
        user.setPendingEmail(email);
        issueActionCode(user, ProfileActionPurpose.VERIFY_EMAIL, email);
        return response(user);
    }

    @Transactional
    public ProfileResponse verifyAddedEmail(UUID userId, String rawCode) {
        UserEntity user = requireLockedUser(userId);
        if (isAdministrator(user)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "ADMIN_EMAIL_INVITATION_REQUIRED", "Administrator email addresses can only be changed through an administrator invitation.");
        }
        String pending = user.getPendingEmail();
        if (pending == null || pending.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "NO_PENDING_EMAIL", "Request an email verification code first.");
        }
        String code = rawCode == null ? "" : rawCode.trim();
        consumeActionCode(user, ProfileActionPurpose.VERIFY_EMAIL, pending, code);
        if (users.existsByEmailIgnoreCaseAndIdNot(pending, user.getId())) {
            throw new ApiException(HttpStatus.CONFLICT, "EMAIL_ALREADY_REGISTERED", "This email address is already linked to another account.");
        }
        String previousEmail = user.getEmail();
        boolean replacingExistingEmail = previousEmail != null && !previousEmail.isBlank() && !previousEmail.equalsIgnoreCase(pending);
        Instant now = Instant.now();
        user.setEmail(pending);
        user.setEmailVerifiedAt(now);
        user.setPendingEmail(null);
        if (replacingExistingEmail) {
            user.setCredentialsChangedAt(now);
            revokeSessions(user, "EMAIL_CHANGED");
        }
        notifications.create(user, "EMAIL_VERIFIED", "Email verified", "Your email address " + pending + " has been verified and linked to your account.");
        return response(user);
    }

    private boolean isAdministrator(UserEntity user) {
        return user.getRoles().stream().anyMatch(role ->
            "ROLE_ADMIN".equals(role.getName()) || "ROLE_SUPER_ADMIN".equals(role.getName())
        );
    }

    private void issueActionCode(UserEntity user, ProfileActionPurpose purpose, String targetEmail) {
        Instant now = Instant.now();
        actionCodes.findFirstByUserIdAndPurposeOrderByIssuedAtDesc(user.getId(), purpose).ifPresent(latest -> {
            if (latest.getIssuedAt().plus(Duration.ofMinutes(1)).isAfter(now)) {
                throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "SECURITY_CODE_RESEND_TOO_SOON", "Please wait one minute before requesting another code.");
            }
        });
        actionCodes.findAllByUserIdAndPurposeAndConsumedAtIsNullAndRevokedAtIsNull(user.getId(), purpose)
            .forEach(token -> token.setRevokedAt(now));

        String code;
        String codeHash;
        do {
            code = secureTokens.generateNumericCode();
            codeHash = actionCodeHash(user, purpose, targetEmail, code);
        } while (actionCodes.existsByCodeHash(codeHash));

        ProfileActionCodeEntity token = new ProfileActionCodeEntity();
        token.setUser(user);
        token.setPurpose(purpose);
        token.setCodeHash(codeHash);
        token.setIssuedAt(now);
        token.setExpiresAt(now.plus(actionCodeDuration));
        actionCodes.save(token);
        events.publishEvent(new ProfileActionEmailRequested(targetEmail, user.getAccountHolderName(), code, purpose));
    }

    @Transactional
    public void deleteChild(UUID userId, UUID childId, VerifyProfileActionRequest request) {
        UserEntity user = requireLockedUser(userId);
        var currentChildren = children.findAllByUserPublicIdAndDeletedAtIsNull(userId);
        if (currentChildren.size() <= 1) {
            throw new ApiException(HttpStatus.CONFLICT, "LAST_CHILD_PROFILE", "Add another child before removing the only child profile, or delete the parent account.");
        }
        ChildProfileEntity child = children.findByPublicIdAndUserPublicIdAndDeletedAtIsNull(childId, userId)
            .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "CHILD_NOT_FOUND", "Child profile was not found."));
        consumeActionCode(user, ProfileActionPurpose.DELETE_CHILD, request.code());
        String childName = child.getFullName();
        child.markDeleted(Instant.now());
        notifications.create(user, "CHILD_REMOVED", "Child profile removed", childName + "'s profile was removed from your family account.");
    }

    @Transactional
    public void verifyPasswordChangeCode(UUID userId, VerifyProfileActionRequest request) {
        UserEntity user = requireUser(userId);
        ProfileActionCodeEntity token = findActionCode(user, ProfileActionPurpose.CHANGE_PASSWORD, request.code());
        Instant now = Instant.now();
        if (!isUsable(token, now) || !token.getExpiresAt().isAfter(now)) {
            throw invalidActionCode();
        }
        if (token.getVerifiedAt() == null) {
            token.setVerifiedAt(now);
        }
    }

    @Transactional
    public void changePassword(UUID userId, ChangePasswordRequest request) {
        UserEntity user = requireUser(userId);
        attemptBudget.attempt(user.getPublicId(), "PROFILE_PASSWORD");
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_PASSWORD", "The current password is incorrect.");
        }
        if (!request.newPassword().equals(request.confirmPassword())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "PASSWORDS_DO_NOT_MATCH", "New passwords do not match.");
        }
        if (passwordEncoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "PASSWORD_UNCHANGED", "Choose a password you have not already used.");
        }
        consumeVerifiedPasswordCode(user, request.code());
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        user.setCredentialsChangedAt(Instant.now());
        revokeSessions(user, "PASSWORD_CHANGED");
        notifications.create(user, "PASSWORD_CHANGED", "Password changed", "Your account password was changed successfully.");
    }

    @Transactional
    public void deleteAccount(UUID userId, DeleteAccountRequest request) {
        UserEntity user = requireUser(userId);
        attemptBudget.attempt(user.getPublicId(), "PROFILE_PASSWORD");
        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_PASSWORD", "The password is incorrect.");
        }

        if (directoryAccountActions == null) throw new ApiException(HttpStatus.CONFLICT, "ACCOUNT_APPROVAL_REQUIRED", "Account deletion requires administrator approval.");
        directoryAccountActions.requestOwnDeletion(userId);
        user.setCredentialsChangedAt(Instant.now());
        revokeSessions(user, "ACCOUNT_DELETION_REQUESTED");
    }

    private void consumeActionCode(UserEntity user, ProfileActionPurpose purpose, String code) {
        consumeActionCode(user, purpose, null, code);
    }

    private void consumeActionCode(UserEntity user, ProfileActionPurpose purpose, String targetEmail, String code) {
        ProfileActionCodeEntity token = findActionCode(user, purpose, targetEmail, code);
        Instant now = Instant.now();
        if (!isUsable(token, now) || !token.getExpiresAt().isAfter(now)) {
            throw invalidActionCode();
        }
        token.setConsumedAt(now);
    }

    private void consumeVerifiedPasswordCode(UserEntity user, String code) {
        ProfileActionCodeEntity token = findActionCode(user, ProfileActionPurpose.CHANGE_PASSWORD, null, code);
        Instant now = Instant.now();
        if (!isUsable(token, now) || token.getVerifiedAt() == null
            || !token.getVerifiedAt().plus(Duration.ofMinutes(5)).isAfter(now)) {
            throw invalidActionCode();
        }
        token.setConsumedAt(now);
    }

    private ProfileActionCodeEntity findActionCode(UserEntity user, ProfileActionPurpose purpose, String code) {
        return findActionCode(user, purpose, null, code);
    }

    private ProfileActionCodeEntity findActionCode(UserEntity user, ProfileActionPurpose purpose, String targetEmail, String code) {
        attemptBudget.attempt(user.getPublicId(), "PROFILE_"+purpose);
        return actionCodes.findByCodeHash(actionCodeHash(user, purpose, targetEmail, code))
            .orElseThrow(this::invalidActionCode);
    }

    private boolean isUsable(ProfileActionCodeEntity token, Instant now) {
        return token.getConsumedAt() == null && token.getRevokedAt() == null && token.getIssuedAt() != null
            && !token.getIssuedAt().isAfter(now);
    }

    private String actionCodeHash(UserEntity user, ProfileActionPurpose purpose, String targetEmail, String code) {
        if (purpose == ProfileActionPurpose.VERIFY_EMAIL) {
            String normalizedTarget = targetEmail == null ? "" : targetEmail.trim().toLowerCase(Locale.ROOT);
            return secureTokens.hash(user.getPublicId() + ":" + purpose + ":" + normalizedTarget + ":" + code);
        }
        return secureTokens.hash(user.getPublicId() + ":" + purpose + ":" + code);
    }

    private ApiException invalidActionCode() {
        return new ApiException(HttpStatus.BAD_REQUEST, "INVALID_SECURITY_CODE", "The verification code is incorrect or expired.");
    }

    private void revokeSessions(UserEntity user, String reason) {
        Instant now = Instant.now();
        refreshTokens.findAllByUserId(user.getId()).forEach(token -> {
            if (token.getRevokedAt() == null) {
                token.setRevokedAt(now);
                token.setRevocationReason(reason);
            }
        });
    }

    private UserEntity requireUser(UUID userId) {
        UserEntity user = users.findByPublicId(userId)
            .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "Account was not found."));
        if (user.getStatus() == AccountStatus.DELETED || user.getDeletedAt() != null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "Account was not found.");
        }
        return user;
    }

    private UserEntity requireLockedUser(UUID userId) {
        UserEntity user = users.findLockedByPublicId(userId)
            .or(() -> users.findByPublicId(userId))
            .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "Account was not found."));
        if (user.getStatus() == AccountStatus.DELETED || user.getDeletedAt() != null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "Account was not found.");
        }
        return user;
    }

    private void apply(ChildProfileEntity child, ChildProfileRequest request) {
        child.setFullName(normalizer.name(request.fullName()));
        child.setDateOfBirth(request.dateOfBirth());
        child.setGender(request.gender());
        child.setCountryCode(request.countryCode().toUpperCase(Locale.ROOT));
        child.setProvince(normalizer.name(request.province()));
        child.setHometown(normalizer.name(request.hometown()));
        child.setAddress(request.address() == null || request.address().isBlank() ? null : normalizer.name(request.address()));
    }

    private ProfileResponse response(UserEntity user) {
        return new ProfileResponse(
            user.getPublicId(), user.getAccountHolderName(), user.getEmail(), user.getPhoneE164(),
            user.getEmailVerifiedAt() != null,
            children.findAllByUserPublicIdAndDeletedAtIsNull(user.getPublicId()).stream().map(this::childSummary).toList(),
            user.getPendingEmail(), user.getHometown(), user.getRegistrationChannel()
        );
    }

    private ProfileResponse.ChildSummary childSummary(ChildProfileEntity child) {
        return new ProfileResponse.ChildSummary(
            child.getPublicId(), child.getFullName(), child.getDateOfBirth(), child.getGender(),
            child.getCountryCode(), child.getProvince(), child.getHometown(), child.getAddress()
        );
    }
}
