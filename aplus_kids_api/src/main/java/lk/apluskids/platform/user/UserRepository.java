package lk.apluskids.platform.user;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserRepository extends JpaRepository<UserEntity, Long> {
    @Override
    @EntityGraph(attributePaths = "roles")
    List<UserEntity> findAll();

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select u from UserEntity u where lower(u.email)=lower(:email)")
    Optional<UserEntity> findLockedByEmail(@org.springframework.data.repository.query.Param("email") String email);
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select u from UserEntity u where u.phoneE164=:phone")
    Optional<UserEntity> findLockedByPhone(@org.springframework.data.repository.query.Param("phone") String phone);
    boolean existsByEmailIgnoreCase(String email);
    boolean existsByEmailIgnoreCaseAndIdNot(String email, Long id);
    boolean existsByPhoneE164(String phoneE164);
    boolean existsByPhoneE164AndIdNot(String phoneE164, Long id);
    Optional<UserEntity> findByEmailIgnoreCase(String email);
    Optional<UserEntity> findByPhoneE164(String phoneE164);
    Optional<UserEntity> findByPublicId(UUID publicId);

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select u from UserEntity u where u.publicId=:publicId")
    Optional<UserEntity> findLockedByPublicId(@org.springframework.data.repository.query.Param("publicId") UUID publicId);

    @org.springframework.data.jpa.repository.Query("select distinct u from UserEntity u join u.roles r where u.status = lk.apluskids.platform.user.AccountStatus.ACTIVE and r.name in ('ROLE_ADMIN', 'ROLE_SUPER_ADMIN') order by u.id asc")
    List<UserEntity> findActiveAdministrators();
}
