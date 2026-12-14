package lk.apluskids.platform.kidschamp;

import java.util.*;
import java.time.Instant;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Page;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;

interface KidsChampGuestContactRepository extends JpaRepository<KidsChampGuestContactEntity, Long> {
    Optional<KidsChampGuestContactEntity> findByPhoneE164(String phoneE164);
    List<KidsChampGuestContactEntity> findAllByOrderByLastSubmittedAtDesc();
    Optional<KidsChampGuestContactEntity> findByPublicIdAndClaimedAtIsNull(UUID id);
    Optional<KidsChampGuestContactEntity> findByPublicId(UUID id);
    List<KidsChampGuestContactEntity> findAllByPublicIdIn(Collection<UUID> ids);
}

interface KidsChampGuestParticipantRepository extends JpaRepository<KidsChampGuestParticipantEntity, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from KidsChampGuestParticipantEntity p join fetch p.guestContact where p.publicId=:id")
    Optional<KidsChampGuestParticipantEntity> findLockedByPublicId(@Param("id") UUID id);

    @EntityGraph(attributePaths={"guestContact"})
    List<KidsChampGuestParticipantEntity> findAllByMergedAtIsNullOrderByUpdatedAtDesc();

    @EntityGraph(attributePaths={"guestContact"})
    @Query("select p from KidsChampGuestParticipantEntity p where p.mergedAt is null and p.guestContact.deletedAt is null and ((:verifiedEmail is not null and p.guestContact.email is not null and lower(p.guestContact.email) = lower(:verifiedEmail)) or (:verifiedPhone is not null and p.guestContact.phoneE164 = :verifiedPhone)) order by p.updatedAt desc")
    List<KidsChampGuestParticipantEntity> findAllClaimable(@Param("verifiedEmail") String verifiedEmail, @Param("verifiedPhone") String verifiedPhone);

    Optional<KidsChampGuestParticipantEntity> findByPublicId(UUID publicId);
    List<KidsChampGuestParticipantEntity> findAllByPublicIdIn(Collection<UUID> publicIds);
    Optional<KidsChampGuestParticipantEntity> findByGuestContactAndNormalizedChildNameAndDateOfBirth(
        KidsChampGuestContactEntity guestContact, String normalizedChildName, java.time.LocalDate dateOfBirth
    );
    List<KidsChampGuestParticipantEntity> findAllByGuestContactPublicIdIn(Collection<UUID> guestIds);
}

interface KidsChampSubmissionRepository extends JpaRepository<KidsChampSubmissionEntity, Long>, JpaSpecificationExecutor<KidsChampSubmissionEntity> {
    @Override
    @EntityGraph(attributePaths={"user","childProfile","guestContact","guestParticipant","guestParticipant.guestContact","batch","assignedReviewer"})
    Page<KidsChampSubmissionEntity> findAll(Specification<KidsChampSubmissionEntity> spec, Pageable pageable);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from KidsChampSubmissionEntity s where s.batch is null and s.photoDeletedAt is not null and s.storedFilename is not null order by s.id")
    List<KidsChampSubmissionEntity> findPendingPhotoCleanupForUpdate();
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from KidsChampSubmissionEntity s where s.batch.publicId=:batchId order by s.submittedAt asc, s.id asc")
    List<KidsChampSubmissionEntity> findAllByBatchPublicIdForUpdate(@Param("batchId") UUID batchId);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from KidsChampSubmissionEntity s where s.publicId=:id")
    Optional<KidsChampSubmissionEntity> findLockedByPublicId(@Param("id") UUID id);
    @EntityGraph(attributePaths={"user","childProfile","guestContact","guestParticipant","guestParticipant.guestContact"})
    @Query("select s from KidsChampSubmissionEntity s order by s.submittedAt desc, s.id desc")
    List<KidsChampSubmissionEntity> findAllForParticipantMatching();
    List<KidsChampSubmissionEntity> findAllByGuestParticipantPublicIdOrderBySubmittedAtDesc(UUID participantId);
    @EntityGraph(attributePaths={"guestParticipant"})
    List<KidsChampSubmissionEntity> findAllByGuestParticipantPublicIdInOrderBySubmittedAtDesc(Collection<UUID> participantIds);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from KidsChampSubmissionEntity s where s.guestParticipant.publicId=:participantId order by s.id")
    List<KidsChampSubmissionEntity> findAllByGuestParticipantPublicIdForUpdate(@Param("participantId") UUID participantId);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from KidsChampSubmissionEntity s where s.lastParticipantMerge.publicId=:mergeId order by s.id")
    List<KidsChampSubmissionEntity> findAllByLastParticipantMergePublicIdForUpdate(@Param("mergeId") UUID mergeId);

