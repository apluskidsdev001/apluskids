package lk.apluskids.platform.navigation;

import java.util.List;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.*;

public interface HeaderNavigationRepository extends JpaRepository<HeaderNavigationEntity, String> {
    List<HeaderNavigationEntity> findAllByOrderByDisplayOrderAsc();
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select n from HeaderNavigationEntity n order by n.id")
    List<HeaderNavigationEntity> lockAll();
}
