package lk.apluskids.platform.child;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ChildProfileRepository extends JpaRepository<ChildProfileEntity, Long> {
    List<ChildProfileEntity> findAllByUserPublicIdAndDeletedAtIsNull(UUID userPublicId);
    List<ChildProfileEntity> findAllByUserPublicId(UUID userPublicId);
    Optional<ChildProfileEntity> findByPublicIdAndUserPublicIdAndDeletedAtIsNull(UUID childId, UUID userId);
    Optional<ChildProfileEntity> findByPublicIdAndDeletedAtIsNull(UUID childId);
    List<ChildProfileEntity> findAllByPublicIdInAndDeletedAtIsNull(Collection<UUID> publicIds);
    long countByDeletedAtIsNull();
    long countByUserPublicIdAndDeletedAtIsNull(UUID userPublicId);

    @Query("select c.user.id as userId, count(c) as childCount from ChildProfileEntity c where c.deletedAt is null group by c.user.id")
    List<UserChildCount> countActiveByUserId();

    interface UserChildCount {
        Long getUserId();
        long getChildCount();
    }
}