    Optional<KidsChampSubmissionEntity> findByPublicId(UUID id);
    Optional<KidsChampSubmissionEntity> findByTrackingCodeIgnoreCase(String trackingCode);
    List<KidsChampSubmissionEntity> findAllByUserPublicIdOrderBySubmittedAtDesc(UUID userId);
    @EntityGraph(attributePaths={"childProfile","batch"})
    Page<KidsChampSubmissionEntity> findByUserPublicId(UUID userId, Pageable pageable);
    @EntityGraph(attributePaths={"childProfile","batch"})
    Page<KidsChampSubmissionEntity> findByUserPublicIdAndDeletedAtIsNull(UUID userId, Pageable pageable);
    @EntityGraph(attributePaths={"user","childProfile","guestContact","guestParticipant","guestParticipant.guestContact","batch","assignedReviewer"})
    List<KidsChampSubmissionEntity> findAllByDeletedAtIsNullOrderBySubmittedAtDesc();
    @EntityGraph(attributePaths={"user","childProfile","guestContact"})
    List<KidsChampSubmissionEntity> findAllByDeletedAtIsNullAndSubmittedAtGreaterThanEqualOrderBySubmittedAtDesc(Instant since);
    Page<KidsChampSubmissionEntity> findByDeletedAtIsNull(Pageable pageable);
    boolean existsByTrackingCodeIgnoreCase(String trackingCode);
    List<KidsChampSubmissionEntity> findAllByReviewStatusAndBatchIsNullAndDeletedAtIsNullAndPhotoDeletedAtIsNullOrderBySubmittedAtAscIdAsc(
        ReviewStatus status, Pageable pageable
    );
    List<KidsChampSubmissionEntity> findAllByReviewStatusAndBatchIsNullAndDeletedAtIsNullAndPhotoDeletedAtIsNullAndStoredFilenameIsNotNullOrderBySubmittedAtAscIdAsc(
        ReviewStatus status, Pageable pageable
    );
    long countByReviewStatusAndBatchIsNullAndDeletedAtIsNullAndPhotoDeletedAtIsNullAndStoredFilenameIsNotNull(ReviewStatus status);
    List<KidsChampSubmissionEntity> findAllByBatchPublicIdOrderBySubmittedAtAscIdAsc(UUID batchId);

    @Query("select s.batch.publicId as batchPublicId, s.publicId as submissionPublicId from KidsChampSubmissionEntity s where s.batch.publicId in :batchIds order by s.submittedAt asc, s.id asc")
    List<BatchSubmissionIdView> findSubmissionIdsByBatchPublicIdIn(@Param("batchIds") Collection<UUID> batchIds);

    List<KidsChampSubmissionEntity> findAllByGuestContactPublicIdAndDeletedAtIsNullOrderBySubmittedAtDesc(UUID guestId);
    List<KidsChampSubmissionEntity> findAllByGuestContactPublicIdOrderBySubmittedAtDesc(UUID guestId);
    List<KidsChampSubmissionEntity> findAllByUserPublicIdIn(Collection<UUID> userIds);
    List<KidsChampSubmissionEntity> findAllByGuestContactPublicIdIn(Collection<UUID> guestIds);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    List<KidsChampSubmissionEntity> findAllByPublicIdInAndDeletedAtIsNull(Collection<UUID> ids);
    Optional<KidsChampSubmissionEntity> findFirstByChildProfilePublicIdAndDeletedAtIsNullOrderBySubmittedAtDesc(UUID childId);
    Optional<KidsChampSubmissionEntity> findFirstByGuestParticipantPublicIdAndDeletedAtIsNullOrderBySubmittedAtDesc(UUID guestParticipantId);

    interface BatchSubmissionIdView {
        UUID getBatchPublicId();
        UUID getSubmissionPublicId();
    }
}

interface KidsChampBatchRepository extends JpaRepository<KidsChampBatchEntity, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select b from KidsChampBatchEntity b where (b.deleteAfter<:now and b.deletedAt is null) or b.cleanupPending=true order by b.id")
    List<KidsChampBatchEntity> findExpiredForUpdate(@Param("now") Instant now);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select b from KidsChampBatchEntity b where b.publicId=:id")
    Optional<KidsChampBatchEntity> findLockedByPublicId(@Param("id") UUID id);
    Optional<KidsChampBatchEntity> findByPublicId(UUID id);
    List<KidsChampBatchEntity> findAllByOrderByCreatedAtDescIdDesc();
    List<KidsChampBatchEntity> findAllByDeleteAfterBeforeAndDeletedAtIsNull(Instant now);
    long countByDeletedAtIsNull();
    boolean existsByBatchCode(String code);
}

