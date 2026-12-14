package lk.apluskids.platform.adminmanagement;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

interface AccountDeletionConfirmationRepository extends JpaRepository<AccountDeletionConfirmationEntity, Long> {
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    Optional<AccountDeletionConfirmationEntity> findByPublicId(UUID publicId);
    Optional<AccountDeletionConfirmationEntity> findFirstByRequestedByIdOrderByIssuedAtDesc(Long userId);
    List<AccountDeletionConfirmationEntity> findAllByRequestedByIdAndConsumedAtIsNullAndRevokedAtIsNull(Long userId);
}
