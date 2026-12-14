package lk.apluskids.platform.auth.verification;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lk.apluskids.platform.user.UserEntity;

@Entity
@Table(name = "password_reset_tokens")
public class PasswordResetTokenEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "public_id", nullable = false, unique = true, updatable = false)
    private UUID publicId;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private UserEntity user;
    @Column(name = "token_hash", nullable = false, unique = true, length = 64)
    private String tokenHash;
    @Enumerated(EnumType.STRING)
    @Column(name = "reset_method", nullable = false, length = 16)
    private PasswordResetMethod resetMethod = PasswordResetMethod.LINK;
    @Column(name = "issued_at", nullable = false)
    private Instant issuedAt;
    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;
    @Column(name = "verified_at")
    private Instant verifiedAt;
    @Column(name = "failed_attempts", nullable = false)
    private int failedAttempts;
    @Column(name = "consumed_at")
    private Instant consumedAt;
    @Column(name = "revoked_at")
    private Instant revokedAt;
    @Column(name = "created_at", nullable = false, insertable = false, updatable = false)
    private Instant createdAt;

    @PrePersist void beforeInsert() { if (publicId == null) publicId = UUID.randomUUID(); }
    public Long getId() { return id; }
    public UserEntity getUser() { return user; }
    public PasswordResetMethod getResetMethod() { return resetMethod; }
    public String getTokenHash() { return tokenHash; }
    public Instant getIssuedAt() { return issuedAt; }
    public Instant getExpiresAt() { return expiresAt; }
    public Instant getVerifiedAt() { return verifiedAt; }
    public int getFailedAttempts() { return failedAttempts; }
    public Instant getConsumedAt() { return consumedAt; }
    public Instant getRevokedAt() { return revokedAt; }
    public void setUser(UserEntity value) { user = value; }
    public void setTokenHash(String value) { tokenHash = value; }
    public void setResetMethod(PasswordResetMethod value) { resetMethod = value; }
    public void setIssuedAt(Instant value) { issuedAt = value; }
    public void setExpiresAt(Instant value) { expiresAt = value; }
    public void setVerifiedAt(Instant value) { verifiedAt = value; }
    public void setFailedAttempts(int value) { failedAttempts = value; }
    public void setConsumedAt(Instant value) { consumedAt = value; }
    public void setRevokedAt(Instant value) { revokedAt = value; }
}