interface KidsChampAuditRepository extends JpaRepository<KidsChampAuditEntity, Long> {
    @EntityGraph(attributePaths={"actor"})
    List<KidsChampAuditEntity> findTop500ByOrderByCreatedAtDesc();
    void deleteAllByEntityPublicIdIn(Collection<UUID> entityIds);
}

interface KidsChampSettingsRepository extends JpaRepository<KidsChampSettingsEntity, Short> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from KidsChampSettingsEntity s where s.id=:id")
    Optional<KidsChampSettingsEntity> findLockedById(@Param("id") Short id);
}

interface KidsChampCalendarTaskRepository extends JpaRepository<KidsChampCalendarTaskEntity, Long> {
    Optional<KidsChampCalendarTaskEntity> findByPublicIdAndDeletedAtIsNull(UUID id);
    List<KidsChampCalendarTaskEntity> findAllByDeletedAtIsNullOrderByTaskDateAscCreatedAtAsc();
}
interface KidsChampMessageCampaignRepository extends JpaRepository<KidsChampMessageCampaignEntity,Long>{List<KidsChampMessageCampaignEntity> findAllByOrderByCreatedAtDesc();}
interface KidsChampMessageRecipientRepository extends JpaRepository<KidsChampMessageRecipientEntity,Long>{
    @Lock(LockModeType.PESSIMISTIC_WRITE) List<KidsChampMessageRecipientEntity> findTop20ByStatusAndNextAttemptAtLessThanEqualOrderByIdAsc(String status,java.time.Instant now);
    @Query(value="select r.* from kids_champ_message_recipients r join kids_champ_message_campaigns c on c.id=r.campaign_id where r.status='QUEUED' and r.next_attempt_at<=:now and c.channel='WHATSAPP' order by r.id limit 1 for update of r skip locked",nativeQuery=true)
    List<KidsChampMessageRecipientEntity> findTop20QueuedWhatsAppRecipients(@Param("now") java.time.Instant now);
    List<KidsChampMessageRecipientEntity> findAllByStatusAndLastAttemptAtBefore(String status,java.time.Instant cutoff);
    List<KidsChampMessageRecipientEntity> findAllByCampaignPublicIdOrderByIdAsc(UUID campaignId);
    @Query("select r.campaign.publicId as campaignPublicId, r.status as status, count(r) as statusCount from KidsChampMessageRecipientEntity r where r.campaign.publicId in :campaignIds group by r.campaign.publicId, r.status")
    List<CampaignStatusCountView> countStatusesByCampaignPublicIdIn(@Param("campaignIds") Collection<UUID> campaignIds);
    Optional<KidsChampMessageRecipientEntity> findByProviderMessageId(String providerMessageId);
    void deleteAllByParticipantReferenceIn(Collection<UUID> participantIds);

    interface CampaignStatusCountView {
        UUID getCampaignPublicId();
        String getStatus();
        long getStatusCount();
    }
}
interface KidsChampWhatsAppConfigRepository extends JpaRepository<KidsChampWhatsAppConfigEntity,Short>{}
interface KidsChampIgnoredGuestMatchRepository extends JpaRepository<KidsChampIgnoredGuestMatchEntity,Long>{
    boolean existsByFirstGuestIdAndSecondGuestId(UUID firstGuestId,UUID secondGuestId);
    @org.springframework.data.jpa.repository.Modifying
    @Query("delete from KidsChampIgnoredGuestMatchEntity value where value.firstGuestId in :guestIds or value.secondGuestId in :guestIds")
    void deleteAllByGuestIdIn(@Param("guestIds") Collection<UUID> guestIds);
}

interface KidsChampParticipantMergeRepository extends JpaRepository<KidsChampParticipantMergeEntity,Long>{
    @EntityGraph(attributePaths={"source","source.guestContact","mergedBy","undoneBy"})
    List<KidsChampParticipantMergeEntity> findAllByOrderByMergedAtDesc();
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select m from KidsChampParticipantMergeEntity m join fetch m.source s join fetch s.guestContact where m.publicId=:id")
    Optional<KidsChampParticipantMergeEntity> findLockedByPublicId(@Param("id") UUID id);
}
