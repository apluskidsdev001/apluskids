package lk.apluskids.platform.adminmanagement;

import java.time.*;
import java.util.Set;
import lk.apluskids.platform.auth.verification.*;
import lk.apluskids.platform.common.normalization.InputNormalizer;
import lk.apluskids.platform.user.*;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Operator-only service: intentionally has no HTTP endpoint. */
@Service
public class SuperAdminBootstrapService {
    private final JdbcTemplate jdbc;
    private final UserRepository users;
    private final AdministratorMembershipRepository memberships;
    private final EmailVerificationTokenRepository verificationTokens;
    private final SecureTokenService tokens;
    private final PasswordEncoder encoder;
    private final InputNormalizer normalizer;
    private final ApplicationEventPublisher events;

    public SuperAdminBootstrapService(JdbcTemplate jdbc, UserRepository users,
        AdministratorMembershipRepository memberships, EmailVerificationTokenRepository verificationTokens,
        SecureTokenService tokens, PasswordEncoder encoder, InputNormalizer normalizer, ApplicationEventPublisher events) {
        this.jdbc=jdbc;this.users=users;this.memberships=memberships;this.verificationTokens=verificationTokens;
        this.tokens=tokens;this.encoder=encoder;this.normalizer=normalizer;this.events=events;
    }

    @Transactional
    public Result initialize(boolean enabled,String email,String name,String phone,String password) {
        if(!enabled)return Result.DISABLED;
        // The singleton lock serializes bootstrap even across different application instances.
        jdbc.queryForObject("select id from super_admin_bootstrap where id=1 for update",Short.class);
        if(Boolean.TRUE.equals(jdbc.queryForObject("select initialized_at is not null from super_admin_bootstrap where id=1",Boolean.class))) {
            if(email!=null && Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from super_admin_bootstrap b join users u on u.id=b.user_id where lower(u.email)<>?)",Boolean.class,normalizer.email(email))))
                throw failure("BOOTSTRAP_ACCOUNT_CONFLICT: initialization has already been assigned.");
            return Result.ALREADY_INITIALIZED;
        }
        String normalizedEmail=normalizer.email(email);
        UserEntity existing=normalizedEmail==null?null:users.findByEmailIgnoreCase(normalizedEmail).orElse(null);
        if(existing!=null && !Boolean.TRUE.equals(jdbc.queryForObject(
            "select exists(select 1 from administrator_memberships m join user_roles ur on ur.user_id=m.user_id join roles r on r.id=ur.role_id where m.user_id=? and m.role='SUPER_ADMIN' and m.status='ACTIVE' and r.name='ROLE_SUPER_ADMIN')",Boolean.class,existing.getId())))
            throw failure("BOOTSTRAP_ACCOUNT_CONFLICT: configured identity already belongs to an account.");
        boolean superAdminExists=Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from administrator_memberships where role='SUPER_ADMIN') or exists(select 1 from user_roles ur join roles r on r.id=ur.role_id where r.name='ROLE_SUPER_ADMIN')",Boolean.class));
        if(superAdminExists)return Result.EXISTING_SUPER_ADMIN;
        if(normalizedEmail==null||normalizedEmail.length()>254||!normalizedEmail.matches("[^@\\s]+@[^@\\s]+\\.[^@\\s]+"))
            throw failure("BOOTSTRAP_CONFIGURATION_REQUIRED: provide a valid email.");
        String normalizedName=normalizer.name(name);
        if(normalizedName==null||normalizedName.length()<2||normalizedName.length()>120)throw failure("BOOTSTRAP_CONFIGURATION_REQUIRED: provide a valid name.");
        if(phone==null||phone.isBlank())throw failure("BOOTSTRAP_CONFIGURATION_REQUIRED: provide a phone number.");
        String normalizedPhone=normalizer.phone(phone);
        if(users.existsByPhoneE164(normalizedPhone))throw failure("BOOTSTRAP_ACCOUNT_CONFLICT: configured contact is already used.");
        requireStrongPassword(password);
        if(!Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from roles where name='ROLE_SUPER_ADMIN')",Boolean.class)))throw failure("BOOTSTRAP_SCHEMA_INVALID: required system role is missing.");
        UserEntity user=new UserEntity();user.setAccountHolderName(normalizedName);user.setEmail(normalizedEmail);user.setPhoneE164(normalizedPhone);
        user.setPasswordHash(encoder.encode(password));user.setStatus(AccountStatus.PENDING_VERIFICATION);user.setBootstrapPending(true);user.replaceRoles(Set.of());users.saveAndFlush(user);
        AdministratorMembershipEntity membership=new AdministratorMembershipEntity();membership.setUser(user);membership.setRole(AdministratorRole.SUPER_ADMIN);
        membership.setStatus(AdministratorMembershipStatus.PENDING_VERIFICATION);membership.setInviteReason("Authorized one-time installation bootstrap");memberships.saveAndFlush(membership);
        String code=tokens.generateNumericCode();Instant now=Instant.now();
        EmailVerificationTokenEntity token=new EmailVerificationTokenEntity();token.setUser(user);token.setTokenHash(tokens.hash(user.getPublicId()+":ADMIN_INVITE:"+code));token.setIssuedAt(now);token.setExpiresAt(now.plus(Duration.ofMinutes(10)));verificationTokens.save(token);
        jdbc.update("update super_admin_bootstrap set user_id=?, initialized_at=current_timestamp where id=1",user.getId());
        events.publishEvent(new AdminInvitationEmailRequested(user.getEmail(),user.getAccountHolderName(),code,10));
        return Result.INVITATION_CREATED;
    }
    public static void requireStrongPassword(String password) {
        if(password==null||password.length()<16||password.length()>128||!password.matches("(?s).*[a-z].*")||!password.matches("(?s).*[A-Z].*")||!password.matches("(?s).*[0-9].*")||!password.matches("(?s).*[^a-zA-Z0-9\\s].*"))
            throw failure("BOOTSTRAP_PASSWORD_INVALID: supply a unique 16-128 character password with upper/lowercase, digit and symbol.");
    }
    private static IllegalStateException failure(String message){return new IllegalStateException(message);}
    public enum Result { DISABLED, ALREADY_INITIALIZED, EXISTING_SUPER_ADMIN, INVITATION_CREATED }
}
