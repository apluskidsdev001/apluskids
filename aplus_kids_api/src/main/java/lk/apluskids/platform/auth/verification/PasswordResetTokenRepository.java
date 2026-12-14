package lk.apluskids.platform.auth.verification;

import java.util.List;
import java.util.Optional;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

public interface PasswordResetTokenRepository extends JpaRepository<PasswordResetTokenEntity, Long> {
    Optional<PasswordResetTokenEntity> findByTokenHash(String tokenHash);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<PasswordResetTokenEntity> findFirstByUserIdAndResetMethodOrderByIssuedAtDesc(Long userId, PasswordResetMethod resetMethod);
    List<PasswordResetTokenEntity> findAllByUserIdAndConsumedAtIsNullAndRevokedAtIsNull(Long userId);
    boolean existsByTokenHash(String tokenHash);
}
