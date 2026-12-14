package lk.apluskids.platform.adminmanagement;

import java.time.Instant;
import java.util.*;
import java.util.regex.Pattern;
import lk.apluskids.platform.auth.refresh.RefreshTokenRepository;
import lk.apluskids.platform.child.ChildProfileRepository;
import lk.apluskids.platform.common.error.ApiException;
import lk.apluskids.platform.common.normalization.InputNormalizer;
import lk.apluskids.platform.kidschamp.KidsChampAdminService;
import lk.apluskids.platform.user.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** Central account controls. The controller deliberately keeps secrets out of this domain. */
@RestController
@RequestMapping("/api/v1/admin/account-management")
public class AccountManagementAdminController {
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private final UserRepository users;
    private final ChildProfileRepository children;
    private final KidsChampAdminService audit;
    private final AdministratorMembershipRepository administratorMemberships;
    private final AccountPermanentDeletionService permanentDeletion;
    private final InputNormalizer normalizer;
    private final RefreshTokenRepository refreshTokens;

    AccountManagementAdminController(UserRepository users, ChildProfileRepository children, KidsChampAdminService audit,
                                     AdministratorMembershipRepository administratorMemberships, AccountPermanentDeletionService permanentDeletion) {
        this(users, children, audit, administratorMemberships, permanentDeletion, new InputNormalizer(), null);
    }

    @Autowired
    AccountManagementAdminController(UserRepository users, ChildProfileRepository children, KidsChampAdminService audit,
                                     AdministratorMembershipRepository administratorMemberships, AccountPermanentDeletionService permanentDeletion,
                                     InputNormalizer normalizer, RefreshTokenRepository refreshTokens) {
        this.users = users;
        this.children = children;
        this.audit = audit;
        this.administratorMemberships = administratorMemberships;
        this.permanentDeletion = permanentDeletion;
        this.normalizer = normalizer == null ? new InputNormalizer() : normalizer;
        this.refreshTokens = refreshTokens;
    }

    @GetMapping("/overview") OverviewResponse overview(JwtAuthenticationToken auth) {
        admin(auth);
        Set<Long> adminUserIds = administratorUserIds();
        List<UserEntity> familyUsers = users.findAll().stream().filter(user -> !isAdministratorRecord(user, adminUserIds)).toList();
        long guestAccounts = audit.guests().size();
        return new OverviewResponse(
            familyUsers.size() + guestAccounts,
            administratorMemberships.count(),
            familyUsers.stream().filter(u -> u.getStatus() == AccountStatus.ACTIVE).count() + guestAccounts,
            children.countByDeletedAtIsNull()
        );
    }

    @GetMapping("/accounts") List<AccountResponse> accounts(JwtAuthenticationToken auth, @RequestParam(required = false) String search, @RequestParam(required = false) AccountStatus status) {
        admin(auth); String query = search == null ? "" : search.trim().toLowerCase(Locale.ROOT);
        Set<Long> adminUserIds = administratorUserIds();
        Map<Long, Long> childCount = new HashMap<>();
        children.countActiveByUserId().forEach(row -> childCount.put(row.getUserId(), row.getChildCount()));
        List<AccountResponse> registered = users.findAll().stream().filter(user -> !isAdministratorRecord(user, adminUserIds)).filter(user -> status == null || user.getStatus() == status)
            .filter(user -> query.isBlank() || user.getAccountHolderName().toLowerCase(Locale.ROOT).contains(query) || (user.getEmail() != null && user.getEmail().toLowerCase(Locale.ROOT).contains(query)) || user.getPhoneE164().contains(query))
            .map(user -> account(user, childCount.getOrDefault(user.getId(), 0L))).toList();
        if (status != null && status != AccountStatus.ACTIVE) return registered;
        List<AccountResponse> guests = audit.guests().stream().filter(guest -> query.isBlank() || guest.parentName().toLowerCase(Locale.ROOT).contains(query) || (guest.email() != null && guest.email().toLowerCase(Locale.ROOT).contains(query)) || guest.mobile().contains(query))
            .map(guest -> new AccountResponse(guest.id(), "GUEST", guest.parentName(), guest.email(), guest.mobile(), "GUEST", guest.submissionCount(), guest.firstSubmittedAt(), guest.lastSubmittedAt())).toList();
        return java.util.stream.Stream.concat(registered.stream(), guests.stream()).sorted(Comparator.comparing(AccountResponse::createdAt, Comparator.nullsLast(Comparator.reverseOrder()))).toList();
    }

