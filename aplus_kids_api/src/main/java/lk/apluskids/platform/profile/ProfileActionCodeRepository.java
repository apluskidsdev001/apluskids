package lk.apluskids.platform.profile;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

public interface ProfileActionCodeRepository extends JpaRepository<ProfileActionCodeEntity, Long> {
    Optional<ProfileActionCodeEntity> findFirstByUserIdAndPurposeOrderByIssuedAtDesc(Long userId, ProfileActionPurpose purpose);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<ProfileActionCodeEntity> findByCodeHash(String codeHash);
    List<ProfileActionCodeEntity> findAllByUserIdAndPurposeAndConsumedAtIsNullAndRevokedAtIsNull(Long userId, ProfileActionPurpose purpose);
    boolean existsByCodeHash(String codeHash);
    void deleteAllByUserIdIn(java.util.Collection<Long> userIds);
}