    @PatchMapping("/accounts/{id}") @Transactional AccountResponse updateAccount(JwtAuthenticationToken auth, @PathVariable UUID id, @RequestBody UpdateAccountRequest request) {
        admin(auth);
        if (request == null) throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Account details are required.");
        UserEntity target = user(id);
        if (isAdministratorRecord(target)) throw forbidden("Use the administrator controls for administrator accounts.");
        String before = target.getAccountHolderName() + " | " + target.getEmail() + " | " + target.getPhoneE164() + " | " + target.getStatus();
        boolean revokeActiveSessions = false;

        if (request.accountHolderName() != null && !request.accountHolderName().isBlank()) {
            String name = normalizer.name(request.accountHolderName());
            if (name == null || name.length() < 2 || name.length() > 120) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_NAME", "Enter a valid account holder name between 2 and 120 characters.");
            }
            target.setAccountHolderName(name);
        }
        if (request.email() != null && !request.email().isBlank()) {
            String normalizedEmail = normalizer.email(request.email());
            if (normalizedEmail == null || normalizedEmail.length() > 254 || !EMAIL_PATTERN.matcher(normalizedEmail).matches()) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_EMAIL", "Enter a valid email address.");
            }
            if (!normalizedEmail.equalsIgnoreCase(target.getEmail())) {
                if (users.existsByEmailIgnoreCaseAndIdNot(normalizedEmail, target.getId())) {
                    throw new ApiException(HttpStatus.CONFLICT, "EMAIL_EXISTS", "This email address is already in use.");
                }
                target.setEmail(normalizedEmail);
                revokeActiveSessions = true;
            }
        }
        if (request.phoneE164() != null && !request.phoneE164().isBlank()) {
            String normalizedPhone = normalizer.phone(request.phoneE164());
            if (!normalizedPhone.equals(target.getPhoneE164())) {
                if (users.existsByPhoneE164AndIdNot(normalizedPhone, target.getId())) {
                    throw new ApiException(HttpStatus.CONFLICT, "PHONE_EXISTS", "This phone number is already in use.");
                }
                target.setPhoneE164(normalizedPhone);
                target.setPhoneVerifiedAt(null);
                revokeActiveSessions = true;
            }
        }
        if (request.status() != null && request.status() != target.getStatus()) {
            if (request.status() == AccountStatus.DELETED || request.status() == AccountStatus.DELETION_PENDING || target.getStatus() == AccountStatus.DELETED || target.getStatus() == AccountStatus.DELETION_PENDING) {
                throw new ApiException(HttpStatus.CONFLICT, "ACCOUNT_APPROVAL_REQUIRED", "Account removal and restoration require a separate approval in Children & contacts.");
            }
            target.setStatus(request.status());
            revokeActiveSessions = true;
        }
        if (revokeActiveSessions) {
            revokeUserSessions(target, "ADMIN_ACCOUNT_UPDATED");
        }
        users.save(target);
        audit.auditAdministratorAction(subject(auth), "KIDS_ACCOUNT_UPDATED", "KIDS_ACCOUNT", id, "Updated account. Before: " + before + ". After: " + target.getAccountHolderName() + " | " + target.getEmail() + " | " + target.getPhoneE164() + " | " + target.getStatus());
        return account(target, children.countByUserPublicIdAndDeletedAtIsNull(id));
    }

    @DeleteMapping("/accounts/{id}") @Transactional AccountResponse deleteAccount(JwtAuthenticationToken auth, @PathVariable UUID id, @RequestBody(required = false) DeleteAccountRequest request) {
        admin(auth); UserEntity target = user(id); if (isAdministratorRecord(target)) throw forbidden("Use the administrator controls for administrator accounts.");
        if (target.getStatus() == AccountStatus.DELETED) return account(target, children.countByUserPublicIdAndDeletedAtIsNull(id));
        Instant now = Instant.now();
        target.setStatus(AccountStatus.DELETED);
        target.setDeletedAt(now);
        revokeUserSessions(target, "ADMIN_ACCOUNT_DELETED");
        users.save(target);
        String reason = request == null || request.reason() == null || request.reason().isBlank() ? "No reason provided." : request.reason().trim();
        audit.auditAdministratorAction(subject(auth), "KIDS_ACCOUNT_SOFT_DELETED", "KIDS_ACCOUNT", id, "Deleted " + target.getAccountHolderName() + ". Reason: " + reason);
        return account(target, children.countByUserPublicIdAndDeletedAtIsNull(id));
    }

    @PostMapping("/accounts/{id}/restore") @Transactional AccountResponse restoreAccount(JwtAuthenticationToken auth, @PathVariable UUID id) {
        admin(auth); UserEntity target = user(id); if (isAdministratorRecord(target)) throw forbidden("Use the administrator controls for administrator accounts.");
        target.setStatus(AccountStatus.ACTIVE); target.setDeletedAt(null); target.setCredentialsChangedAt(Instant.now()); users.save(target);
        audit.auditAdministratorAction(subject(auth), "KIDS_ACCOUNT_RESTORED", "KIDS_ACCOUNT", id, "Restored " + target.getAccountHolderName() + " to active access.");
        return account(target, children.countByUserPublicIdAndDeletedAtIsNull(id));
    }
    @PatchMapping("/accounts/guests/{id}") AccountResponse updateGuest(JwtAuthenticationToken auth, @PathVariable UUID id, @RequestBody UpdateGuestRequest request) { admin(auth); if (request == null) throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Guest details are required."); var guest = audit.updateGuest(subject(auth), id, request.parentName(), request.email(), request.phoneE164()); return new AccountResponse(guest.id(), "GUEST", guest.parentName(), guest.email(), guest.mobile(), "GUEST", guest.submissionCount(), guest.firstSubmittedAt(), guest.lastSubmittedAt()); }
    @DeleteMapping("/accounts/guests/{id}") AccountResponse deleteGuest(JwtAuthenticationToken auth, @PathVariable UUID id, @RequestBody(required = false) DeleteAccountRequest request) { admin(auth); var guest = audit.deleteGuest(subject(auth), id, request == null ? null : request.reason()); return new AccountResponse(guest.id(), "GUEST", guest.parentName(), guest.email(), guest.mobile(), "DELETED_GUEST", guest.submissionCount(), guest.firstSubmittedAt(), guest.lastSubmittedAt()); }
    @PostMapping("/accounts/guests/{id}/restore") AccountResponse restoreGuest(JwtAuthenticationToken auth, @PathVariable UUID id) { admin(auth); var guest = audit.restoreGuest(subject(auth), id); return new AccountResponse(guest.id(), "GUEST", guest.parentName(), guest.email(), guest.mobile(), "GUEST", guest.submissionCount(), guest.firstSubmittedAt(), guest.lastSubmittedAt()); }

    @PostMapping("/permanent-deletion/request")
    AccountPermanentDeletionService.ConfirmationResponse requestPermanentDeletionCode(
        JwtAuthenticationToken auth, @RequestBody List<AccountPermanentDeletionService.DeletionTarget> targets
    ) {
        superAdmin(auth);
        return permanentDeletion.request(subject(auth), targets);
    }

    @PostMapping("/permanent-deletion/confirm")
    AccountPermanentDeletionService.PermanentDeletionResponse confirmPermanentDeletion(
        JwtAuthenticationToken auth, @RequestBody AccountPermanentDeletionService.ConfirmDeletionRequest request
    ) {
        superAdmin(auth);
        return permanentDeletion.confirm(subject(auth), request);
    }

    private void revokeUserSessions(UserEntity user, String reason) {
        Instant now = Instant.now();
        user.setCredentialsChangedAt(now);
        if (refreshTokens != null && user.getId() != null) {
            refreshTokens.findAllByUserId(user.getId()).forEach(token -> {
                if (token.getRevokedAt() == null) {
                    token.setRevokedAt(now);
                    token.setRevocationReason(reason);
                }
            });
        }
    }

    private AccountResponse account(UserEntity user, long childCount) { return new AccountResponse(user.getPublicId(), "REGISTERED", user.getAccountHolderName(), user.getEmail(), user.getPhoneE164(), user.getStatus().name(), childCount, user.getCreatedAt(), user.getLastLoginAt()); }
    private UserEntity user(UUID id) { return users.findByPublicId(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "Account was not found.")); }
    private boolean isAdmin(UserEntity user) { return user.getRoles().stream().anyMatch(r -> "ROLE_ADMIN".equals(r.getName()) || "ROLE_SUPER_ADMIN".equals(r.getName())); }
    private boolean isAdministratorRecord(UserEntity user) { return isAdmin(user) || administratorMemberships.existsByUserId(user.getId()); }
    private boolean isAdministratorRecord(UserEntity user, Set<Long> adminUserIds) { return isAdmin(user) || adminUserIds.contains(user.getId()); }
    private Set<Long> administratorUserIds() { return new HashSet<>(administratorMemberships.findAllUserIds()); }
    private UUID subject(JwtAuthenticationToken auth) { return UUID.fromString(auth.getToken().getSubject()); }
    private void admin(JwtAuthenticationToken auth) { List<String> values = auth.getToken().getClaimAsStringList("roles"); if (values == null || values.stream().noneMatch(v -> "ROLE_ADMIN".equals(v) || "ROLE_SUPER_ADMIN".equals(v))) throw adminRequired("Administrator access is required."); }
    private void superAdmin(JwtAuthenticationToken auth) { List<String> values = auth.getToken().getClaimAsStringList("roles"); if (values == null || values.stream().noneMatch("ROLE_SUPER_ADMIN"::equals)) throw forbidden("A Super Admin account is required for permanent account deletion."); }
    private ApiException adminRequired(String message) { return new ApiException(HttpStatus.FORBIDDEN, "ADMIN_REQUIRED", message); }
    private ApiException forbidden(String message) { return new ApiException(HttpStatus.FORBIDDEN, "SUPER_ADMIN_REQUIRED", message); }

    record OverviewResponse(long totalAccounts, long administrators, long activeAccounts, long childProfiles) {}
    record AccountResponse(UUID id, String accountType, String name, String email, String phone, String status, long children, java.time.Instant createdAt, java.time.Instant lastLoginAt) {}
    record UpdateAccountRequest(String accountHolderName, String email, String phoneE164, AccountStatus status) {}
    record UpdateGuestRequest(String parentName, String email, String phoneE164) {}
    record DeleteAccountRequest(String reason) {}
}
