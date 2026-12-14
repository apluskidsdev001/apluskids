package lk.apluskids.platform.kidschamp;

import java.io.*;
import java.awt.image.BufferedImage;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.zip.*;
import javax.imageio.ImageIO;
import jakarta.persistence.EntityManager;
import lk.apluskids.platform.common.error.ApiException;
import lk.apluskids.platform.notification.AccountNotificationService;
import lk.apluskids.platform.user.*;
import lk.apluskids.platform.child.*;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.*;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;

@Service
public class KidsChampAdminService {
    private static final Set<String> KIDS_CHAMP_ACTIVITY_TYPES = Set.of(
        "SUBMISSION", "BATCH", "SETTINGS", "CALENDAR_TASK", "GUEST", "GUEST_CONTACT",
        "GUEST_PARTICIPANT", "CHILD_PROFILE", "PARTICIPANT", "CAMPAIGN", "MESSAGE_RECIPIENT"
    );
    @org.springframework.beans.factory.annotation.Autowired private lk.apluskids.platform.common.MediaCleanupService mediaCleanup;
    @org.springframework.beans.factory.annotation.Value("${aplus.background-work.enabled:true}") private boolean backgroundWorkEnabled = true;
    private final KidsChampSubmissionRepository submissions; private final KidsChampBatchRepository batches;
    private final KidsChampGuestContactRepository guests; private final KidsChampGuestParticipantRepository guestParticipants;
    private final KidsChampAuditRepository audits; private final UserRepository users; private final KidsChampStorage storage;
    private final KidsChampSettingsRepository settings; private final KidsChampCalendarTaskRepository tasks;
    private final KidsChampMessageCampaignRepository campaigns;private final KidsChampMessageRecipientRepository messageRecipients;
    private final AccountNotificationService notifications; private final ApplicationEventPublisher events;
    private final KidsChampIgnoredGuestMatchRepository ignoredGuestMatches;
    private final KidsChampLiveUpdates liveUpdates;
    private final KidsChampWhatsAppPreferenceRepository whatsappPreferences;
    private final KidsChampWhatsAppTemplateRepository whatsappTemplates;
    private final KidsChampMessageDeliveryEventRepository deliveryEvents;
    private final KidsChampWhatsAppCampaignStatus whatsappCampaignStatus;
    private final EntityManager entityManager;
    private final KidsChampParticipantMergeRepository participantMerges;
    private final ChildProfileRepository children;
    private final TransactionTemplate cleanupTransactions;
    KidsChampAdminService(KidsChampSubmissionRepository submissions,KidsChampBatchRepository batches,KidsChampGuestContactRepository guests,KidsChampGuestParticipantRepository guestParticipants,
        KidsChampAuditRepository audits,UserRepository users,KidsChampStorage storage,KidsChampSettingsRepository settings,
        KidsChampCalendarTaskRepository tasks,KidsChampMessageCampaignRepository campaigns,KidsChampMessageRecipientRepository messageRecipients,
        AccountNotificationService notifications,ApplicationEventPublisher events,KidsChampIgnoredGuestMatchRepository ignoredGuestMatches,KidsChampLiveUpdates liveUpdates,
        KidsChampWhatsAppPreferenceRepository whatsappPreferences,KidsChampWhatsAppTemplateRepository whatsappTemplates,
        KidsChampMessageDeliveryEventRepository deliveryEvents,KidsChampWhatsAppCampaignStatus whatsappCampaignStatus,
        EntityManager entityManager, KidsChampParticipantMergeRepository participantMerges, ChildProfileRepository children, PlatformTransactionManager transactionManager){
        this.submissions=submissions;this.batches=batches;this.guests=guests;this.guestParticipants=guestParticipants;this.audits=audits;this.users=users;this.storage=storage;
        this.settings=settings;this.tasks=tasks;this.campaigns=campaigns;this.messageRecipients=messageRecipients;this.notifications=notifications;this.events=events;
        this.ignoredGuestMatches=ignoredGuestMatches;
        this.liveUpdates=liveUpdates;
        this.whatsappPreferences=whatsappPreferences;this.whatsappTemplates=whatsappTemplates;this.deliveryEvents=deliveryEvents;this.whatsappCampaignStatus=whatsappCampaignStatus;
        this.cleanupTransactions=new TransactionTemplate(transactionManager);this.cleanupTransactions.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.entityManager=entityManager;this.participantMerges=participantMerges;this.children=children;
    }

    @Transactional(readOnly=true)
    public List<KidsChampAdminSubmissionResponse> submissions(){return submissions.findAllByDeletedAtIsNullOrderBySubmittedAtDesc().stream().map(KidsChampAdminSubmissionResponse::from).toList();}
    @Transactional(readOnly=true) public SubmissionPageResponse submissionsPage(int page,int size,String search,String approval,String location,String category,Integer minAge,Integer maxAge,LocalDate dateFrom,LocalDate dateTo){
        return submissionsPage(page,size,search,approval,location,category,minAge,maxAge,dateFrom,dateTo,null,null);
    }
    @Transactional(readOnly=true) public SubmissionPageResponse submissionsPage(int page,int size,String search,String approval,String location,String category,Integer minAge,Integer maxAge,LocalDate dateFrom,LocalDate dateTo,LocalDate reviewedDateFrom,LocalDate reviewedDateTo){
        if(page<0||size<1||size>200)throw bad("PAGE_INVALID","Page must be zero or greater and size must be between 1 and 200.");
        if(minAge!=null&&minAge<0||maxAge!=null&&maxAge<0||minAge!=null&&maxAge!=null&&minAge>maxAge)throw bad("FILTER_INVALID","Age filters must be valid and the minimum age cannot exceed the maximum age.");
        if(dateFrom!=null&&dateTo!=null&&dateFrom.isAfter(dateTo))throw bad("FILTER_INVALID","The start date cannot be after the end date.");
        if(reviewedDateFrom!=null&&reviewedDateTo!=null&&reviewedDateFrom.isAfter(reviewedDateTo))throw bad("FILTER_INVALID","The review start date cannot be after the review end date.");
        org.springframework.data.jpa.domain.Specification<KidsChampSubmissionEntity> filter=(root,query,builder)->builder.isNull(root.get("deletedAt"));
        if(search!=null&&!search.isBlank()){String value="%"+escapeLike(search.trim().toLowerCase(Locale.ROOT))+"%";filter=filter.and((root,query,builder)->builder.or(builder.like(builder.lower(root.get("childName")),value,'!'),builder.like(builder.lower(root.get("trackingCode")),value,'!')));}
        if(location!=null&&!location.isBlank()&&!"All".equalsIgnoreCase(location)){String value="%"+escapeLike(location.trim().toLowerCase(Locale.ROOT))+"%";filter=filter.and((root,query,builder)->builder.like(builder.lower(root.get("hometown")),value,'!'));}
        if(category!=null&&!category.isBlank()&&!"All".equalsIgnoreCase(category))filter=filter.and((root,query,builder)->builder.equal(root.get("category"),category.trim()));
        if(minAge!=null)filter=filter.and((root,query,builder)->builder.greaterThanOrEqualTo(root.get("ageAtSubmission"),minAge));
        if(maxAge!=null)filter=filter.and((root,query,builder)->builder.lessThanOrEqualTo(root.get("ageAtSubmission"),maxAge));
        if(dateFrom!=null){Instant from=dateFrom.atStartOfDay(ZoneId.of("Asia/Colombo")).toInstant();filter=filter.and((root,query,builder)->builder.greaterThanOrEqualTo(root.get("submittedAt"),from));}
        if(dateTo!=null){Instant until=dateTo.plusDays(1).atStartOfDay(ZoneId.of("Asia/Colombo")).toInstant();filter=filter.and((root,query,builder)->builder.lessThan(root.get("submittedAt"),until));}
        if(reviewedDateFrom!=null){Instant from=reviewedDateFrom.atStartOfDay(ZoneId.of("Asia/Colombo")).toInstant();filter=filter.and((root,query,builder)->builder.greaterThanOrEqualTo(root.get("reviewedAt"),from));}
        if(reviewedDateTo!=null){Instant until=reviewedDateTo.plusDays(1).atStartOfDay(ZoneId.of("Asia/Colombo")).toInstant();filter=filter.and((root,query,builder)->builder.lessThan(root.get("reviewedAt"),until));}
        if("Approved".equalsIgnoreCase(approval))filter=filter.and((root,query,builder)->builder.equal(root.get("reviewStatus"),ReviewStatus.APPROVED));
        else if("New".equalsIgnoreCase(approval))filter=filter.and((root,query,builder)->builder.equal(root.get("reviewStatus"),ReviewStatus.SUBMITTED));
        else if("Waiting".equalsIgnoreCase(approval))filter=filter.and((root,query,builder)->builder.or(builder.equal(root.get("reviewStatus"),ReviewStatus.SUBMITTED),builder.equal(root.get("reviewStatus"),ReviewStatus.UNDER_REVIEW)));
        else if("Not approved".equalsIgnoreCase(approval))filter=filter.and((root,query,builder)->builder.notEqual(root.get("reviewStatus"),ReviewStatus.APPROVED));
        var result=submissions.findAll(filter,org.springframework.data.domain.PageRequest.of(page,size,org.springframework.data.domain.Sort.by(org.springframework.data.domain.Sort.Direction.DESC,"submittedAt")));
        return new SubmissionPageResponse(result.getContent().stream().map(KidsChampAdminSubmissionResponse::from).toList(),result.getNumber(),result.getSize(),result.getTotalElements(),result.getTotalPages());
    }
    private static String escapeLike(String value){return value.replace("!","!!").replace("%","!%").replace("_","!_");}

    @Transactional(readOnly=true)
    public List<GuestResponse> guests(){return guests.findAllByOrderByLastSubmittedAtDesc().stream().filter(g->g.getDeletedAt()==null).map(g->new GuestResponse(
        g.getPublicId(),g.getParentName(),g.getPhoneE164(),g.getEmail(),g.getCountryCode(),g.getProvince(),
        g.getHometown(),g.getSubmissionCount(),g.getFirstSubmittedAt(),g.getLastSubmittedAt())).toList();}

    @Transactional public GuestResponse updateGuest(UUID actorId,UUID id,String name,String email,String phone){
        KidsChampGuestContactEntity guest=guests.findByPublicId(id).orElseThrow(()->bad("GUEST_NOT_FOUND","Guest account was not found."));
        if(guest.getDeletedAt()!=null) throw bad("GUEST_DELETED","Restore this guest account before editing it.");
        String before=guest.getParentName()+" | "+guest.getEmail()+" | "+guest.getPhoneE164();
        if(name!=null&&!name.isBlank()){
            String cleanName=name.trim();
            if(cleanName.length()>120) throw bad("GUEST_NAME_TOO_LONG","Parent or guardian name must be 120 characters or fewer.");
            guest.setParentName(cleanName);
        }
        if(email!=null){
            String cleanEmail=email.trim().toLowerCase(Locale.ROOT);
            if(cleanEmail.isEmpty()){
                guest.setEmail(null);
            }else{
                if(cleanEmail.length()>254||!cleanEmail.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$")) throw bad("GUEST_EMAIL_INVALID","Enter a valid email address.");
                guest.setEmail(cleanEmail);
            }
        }
        if(phone!=null&&!phone.isBlank()){
            String cleanPhone=phone.trim();
            if(cleanPhone.length()>20||cleanPhone.replaceAll("\\D","").length()<7) throw bad("GUEST_PHONE_INVALID","Enter a valid mobile number (up to 20 characters).");
            guest.setPhoneE164(cleanPhone);
        }
        audit(user(actorId),"GUEST_ACCOUNT_UPDATED","GUEST",id,"Before: "+before+". After: "+guest.getParentName()+" | "+guest.getEmail()+" | "+guest.getPhoneE164());return guestResponse(guest);
    }
    @Transactional public GuestResponse deleteGuest(UUID actorId,UUID id,String reason){KidsChampGuestContactEntity guest=guests.findByPublicId(id).orElseThrow(()->bad("GUEST_NOT_FOUND","Guest account was not found."));guest.setDeletedAt(Instant.now());audit(user(actorId),"GUEST_ACCOUNT_SOFT_DELETED","GUEST",id,"Deleted "+guest.getParentName()+". Reason: "+(reason==null?"No reason provided.":reason));return guestResponse(guest);}
    @Transactional public GuestResponse restoreGuest(UUID actorId,UUID id){KidsChampGuestContactEntity guest=guests.findByPublicId(id).orElseThrow(()->bad("GUEST_NOT_FOUND","Guest account was not found."));guest.setDeletedAt(null);audit(user(actorId),"GUEST_ACCOUNT_RESTORED","GUEST",id,"Restored "+guest.getParentName());return guestResponse(guest);}
    private GuestResponse guestResponse(KidsChampGuestContactEntity g){return new GuestResponse(g.getPublicId(),g.getParentName(),g.getPhoneE164(),g.getEmail(),g.getCountryCode(),g.getProvince(),g.getHometown(),g.getSubmissionCount(),g.getFirstSubmittedAt(),g.getLastSubmittedAt());}

    @Transactional(readOnly=true)
    public List<DuplicateGuestResponse> duplicateGuests(){
        return duplicateGuests(duplicateAnalysis());
    }

    @Transactional(readOnly=true)
    public List<DuplicateGuestResponse> registeredGuestMatches(){
        return registeredGuestMatches(duplicateAnalysis());
    }

    @Transactional(readOnly=true)
    public List<DuplicateGuestResponse> duplicateMatches(){
        DuplicateAnalysis analysis=duplicateAnalysis();
        List<DuplicateGuestResponse> result=new ArrayList<>();
        result.addAll(registeredGuestMatches(analysis));
        result.addAll(duplicateGuests(analysis));
        return result;
    }

    private List<DuplicateGuestResponse> duplicateGuests(DuplicateAnalysis analysis){
        List<KidsChampGuestParticipantEntity> values=analysis.guests();
        List<DuplicateGuestResponse> result=new ArrayList<>();
        for(int i=0;i<values.size();i++) for(int j=i+1;j<values.size();j++){
            var a=values.get(i);var b=values.get(j);UUID first=first(a.getPublicId(),b.getPublicId()),second=second(a.getPublicId(),b.getPublicId());
            if(analysis.ignoredPairs().contains(pairKey(first,second))) continue;
            var aContact=a.getContact();var bContact=b.getContact();
            List<String> reasons=new ArrayList<>();
            boolean sameChild=KidsChampGuestParticipantEntity.normalize(a.getChildName()).equals(KidsChampGuestParticipantEntity.normalize(b.getChildName()));
            boolean sameDob=a.getDateOfBirth().equals(b.getDateOfBirth());
            if(sameChild)reasons.add("Same child name");if(sameDob)reasons.add("Same date of birth");
            if(same(aContact.getPhoneE164(),bContact.getPhoneE164())) reasons.add("Same guardian mobile number");
            else if(phoneTail(aContact.getPhoneE164()).equals(phoneTail(bContact.getPhoneE164()))) reasons.add("Same final 7 mobile digits");
            if(aContact.getEmail()!=null&&same(aContact.getEmail(),bContact.getEmail())) reasons.add("Same guardian email address");
            if(same(aContact.getParentName(),bContact.getParentName())) reasons.add("Same parent or guardian name");
            if(same(a.getHometown(),b.getHometown())) reasons.add("Same hometown");
            if(same(a.getProvince(),b.getProvince())) reasons.add("Same province");
            boolean contactMatch=reasons.stream().anyMatch(r->r.contains("mobile")||r.contains("email"));
            boolean strong=sameChild&&(sameDob||contactMatch);
            if(strong) result.add(new DuplicateGuestResponse(a.getPublicId(),b.getPublicId(),a.getChildName(),b.getChildName(),"Guest","Guest",
                aContact.getParentName(),bContact.getParentName(),aContact.getPhoneE164(),bContact.getPhoneE164(),a.getHometown(),b.getHometown(),
                a.getDateOfBirth(),b.getDateOfBirth(),analysis.guestCounts().getOrDefault(a.getPublicId(),0),analysis.guestCounts().getOrDefault(b.getPublicId(),0),reasons,"GUEST_GUEST"));
        }
        return result;
    }

    private List<DuplicateGuestResponse> registeredGuestMatches(DuplicateAnalysis analysis){
        List<DuplicateGuestResponse> result=new ArrayList<>();
        for(var guest:analysis.guests()) for(var accountEntry:analysis.registered().values()){
            UUID childId=accountEntry.getChildProfile().getPublicId(),guestId=guest.getPublicId();var contact=guest.getContact();
            UUID first=first(childId,guestId),second=second(childId,guestId);
            if(analysis.ignoredPairs().contains(pairKey(first,second))) continue;
            List<String> reasons=new ArrayList<>();
            boolean sameChild=KidsChampGuestParticipantEntity.normalize(guest.getChildName()).equals(KidsChampGuestParticipantEntity.normalize(accountEntry.getChildProfile().getFullName()));
            boolean sameDob=guest.getDateOfBirth().equals(accountEntry.getChildProfile().getDateOfBirth());
            if(sameChild)reasons.add("Same child name");if(sameDob)reasons.add("Same date of birth");
            if(same(contact.getPhoneE164(),accountEntry.getUser().getPhoneE164())) reasons.add("Same account mobile number");
            else if(phoneTail(contact.getPhoneE164()).equals(phoneTail(accountEntry.getUser().getPhoneE164()))) reasons.add("Same final 7 mobile digits");
            if(contact.getEmail()!=null&&same(contact.getEmail(),accountEntry.getUser().getEmail())) reasons.add("Same account email address");
            if(same(contact.getParentName(),accountEntry.getUser().getAccountHolderName())) reasons.add("Same parent or account-holder name");
            if(same(guest.getHometown(),accountEntry.getChildProfile().getHometown())) reasons.add("Same hometown");
            if(same(guest.getProvince(),accountEntry.getChildProfile().getProvince())) reasons.add("Same province");
            boolean contactMatch=reasons.stream().anyMatch(r->r.contains("mobile")||r.contains("email"));
            boolean strong=sameChild&&(sameDob||contactMatch);
            if(strong){
                int registeredCount=analysis.registeredCounts().getOrDefault(childId,0);
                result.add(new DuplicateGuestResponse(childId,guestId,accountEntry.getChildProfile().getFullName(),guest.getChildName(),"Registered","Guest",
                    accountEntry.getUser().getAccountHolderName(),contact.getParentName(),accountEntry.getUser().getPhoneE164(),contact.getPhoneE164(),
                    accountEntry.getChildProfile().getHometown(),guest.getHometown(),accountEntry.getChildProfile().getDateOfBirth(),guest.getDateOfBirth(),
                    registeredCount,analysis.guestCounts().getOrDefault(guestId,0),reasons,"REGISTERED_GUEST"));
            }
        }
        return result;
    }

    @Transactional
    public ParticipantMergeResponse mergeGuestIntoRegistered(UUID actorId,UUID childId,UUID guestId,String action,String reason,List<String> matchingReasons){
        requireMergeReason(reason);
        lockedSettings();
        UserEntity actor=user(actorId);
        var registered=submissions.findFirstByChildProfilePublicIdAndDeletedAtIsNullOrderBySubmittedAtDesc(childId)
            .orElseThrow(()->bad("REGISTERED_PARTICIPANT_NOT_FOUND","The registered child profile was not found."));
        var guest=guestParticipants.findLockedByPublicId(guestId).orElseThrow(()->bad("GUEST_PARTICIPANT_NOT_FOUND","The guest participant was not found."));
        if(guest.getMergedAt()!=null)throw bad("PARTICIPANT_ALREADY_MERGED","This participant has already been merged.");
        var moved=submissions.findAllByGuestParticipantPublicIdForUpdate(guestId);
        if(moved.stream().anyMatch(item->item.getLastParticipantMerge()!=null))throw bad("MERGE_UNDO_DEPENDENCY","Undo earlier merges into this participant before moving it again.");
        KidsChampParticipantMergeEntity merge=new KidsChampParticipantMergeEntity();merge.create(guest,childId,"REGISTERED",reason.trim(),matchingReasons,moved.size(),actor);participantMerges.save(merge);
        moved.forEach(item->item.mergeIntoRegistered(registered.getUser(),registered.getChildProfile(),merge));guest.markMerged(childId,"REGISTERED",actor,reason.trim());
        audit(actor,action,"CHILD_PROFILE",childId,"Source "+guestId+" merged into registered child. Submissions moved: "+moved.size()+". Reason: "+reason.trim());
        return mergeResponse(merge);
    }

    @Transactional
    public ParticipantMergeResponse mergeGuests(UUID actorId,UUID targetId,UUID sourceId,String reason,List<String> matchingReasons){
        return combineGuests(actorId,targetId,sourceId,"GUEST_RECORDS_MERGED",reason,matchingReasons);
    }

    @Transactional
    public ParticipantMergeResponse deleteDuplicateGuest(UUID actorId,UUID keepId,UUID duplicateId,String reason,List<String> matchingReasons){
        return combineGuests(actorId,keepId,duplicateId,"DUPLICATE_GUEST_MERGED",reason,matchingReasons);
    }

    private ParticipantMergeResponse combineGuests(UUID actorId,UUID targetId,UUID sourceId,String action,String reason,List<String> matchingReasons){
        if(targetId.equals(sourceId)) throw bad("MERGE_TARGET_INVALID","Choose two different guest records.");
        requireMergeReason(reason);
        lockedSettings();
        UserEntity actor=user(actorId);
        var target=guestParticipants.findLockedByPublicId(targetId).orElseThrow(()->bad("GUEST_PARTICIPANT_NOT_FOUND","The destination participant was not found."));
        var source=guestParticipants.findLockedByPublicId(sourceId).orElseThrow(()->bad("GUEST_PARTICIPANT_NOT_FOUND","The source participant was not found."));
        if(target.getMergedAt()!=null||source.getMergedAt()!=null)throw bad("PARTICIPANT_ALREADY_MERGED","A selected participant has already been merged.");
        var moved=submissions.findAllByGuestParticipantPublicIdForUpdate(sourceId);
        if(moved.stream().anyMatch(item->item.getLastParticipantMerge()!=null))throw bad("MERGE_UNDO_DEPENDENCY","Undo earlier merges into this participant before moving it again.");
        KidsChampParticipantMergeEntity merge=new KidsChampParticipantMergeEntity();merge.create(source,targetId,"GUEST",reason.trim(),matchingReasons,moved.size(),actor);participantMerges.save(merge);
        moved.forEach(item->item.mergeIntoGuest(target,merge));source.markMerged(targetId,"GUEST",actor,reason.trim());
        audit(actor,action,"GUEST_PARTICIPANT",targetId,"Source "+sourceId+" merged into destination. Submissions moved: "+moved.size()+". Reason: "+reason.trim());
        return mergeResponse(merge);
    }

    @Transactional
    public void ignoreGuestMatch(UUID actorId,UUID firstId,UUID secondId){
        if(firstId==null||secondId==null||firstId.equals(secondId)) throw bad("MERGE_TARGET_INVALID","Choose two different guest records.");
        UUID first=first(firstId,secondId),second=second(firstId,secondId);
        if(!ignoredGuestMatches.existsByFirstGuestIdAndSecondGuestId(first,second)){
            var ignored=new KidsChampIgnoredGuestMatchEntity();ignored.setPair(first,second);ignored.setIgnoredBy(user(actorId));ignoredGuestMatches.save(ignored);
        }
        audit(user(actorId),"GUEST_MATCH_IGNORED","GUEST",first,"Ignored possible match with "+second);
    }

    @Transactional(readOnly=true)
    public List<ParticipantResponse> participants(){
        return participantsFrom(submissions.findAllByDeletedAtIsNullOrderBySubmittedAtDesc());
    }

    private List<ParticipantResponse> participantsFrom(List<KidsChampSubmissionEntity> activeSubmissions){
        Map<UUID,String> preferences=whatsappPreferences.findAll().stream().collect(java.util.stream.Collectors.toMap(KidsChampWhatsAppPreferenceEntity::getParticipantReference,KidsChampWhatsAppPreferenceEntity::getStatus));
        Map<String,List<KidsChampSubmissionEntity>> grouped=activeSubmissions.stream()
            .collect(java.util.stream.Collectors.groupingBy(item->item.getUser()!=null
                ? "registered:"+item.getChildProfile().getPublicId()
                : "guest:"+item.getGuestParticipant().getPublicId(),LinkedHashMap::new,java.util.stream.Collectors.toList()));
        return grouped.values().stream().map(items->{
            KidsChampSubmissionEntity latest=items.getFirst();
            long approved=items.stream().filter(i->i.getReviewStatus()==ReviewStatus.APPROVED).count();
            long telecasted=items.stream().filter(i->i.getTelecastStatus()==TelecastStatus.TELECASTED).count();
            boolean registered=latest.getUser()!=null;var guest=latest.getGuestParticipant();
            Instant fallback=registered?Instant.now():(guest.getCreatedAt()==null?Instant.now():guest.getCreatedAt());
            Instant first=items.stream().map(KidsChampSubmissionEntity::getSubmittedAt).filter(Objects::nonNull).min(Comparator.naturalOrder()).orElse(fallback);
            Instant last=items.stream().map(KidsChampSubmissionEntity::getSubmittedAt).filter(Objects::nonNull).max(Comparator.naturalOrder()).orElse(first);
            UUID id=registered?latest.getChildProfile().getPublicId():guest.getPublicId();
            boolean historicalConsent=items.stream().anyMatch(i->i.getWhatsappConsentAt()!=null);
            LocalDate dob=registered?latest.getChildProfile().getDateOfBirth():guest.getDateOfBirth();
            String name=registered?latest.getChildProfile().getFullName():guest.getChildName();
            String hometown=registered?latest.getChildProfile().getHometown():guest.getHometown();
            String phone=registered?latest.getUser().getPhoneE164():guest.getContact().getPhoneE164();
            String preference=preferences.getOrDefault(id,historicalConsent?"OPTED_IN":"UNKNOWN");
            return new ParticipantResponse(id,name,Period.between(dob,LocalDate.now()).getYears(),dob,registered?"Registered":"Guest",
                hometown,phone,!registered,items.size(),approved,telecasted,first,last,"OPTED_IN".equals(preference),preference);
        }).toList();
    }

    @Transactional
    public ParticipantResponse updateParticipant(UUID actorId,UUID participantId,String name,LocalDate dateOfBirth,String hometown,String phone){
        requireParticipantFields(name,dateOfBirth,hometown);
        lockedSettings();
        UserEntity actor=user(actorId);
        Optional<KidsChampGuestParticipantEntity> guestMatch=guestParticipants.findLockedByPublicId(participantId);
        if(guestMatch.isPresent()){
            KidsChampGuestParticipantEntity guest=guestMatch.get();
            if(guest.getMergedAt()!=null)throw bad("PARTICIPANT_ALREADY_MERGED","Undo this merge before editing the source participant.");
            String normalizedPhone=phone==null?guest.getContact().getPhoneE164():validGuestPhone(phone);
            guests.findByPhoneE164(normalizedPhone).filter(existing->!existing.getId().equals(guest.getContact().getId()))
                .ifPresent(existing->{throw bad("PHONE_ALREADY_USED","That mobile number belongs to another guardian record. Merge the records instead of overwriting it.");});
            guest.setChildName(name.trim());guest.setDateOfBirth(dateOfBirth);guest.setHometown(hometown.trim());guest.getContact().setPhoneE164(normalizedPhone);
            audit(actor,"PARTICIPANT_UPDATED","GUEST_PARTICIPANT",participantId,"Updated guest child name, birth date, hometown, and guardian mobile number.");
        }else{
            ChildProfileEntity child=children.findByPublicIdAndDeletedAtIsNull(participantId)
                .orElseThrow(()->bad("PARTICIPANT_NOT_FOUND","The participant was not found."));
            child.setFullName(name.trim());child.setDateOfBirth(dateOfBirth);child.setHometown(hometown.trim());
            audit(actor,"PARTICIPANT_UPDATED","CHILD_PROFILE",participantId,"Updated registered child name, birth date, and hometown.");
        }
        return participants().stream().filter(item->item.id().equals(participantId)).findFirst()
            .orElseThrow(()->bad("PARTICIPANT_NOT_FOUND","The participant has no active Kids Champ submissions."));
    }

    private ParticipantResponse participantResponse(List<KidsChampSubmissionEntity> items){
        KidsChampSubmissionEntity latest=items.getFirst();
        long approved=items.stream().filter(i->i.getReviewStatus()==ReviewStatus.APPROVED).count();
        long telecasted=items.stream().filter(i->i.getTelecastStatus()==TelecastStatus.TELECASTED).count();
        Instant first=items.stream().map(KidsChampSubmissionEntity::getSubmittedAt).min(Comparator.naturalOrder()).orElse(latest.getSubmittedAt());
        UUID id=participantId(latest); boolean registered=latest.getChildProfile()!=null;
        String name; LocalDate dateOfBirth; String location; String phone;
        if(registered){var child=latest.getChildProfile();name=child.getFullName();dateOfBirth=child.getDateOfBirth();location=child.getHometown();phone=latest.getUser().getPhoneE164();}
        else {var guest=latest.getGuestParticipant();if(guest==null)throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR,"PARTICIPANT_DATA_INVALID","Guest participant data is incomplete.");name=guest.getChildName();dateOfBirth=guest.getDateOfBirth();location=guest.getHometown();phone=guest.getGuestContact().getPhoneE164();}
        boolean historicalConsent=items.stream().anyMatch(i->i.getWhatsappConsentAt()!=null);
        String consentStatus=whatsappPreferences.findById(id).map(KidsChampWhatsAppPreferenceEntity::getStatus).orElse(historicalConsent?"OPTED_IN":"UNKNOWN");
        return new ParticipantResponse(id,name,(int)ChronoUnit.YEARS.between(dateOfBirth,LocalDate.now(ZoneId.of("Asia/Colombo"))),dateOfBirth,registered?"Registered":"Guest",
            location,phone,!registered,items.size(),approved,telecasted,first,latest.getSubmittedAt(),"OPTED_IN".equals(consentStatus),consentStatus);
    }

    private UUID participantId(KidsChampSubmissionEntity item){return item.getChildProfile()!=null?item.getChildProfile().getPublicId():guestParticipantId(item);}
    private UUID guestParticipantId(KidsChampSubmissionEntity item){if(item.getGuestParticipant()==null)throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR,"PARTICIPANT_DATA_INVALID","Guest participant data is incomplete.");return item.getGuestParticipant().getPublicId();}
    private static String normalizeWhatsAppPhone(String value){String digits=value==null?"":value.replaceAll("[^0-9]","");return digits.startsWith("0")?"94"+digits.substring(1):digits;}
    private String requiredParticipantText(String value,String code,String message){if(value==null||value.trim().isBlank())throw bad(code,message);String cleaned=value.trim().replaceAll("\\s+"," ");if(cleaned.length()>120)throw bad("PARTICIPANT_VALUE_TOO_LONG","Names and hometowns must be 120 characters or fewer.");return cleaned;}
    private String validGuestPhone(String value){String input=value==null?"":value.trim();if(!input.matches("^[0-9+()\\-\\s]+$")||input.indexOf('+')>0)throw bad("PHONE_INVALID","Enter a phone number using 7 to 19 digits. Local or international format is accepted.");String digits=input.replaceAll("\\D","");if(digits.length()<7||digits.length()>19)throw bad("PHONE_INVALID","Enter a phone number using 7 to 19 digits. Local or international format is accepted.");return input.startsWith("+")?"+"+digits:digits;}

    @Transactional(readOnly=true)
    public List<ParticipantMergeResponse> participantMergeHistory(){
        List<KidsChampParticipantMergeEntity> merges = participantMerges.findAllByOrderByMergedAtDesc();
        if (merges.isEmpty()) return List.of();
        Set<UUID> registeredTargetIds = new HashSet<>();
        Set<UUID> guestTargetIds = new HashSet<>();
        for (KidsChampParticipantMergeEntity merge : merges) {
            if ("REGISTERED".equals(merge.getTargetType())) registeredTargetIds.add(merge.getTargetReference());
            else guestTargetIds.add(merge.getTargetReference());
        }
        Map<UUID, String> registeredNames = registeredTargetIds.isEmpty() ? Map.of()
            : children.findAllByPublicIdInAndDeletedAtIsNull(registeredTargetIds).stream()
                .collect(java.util.stream.Collectors.toMap(ChildProfileEntity::getPublicId, ChildProfileEntity::getFullName, (a, b) -> a));
        Map<UUID, String> guestNames = guestTargetIds.isEmpty() ? Map.of()
            : guestParticipants.findAllByPublicIdIn(guestTargetIds).stream()
                .collect(java.util.stream.Collectors.toMap(KidsChampGuestParticipantEntity::getPublicId, KidsChampGuestParticipantEntity::getChildName, (a, b) -> a));
        return merges.stream()
            .map(merge -> {
                String targetName = "REGISTERED".equals(merge.getTargetType())
                    ? registeredNames.getOrDefault(merge.getTargetReference(), "Deleted registered profile")
                    : guestNames.getOrDefault(merge.getTargetReference(), "Deleted guest participant");
                return mergeResponse(merge, targetName);
            })
            .toList();
    }

    @Transactional
    public ParticipantMergeResponse undoParticipantMerge(UUID actorId,UUID mergeId,String reason){
        requireMergeReason(reason);
        lockedSettings();
        UserEntity actor=user(actorId);
        KidsChampParticipantMergeEntity merge=participantMerges.findLockedByPublicId(mergeId)
            .orElseThrow(()->bad("PARTICIPANT_MERGE_NOT_FOUND","The participant merge record was not found."));
        if(merge.getUndoneAt()!=null)throw bad("PARTICIPANT_MERGE_ALREADY_UNDONE","This merge has already been undone.");
        KidsChampGuestParticipantEntity source=guestParticipants.findLockedByPublicId(merge.getSource().getPublicId())
            .orElseThrow(()->bad("GUEST_PARTICIPANT_NOT_FOUND","The source participant was not found."));
        List<KidsChampSubmissionEntity> moved=submissions.findAllByLastParticipantMergePublicIdForUpdate(mergeId);
        if(moved.size()!=merge.getMovedSubmissionCount())throw bad("MERGE_UNDO_DEPENDENCY","Undo later merges first; the complete original submission set is not available.");
        moved.forEach(item->item.restoreGuest(source));source.undoMerge();merge.undo(actor,reason.trim());
        audit(actor,"PARTICIPANT_MERGE_UNDONE","GUEST_PARTICIPANT",source.getPublicId(),"Restored "+moved.size()+" submissions. Reason: "+reason.trim());
        return mergeResponse(merge);
    }

    private void requireParticipantFields(String name,LocalDate dateOfBirth,String hometown){
        if(name==null||name.isBlank()||name.trim().length()>120)throw bad("PARTICIPANT_NAME_INVALID","Enter a participant name up to 120 characters.");
        if(dateOfBirth==null||dateOfBirth.isAfter(LocalDate.now())||Period.between(dateOfBirth,LocalDate.now()).getYears()>17)
            throw bad("PARTICIPANT_AGE_INVALID","Kids Champ participants must be under 18 years old.");
        if(hometown==null||hometown.isBlank()||hometown.trim().length()>120)throw bad("PARTICIPANT_HOMETOWN_INVALID","Enter a hometown up to 120 characters.");
    }

    private void requireMergeReason(String reason){if(reason==null||reason.isBlank()||reason.trim().length()>600)throw bad("MERGE_REASON_REQUIRED","Enter a clear merge reason up to 600 characters.");}

    private ParticipantMergeResponse mergeResponse(KidsChampParticipantMergeEntity merge){
        String targetName = "REGISTERED".equals(merge.getTargetType())
            ? children.findByPublicIdAndDeletedAtIsNull(merge.getTargetReference()).map(ChildProfileEntity::getFullName).orElse("Deleted registered profile")
            : guestParticipants.findByPublicId(merge.getTargetReference()).map(KidsChampGuestParticipantEntity::getChildName).orElse("Deleted guest participant");
        return mergeResponse(merge, targetName);
    }

    private ParticipantMergeResponse mergeResponse(KidsChampParticipantMergeEntity merge, String targetName){
        KidsChampGuestParticipantEntity source=merge.getSource();
        List<String> matching=merge.getMatchingReasons()==null||merge.getMatchingReasons().isBlank()?List.of():Arrays.asList(merge.getMatchingReasons().split("\\n"));
        return new ParticipantMergeResponse(merge.getPublicId(),source.getPublicId(),source.getChildName(),"Guest",merge.getTargetReference(),targetName,
            "REGISTERED".equals(merge.getTargetType())?"Registered":"Guest",merge.getReason(),matching,merge.getMovedSubmissionCount(),
            merge.getMergedBy()==null?"System":merge.getMergedBy().getAccountHolderName(),merge.getMergedAt(),merge.getUndoneAt(),
            merge.getUndoneBy()==null?null:merge.getUndoneBy().getAccountHolderName(),merge.getUndoReason());
    }

    @Transactional(readOnly=true)
    public OverviewResponse overview(){
        List<KidsChampSubmissionEntity> items=submissions.findAllByDeletedAtIsNullOrderBySubmittedAtDesc();
        LocalDate today=LocalDate.now(ZoneId.of("Asia/Colombo"));
        long newToday=items.stream().filter(i->i.getSubmittedAt().atZone(ZoneId.of("Asia/Colombo")).toLocalDate().equals(today)).count();
        long pending=items.stream().filter(i->i.getReviewStatus()==ReviewStatus.SUBMITTED||i.getReviewStatus()==ReviewStatus.UNDER_REVIEW).count();
        long approved=items.stream().filter(i->i.getReviewStatus()==ReviewStatus.APPROVED).count();
        long selected=items.stream().filter(i->i.getTelecastStatus()==TelecastStatus.SELECTED||i.getTelecastStatus()==TelecastStatus.SCHEDULED).count();
        long telecasted=items.stream().filter(i->i.getTelecastStatus()==TelecastStatus.TELECASTED).count();
        long participantCount=items.stream().map(item->item.getUser()!=null?"registered:"+item.getChildProfile().getPublicId():"guest:"+item.getGuestParticipant().getPublicId()).distinct().count();
        return new OverviewResponse(items.size(),newToday,pending,approved,selected,telecasted,participantCount,
            batches.countByDeletedAtIsNull());
    }

    @Transactional(readOnly=true)
    public SettingsResponse settings(){return settings.findById((short)1).map(SettingsResponse::from)
        .orElseThrow(()->new ApiException(HttpStatus.INTERNAL_SERVER_ERROR,"SETTINGS_MISSING","Kids Champ settings are unavailable."));}

    @Transactional
    public SettingsResponse updateSettings(UUID actorId,SettingsRequest value){
        if(value==null) throw bad("SETTINGS_INVALID","Kids Champ settings payload is required.");
        if(!KidsChampStorage.supportsAllowedFileTypes(value.allowedFileTypes())) throw bad("FILE_TYPES_INVALID","Supported file types are JPG, JPEG, PNG.");
        if(value.categories()==null||value.categories().isEmpty()) throw bad("CATEGORIES_REQUIRED","Add at least one category.");
        if(value.minimumAge()<0||value.maximumAge()>17||value.minimumAge()>value.maximumAge()) throw bad("AGE_RANGE_INVALID","Use a valid age range from 0 to 17.");
        if(value.maxFileSizeMb()<1||value.maxFileSizeMb()>50||value.zipBatchSize()<1) throw bad("SETTINGS_INVALID","File size must be between 1 and 50 MB, and ZIP photo count must be at least 1.");
        if(value.dailyTelecastLimit()<1||value.campaignLimit()<1||value.frequentParticipantThreshold()<1) throw bad("SETTINGS_INVALID","Daily telecast limit, campaign limit, and frequent participant threshold must be at least 1.");
        if(value.defaultTelecastTime()==null) throw bad("SETTINGS_INVALID","Enter a valid default telecast time.");
        if(value.defaultMessage()==null||value.defaultMessage().isBlank()||value.defaultMessage().trim().length()>1000) throw bad("SETTINGS_INVALID","Default message is required and must be 1000 characters or fewer.");
        if(value.zipExpiryDays()<1||value.zipWarningDays()<0||value.zipWarningDays()>=value.zipExpiryDays()) throw bad("ZIP_RETENTION_INVALID","Use an expiry of at least 1 day and a warning period shorter than the expiry.");
        UserEntity actor=user(actorId);KidsChampSettingsEntity entity=settings.findLockedById((short)1).orElseThrow();
        boolean batchSizeChanged=entity.getZipBatchSize()!=value.zipBatchSize();
        long queuedPhotos=eligibleZipPhotoCount();
        if(batchSizeChanged&&queuedPhotos>0&&value.zipQueueCountPolicy()==null)
            throw new ApiException(HttpStatus.CONFLICT,"ZIP_QUEUE_COUNT_DECISION_REQUIRED",
                queuedPhotos+" approved photo"+(queuedPhotos==1?" is":"s are")+" already waiting. Choose whether the current queue keeps "+entity.getZipBatchSize()+" photos or uses "+value.zipBatchSize()+" photos.");
        ensureActiveZipTarget(entity);
        if(batchSizeChanged&&queuedPhotos>0&&value.zipQueueCountPolicy()==ZipQueueCountPolicy.APPLY_NEW)
            entity.replaceActiveZipTarget(value.zipBatchSize());
        if(queuedPhotos==0)entity.completeActiveZip();
        entity.update(String.join(",",value.categories()),value.maxFileSizeMb(),KidsChampStorage.ALLOWED_FILE_TYPES,value.minimumAge(),value.maximumAge(),
            value.dailyTelecastLimit(),value.defaultTelecastTime(),value.zipBatchSize(),value.zipExpiryDays(),value.zipWarningDays(),
            value.frequentParticipantThreshold(),value.requireWhatsAppConsent(),value.campaignLimit(),value.defaultMessage(),actor);
        audit(actor,"SETTINGS_UPDATED","SETTINGS",new UUID(0,1),batchSizeChanged&&queuedPhotos>0
            ? "ZIP photo count updated using "+value.zipQueueCountPolicy():"Kids Champ settings updated");
        if(queuedPhotos>0)createAutomaticZips(actor);
        return SettingsResponse.from(entity);
    }

    @Transactional(readOnly=true)
    public List<CalendarTaskResponse> calendarTasks(){return tasks.findAllByDeletedAtIsNullOrderByTaskDateAscCreatedAtAsc().stream().map(CalendarTaskResponse::from).toList();}
    @Transactional
    public CalendarTaskResponse createTask(UUID actorId,LocalDate date,String title,String details){
        if(date==null||title==null||title.isBlank()) throw bad("TASK_INVALID","Choose a date and enter a task title.");
        if(title.trim().length()>180) throw bad("TASK_TITLE_TOO_LONG","Task title must be 180 characters or fewer.");
        if(details!=null&&details.trim().length()>1000) throw bad("TASK_DETAILS_TOO_LONG","Task details must be 1000 characters or fewer.");
        UserEntity actor=user(actorId);KidsChampCalendarTaskEntity task=new KidsChampCalendarTaskEntity();
        task.create(date,title.trim(),details==null||details.isBlank()?null:details.trim(),actor);tasks.save(task);
        audit(actor,"CALENDAR_TASK_CREATED","CALENDAR_TASK",task.getPublicId(),title.trim());return CalendarTaskResponse.from(task);
    }
    @Transactional
    public CalendarTaskResponse completeTask(UUID actorId,UUID id,boolean completed){
        UserEntity actor=user(actorId);KidsChampCalendarTaskEntity task=task(id);task.setCompleted(completed);
        audit(actor,"CALENDAR_TASK_UPDATED","CALENDAR_TASK",id,completed?"Completed":"Reopened");return CalendarTaskResponse.from(task);
    }
    @Transactional
    public CalendarTaskResponse rescheduleTask(UUID actorId,UUID id,LocalDate date){
        if(date==null)throw bad("TASK_DATE_REQUIRED","Choose a new date for this task.");
        UserEntity actor=user(actorId);KidsChampCalendarTaskEntity task=task(id);task.reschedule(date);
        audit(actor,"CALENDAR_TASK_RESCHEDULED","CALENDAR_TASK",id,"Moved to "+date);return CalendarTaskResponse.from(task);
    }
    @Transactional public void deleteTask(UUID actorId,UUID id){UserEntity actor=user(actorId);KidsChampCalendarTaskEntity task=task(id);task.delete();audit(actor,"CALENDAR_TASK_DELETED","CALENDAR_TASK",id,task.getTitle());}

    @Transactional(readOnly=true)
    public List<ActivityResponse> activity(){return audits.findTop500ByOrderByCreatedAtDesc().stream().map(a->new ActivityResponse(
        a.getAction(),a.getEntityType(),a.getEntityPublicId(),a.getDetails(),a.getActor()==null?"System":a.getActor().getAccountHolderName(),a.getCreatedAt())).toList();}

    @Transactional(readOnly=true)
    public List<ActivityResponse> kidsChampActivity(){return audits.findTop500ByOrderByCreatedAtDesc().stream()
        .filter(a->a.getEntityType()!=null&&KIDS_CHAMP_ACTIVITY_TYPES.contains(a.getEntityType()))
        .map(a->new ActivityResponse(a.getAction(),a.getEntityType(),a.getEntityPublicId(),a.getDetails(),a.getActor()==null?"System":a.getActor().getAccountHolderName(),a.getCreatedAt())).toList();}

    /** Append-only audit entry for administrator-management actions. */
    @Transactional
    public void auditAdministratorAction(UUID actorId,String action,String entityType,UUID entityId,String details){
        audit(user(actorId),action,entityType,entityId!=null?entityId:new UUID(0L,0L),details);
    }

    @Transactional(readOnly=true)
    public List<GrowthResponse> growth(){
        ZoneId zone=ZoneId.of("Asia/Colombo");LocalDate today=LocalDate.now(zone);
        Instant since = today.minusDays(6).atStartOfDay(zone).toInstant();
        List<KidsChampSubmissionEntity> recent=submissions.findAllByDeletedAtIsNullAndSubmittedAtGreaterThanEqualOrderBySubmittedAtDesc(since);
        return java.util.stream.IntStream.rangeClosed(0,6).mapToObj(offset->{LocalDate date=today.minusDays(6-offset);
            List<KidsChampSubmissionEntity> day=recent.stream().filter(i->i.getSubmittedAt().atZone(zone).toLocalDate().equals(date)).toList();
            long unique=day.stream().map(i->i.getUser()!=null?"u"+i.getChildProfile().getPublicId():"g"+i.getGuestContact().getPublicId()).distinct().count();
            return new GrowthResponse(date,day.size(),unique);
        }).toList();
    }

    @Transactional
    public CampaignResponse createCampaign(UUID actorId,String channel,String template,List<UUID> participantIds){
        return createCampaign(actorId,channel,template,participantIds,null,null,null,null,"MANUAL");
    }

    @Transactional
    public CampaignResponse createCampaign(UUID actorId,String channel,String template,List<UUID> participantIds,String templateName,String languageCode,List<String> templateParameters){
        return createCampaign(actorId,channel,template,participantIds,templateName,languageCode,templateParameters,null,"MANUAL");
    }

    /** The public campaign API accepts a local template ID, never client-supplied template metadata. */
    @Transactional
    public CampaignResponse createCampaign(UUID actorId,String channel,String messageTemplate,List<UUID> participantIds,UUID templateId,List<String> templateParameters,String campaignName,String source){
        if(!"WHATSAPP".equals(channel))return createCampaign(actorId,channel,messageTemplate,participantIds,null,null,templateParameters,campaignName,source);
        if(templateId==null)throw bad("WHATSAPP_TEMPLATE_REQUIRED","Choose an enabled WhatsApp template approved by Meta.");
        KidsChampWhatsAppTemplateEntity approved=whatsappTemplates.findByPublicId(templateId).orElseThrow(()->bad("WHATSAPP_TEMPLATE_NOT_FOUND","Synchronize this WhatsApp template from Meta before using it."));
        if(approved.isDisabled()||!"APPROVED".equalsIgnoreCase(approved.getStatus()))throw bad("WHATSAPP_TEMPLATE_NOT_APPROVED","Choose an enabled WhatsApp template approved by Meta.");
        if(approved.getBody()==null||approved.getBody().isBlank())throw bad("WHATSAPP_TEMPLATE_BODY_MISSING","The selected Meta template has no message body.");
        return createCampaign(actorId,"WHATSAPP",approved.getBody(),participantIds,approved.getName(),approved.getLanguageCode(),templateParameters,campaignName,source);
    }

    @Transactional
    public CampaignResponse createCampaign(UUID actorId,String channel,String template,List<UUID> participantIds,String templateName,String languageCode,List<String> templateParameters,String campaignName,String source){
        if(!"WHATSAPP".equals(channel)) throw bad("CHANNEL_UNAVAILABLE","Email campaigns are not available yet. Choose WhatsApp.");
        if(template==null||template.isBlank()) throw bad("MESSAGE_REQUIRED","Enter a message.");
        int limit=settings().campaignLimit();if(participantIds==null||participantIds.isEmpty()||participantIds.size()>limit) throw bad("RECIPIENT_LIMIT","Select between 1 and "+limit+" participants.");
        List<KidsChampSubmissionEntity> allActive=submissions.findAllByDeletedAtIsNullOrderBySubmittedAtDesc();
        Map<UUID,ParticipantResponse> available=participantsFrom(allActive).stream().collect(java.util.stream.Collectors.toMap(ParticipantResponse::id,p->p));
        List<ParticipantResponse> selected=new LinkedHashSet<>(participantIds).stream().map(available::get).filter(Objects::nonNull).toList();
        if(selected.size()!=new HashSet<>(participantIds).size()) throw bad("PARTICIPANT_NOT_FOUND","One or more participants were not found.");
        Map<UUID,KidsChampSubmissionEntity> latestByParticipant=new HashMap<>();
        for(var submission:allActive) {
            UUID reference=submission.getChildProfile()!=null?submission.getChildProfile().getPublicId():submission.getGuestParticipant()!=null?submission.getGuestParticipant().getPublicId():null;
            if(reference!=null)latestByParticipant.putIfAbsent(reference,submission);
        }
        for(ParticipantResponse participant:selected){
            if(channel.equals("WHATSAPP")&&settings().requireWhatsAppConsent()&&!"OPTED_IN".equals(participant.whatsappConsentStatus())) throw bad("WHATSAPP_CONSENT_REQUIRED",participant.name()+" is not opted in to WhatsApp updates.");
            String destination=channel.equals("WHATSAPP")?participant.phone():Optional.ofNullable(latestByParticipant.get(participant.id())).map(KidsChampSubmissionEntity::getEmail).orElseGet(()->submissionContactEmail(participant.id()));
            if(destination==null||destination.isBlank()) throw bad("DESTINATION_MISSING",participant.name()+" has no eligible "+channel.toLowerCase(Locale.ROOT)+" destination.");
        }
        if("WHATSAPP".equals(channel)&&templateName!=null&&!templateName.isBlank()){
            KidsChampWhatsAppTemplateEntity approved=whatsappTemplates.findByNameAndLanguageCode(templateName,languageCode).orElseThrow(()->bad("WHATSAPP_TEMPLATE_NOT_FOUND","Synchronize this WhatsApp template from Meta before using it."));
            if(approved.isDisabled()||!"APPROVED".equalsIgnoreCase(approved.getStatus()))throw bad("WHATSAPP_TEMPLATE_NOT_APPROVED","Choose an enabled WhatsApp template approved by Meta.");
            int expected=approved.getVariables().size(),actual=templateParameters==null?0:templateParameters.size();
            if(expected!=actual)throw bad("WHATSAPP_TEMPLATE_PARAMETERS","The selected template expects "+expected+" parameters but received "+actual+".");
        }
        String safeCampaignName=campaignName==null?null:truncate(campaignName.trim(),160);
        String safeSource=source==null?"MANUAL":truncate(source.trim(),40);
        UserEntity actor=user(actorId);KidsChampMessageCampaignEntity campaign=new KidsChampMessageCampaignEntity();
        campaign.create(channel,truncate(template.trim(),1000),selected.size(),actor,safeCampaignName,safeSource,templateName,languageCode);campaigns.save(campaign);
        for(ParticipantResponse participant:selected){
            KidsChampSubmissionEntity latestSub=latestByParticipant.get(participant.id());
            String destination=channel.equals("WHATSAPP")?participant.phone():Optional.ofNullable(latestSub).map(KidsChampSubmissionEntity::getEmail).orElseGet(()->submissionContactEmail(participant.id()));
            String trackingCode=Optional.ofNullable(latestSub).map(KidsChampSubmissionEntity::getTrackingCode).orElse("");
            String telecastDate=Optional.ofNullable(latestSub).map(KidsChampSubmissionEntity::getBatch).map(KidsChampBatchEntity::getTelecastDate).map(LocalDate::toString).orElse("");
            String rendered=truncate(personalizeCampaignValue(template,participant,trackingCode,telecastDate),1200);
            List<String> personalizedParameters=templateParameters==null?null:templateParameters.stream().map(value->personalizeCampaignValue(value,participant,trackingCode,telecastDate)).toList();
            KidsChampMessageRecipientEntity recipient=new KidsChampMessageRecipientEntity();recipient.create(campaign,participant.id(),participant.name(),destination,rendered,templateName,languageCode,personalizedParameters);messageRecipients.save(recipient);
            whatsappCampaignStatus.event(recipient,"QUEUED","queued","Queued by "+actor.getAccountHolderName());
        }
        audit(actor,"MESSAGE_CAMPAIGN_QUEUED","CAMPAIGN",campaign.getPublicId(),channel+" recipients: "+selected.size());return campaignResponse(campaign);
    }
    private String personalizeCampaignValue(String value,ParticipantResponse participant,String trackingCode,String telecastDate){
        String safeValue=value==null?"":value;
        return safeValue
            .replace("{name}",Objects.toString(participant.name(),""))
            .replace("{reference}",participant.id().toString())
            .replace("{trackingCode}",Objects.toString(trackingCode,""))
            .replace("{homeTown}",Objects.toString(participant.location(),""))
            .replace("{telecastDate}",Objects.toString(telecastDate,""));
    }
    private static String truncate(String value,int maxLength){
        if(value==null||value.length()<=maxLength) return value;
        return value.substring(0,maxLength);
    }
    @Transactional(readOnly=true) public List<CampaignResponse> campaigns(){
        List<KidsChampMessageCampaignEntity> all = campaigns.findAllByOrderByCreatedAtDesc();
        if (all.isEmpty()) return List.of();
        Map<UUID, KidsChampWhatsAppCampaignStatus.Counts> countsById = whatsappCampaignStatus.countsForCampaigns(all);
        return all.stream().map(c -> campaignResponse(c, countsById.get(c.getPublicId()))).toList();
    }
    @Transactional(readOnly=true) public List<MessageRecipientResponse> campaignRecipients(UUID campaignId){return messageRecipients.findAllByCampaignPublicIdOrderByIdAsc(campaignId).stream().map(MessageRecipientResponse::from).toList();}
    @Transactional(readOnly=true) public List<DeliveryEventResponse> recipientEvents(Long recipientId){if(!messageRecipients.existsById(recipientId))throw bad("RECIPIENT_NOT_FOUND","Message recipient not found.");return deliveryEvents.findAllByRecipientIdOrderByOccurredAtAscIdAsc(recipientId).stream().map(DeliveryEventResponse::from).toList();}
    @Transactional public void retryRecipients(UUID actorId,List<Long> ids){messageRecipientAction(actorId,ids,"retry");}
    @Transactional public void ignoreRecipients(UUID actorId,List<Long> ids){messageRecipientAction(actorId,ids,"ignore");}
    @Transactional public void deleteRecipients(UUID actorId,List<Long> ids){messageRecipientAction(actorId,ids,"delete");}
    private void messageRecipientAction(UUID actorId,List<Long> ids,String action){
        if(ids==null||ids.isEmpty()||ids.size()>500)throw bad("RECIPIENT_SELECTION_INVALID","Select between 1 and 500 failed messages.");
        UserEntity actor=user(actorId);Set<KidsChampMessageCampaignEntity> changed=new HashSet<>();
        for(Long id:new LinkedHashSet<>(ids)){
            if(id==null) throw bad("RECIPIENT_SELECTION_INVALID","Recipient IDs must not be blank.");
            KidsChampMessageRecipientEntity recipient=messageRecipients.findById(id).orElseThrow(()->bad("RECIPIENT_NOT_FOUND","Message recipient not found."));
            try {if("retry".equals(action))recipient.retry();else if("ignore".equals(action))recipient.skip();else recipient.delete();}
            catch(IllegalStateException error){throw bad("WHATSAPP_RECIPIENT_ACTION_INVALID",error.getMessage());}
            changed.add(recipient.getCampaign());whatsappCampaignStatus.event(recipient,recipient.getStatus(),action,actor.getAccountHolderName());
            audit(actor,"retry".equals(action)?"WHATSAPP_RETRY_QUEUED":"ignore".equals(action)?"WHATSAPP_RETRY_IGNORED":"WHATSAPP_RECIPIENT_DELETED","MESSAGE_RECIPIENT",recipient.getCampaign().getPublicId(),recipient.getParticipantName());
        }
        changed.forEach(whatsappCampaignStatus::recalculate);
    }

    @Transactional public WhatsAppPreferenceResponse updateWhatsAppPreference(UUID actorId,UUID participantId,String status,String reason){
        if(!Set.of("UNKNOWN","OPTED_IN","OPTED_OUT").contains(status))throw bad("WHATSAPP_PREFERENCE_INVALID","Choose unknown, opted in, or opted out.");
        if("OPTED_OUT".equals(status)&&(reason==null||reason.isBlank()))throw bad("WHATSAPP_OPT_OUT_REASON_REQUIRED","Record why this contact opted out.");
        if(reason!=null&&reason.trim().length()>300)throw bad("WHATSAPP_REASON_TOO_LONG","Reason must be 300 characters or fewer.");
        if(participants().stream().noneMatch(value->value.id().equals(participantId)))throw bad("PARTICIPANT_NOT_FOUND","Participant was not found.");
        UserEntity actor=user(actorId);KidsChampWhatsAppPreferenceEntity value=whatsappPreferences.findById(participantId).orElseGet(()->new KidsChampWhatsAppPreferenceEntity(participantId));
        value.update(status,"ADMIN",reason==null?null:reason.trim(),actor);whatsappPreferences.save(value);
        audit(actor,"WHATSAPP_PREFERENCE_UPDATED","PARTICIPANT",participantId,status+(reason==null?"":" - "+reason.trim()));return WhatsAppPreferenceResponse.from(value);
    }

    @Transactional(readOnly=true) public WhatsAppPreferenceResponse whatsappPreference(UUID participantId){return whatsappPreferences.findById(participantId).map(WhatsAppPreferenceResponse::from).orElse(new WhatsAppPreferenceResponse(participantId,"UNKNOWN","SYSTEM",null,null,null,null));}
    @Transactional public void optOutWhatsAppByPhone(String rawPhone){
        String target=normalizeWhatsAppPhone(rawPhone);if(target.isBlank())return;
        participants().stream().filter(value->target.equals(normalizeWhatsAppPhone(value.phone()))).forEach(participant->{
            KidsChampWhatsAppPreferenceEntity preference=whatsappPreferences.findById(participant.id()).orElseGet(()->new KidsChampWhatsAppPreferenceEntity(participant.id()));
            preference.update("OPTED_OUT","WHATSAPP_INBOUND","Guardian requested no further WhatsApp messages.",null);whatsappPreferences.save(preference);
        });
    }
    private String submissionContactEmail(UUID participantId){
        return submissions.findFirstByChildProfilePublicIdAndDeletedAtIsNullOrderBySubmittedAtDesc(participantId)
            .or(() -> submissions.findFirstByGuestParticipantPublicIdAndDeletedAtIsNullOrderBySubmittedAtDesc(participantId))
            .map(KidsChampSubmissionEntity::getEmail)
            .filter(Objects::nonNull)
            .orElse(null);
    }

    @Transactional
    public KidsChampAdminSubmissionResponse review(UUID actorId,UUID id,ReviewStatus status,String reason){
        if(status!=ReviewStatus.UNDER_REVIEW&&status!=ReviewStatus.APPROVED&&status!=ReviewStatus.REJECTED)
            throw bad("STATUS_INVALID","Choose under review, approved, or rejected.");
        if(status==ReviewStatus.REJECTED&&(reason==null||reason.isBlank())) throw bad("REJECTION_REASON_REQUIRED","Add a rejection reason.");
        if(status==ReviewStatus.REJECTED&&reason.trim().length()>600) throw bad("REJECTION_REASON_TOO_LONG","Rejection reason must be 600 characters or fewer.");
        UserEntity actor=user(actorId); KidsChampSubmissionEntity item=submission(id);
        String trimmedReason=status==ReviewStatus.REJECTED?reason.trim():null;
        item.review(status,trimmedReason,actor);
        audit(actor,"REVIEW_UPDATED","SUBMISSION",id,status.name());
        String message=status==ReviewStatus.REJECTED?"The submission was not approved. Reason: "+trimmedReason:
            status==ReviewStatus.APPROVED?"The submission was approved.":"The submission is now under review.";
        notify(item,"Kids Champ update",message);
        if(status==ReviewStatus.APPROVED) queueAutomaticZipProcessing(actor.getPublicId());
        return KidsChampAdminSubmissionResponse.from(item);
    }

    /** Approves each submission at most once and starts the automatic ZIP queue. */
    @Transactional
    public ApprovalResponse approve(UUID actorId,List<UUID> ids){
        if(ids==null||ids.isEmpty()||ids.size()>500) throw bad("SUBMISSION_SELECTION_INVALID","Select between 1 and 500 submissions.");
        Set<UUID> requested=new LinkedHashSet<>(ids);
        List<KidsChampSubmissionEntity> items=submissions.findAllByPublicIdInAndDeletedAtIsNull(requested);
        if(items.size()!=requested.size()) throw bad("SUBMISSION_NOT_FOUND","One or more selected submissions were not found.");

        UserEntity actor=user(actorId);
        int approved=0, alreadyApproved=0;
        for(KidsChampSubmissionEntity item:items){
            if(item.getReviewStatus()==ReviewStatus.APPROVED){
                alreadyApproved++;
                continue;
            }
            item.review(ReviewStatus.APPROVED,null,actor);
            notify(item,"Kids Champ update","The submission was approved.");
            approved++;
        }
        if(approved>0){
            UUID firstApproved=items.stream().filter(item->item.getReviewStatus()==ReviewStatus.APPROVED).findFirst().orElseThrow().getPublicId();
            audit(actor,"SUBMISSIONS_APPROVED","SUBMISSION",firstApproved,approved+" approved");
            queueAutomaticZipProcessing(actor.getPublicId());
        }
        return new ApprovalResponse(approved,alreadyApproved,null);
    }

    private void queueAutomaticZipProcessing(UUID actorId){
        events.publishEvent(new KidsChampZipProcessingRequested(actorId));
    }

    private void ensureActiveZipTarget(KidsChampSettingsEntity entity){
        if(entity.getActiveZipTargetSize()==null&&!submissions.findAllByReviewStatusAndBatchIsNullAndDeletedAtIsNullAndPhotoDeletedAtIsNullAndStoredFilenameIsNotNullOrderBySubmittedAtAscIdAsc(ReviewStatus.APPROVED,PageRequest.of(0,1)).isEmpty())
            entity.startActiveZip(entity.getZipBatchSize());
    }

    private ZipProcessingResult createAutomaticZips(UserEntity actor){
        List<String> unavailableTrackingCodes=new ArrayList<>();
        KidsChampSettingsEntity entity=settings.findLockedById((short)1).orElseThrow();
        ensureActiveZipTarget(entity);
        while(entity.getActiveZipTargetSize()!=null){
            int target=entity.getActiveZipTargetSize();
            List<KidsChampSubmissionEntity> ready=submissions.findAllByReviewStatusAndBatchIsNullAndDeletedAtIsNullAndPhotoDeletedAtIsNullAndStoredFilenameIsNotNullOrderBySubmittedAtAscIdAsc(ReviewStatus.APPROVED,PageRequest.of(0,target));
            if(ready.size()<target) return ZipProcessingResult.withUnavailable(unavailableTrackingCodes);
            List<KidsChampSubmissionEntity> available=new ArrayList<>();
            for(KidsChampSubmissionEntity item:ready){
                if(zipSourceIsAvailable(item)) available.add(item);
                else{
                    unavailableTrackingCodes.add(item.getTrackingCode());
                    if(storage.hasPhoto(item.getStoredFilename()))item.markPhotoDeletionPending();else item.markPhotoDeleted();
                    audit(actor,"PHOTO_STORAGE_MISSING","SUBMISSION",item.getPublicId(),"Photo unavailable in storage; excluded from automatic ZIP processing.");
                }
            }
            if(available.size()<target) continue;
            buildBatch(actor,available);entity.completeActiveZip();
            List<KidsChampSubmissionEntity> remaining=submissions.findAllByReviewStatusAndBatchIsNullAndDeletedAtIsNullAndPhotoDeletedAtIsNullAndStoredFilenameIsNotNullOrderBySubmittedAtAscIdAsc(ReviewStatus.APPROVED,PageRequest.of(0,1));
            if(!remaining.isEmpty()) entity.startActiveZip(entity.getZipBatchSize());
        }
        return ZipProcessingResult.withUnavailable(unavailableTrackingCodes);
    }

    private boolean zipSourceIsAvailable(KidsChampSubmissionEntity item){
        return item.isPhotoAvailable()&&storage.hasReadablePhoto(item.getStoredFilename());
    }

    @Transactional
    public KidsChampAdminSubmissionResponse update(UUID actorId,UUID id,String category,String note,UUID reviewerId,Boolean selectedForTv){
        UserEntity actor=user(actorId); KidsChampSubmissionEntity item=submission(id);
        if(category!=null){
            String value=category.trim();
            List<String> allowed=settings.findById((short)1).map(s->SettingsResponse.from(s).categories()).filter(list->!list.isEmpty()).orElse(List.of("Drawing","Painting","Handcraft"));
            if(!allowed.contains(value)) throw bad("CATEGORY_INVALID","Choose one of the configured Kids Champ categories: "+String.join(", ",allowed)+".");
            item.setCategory(value);
        }
        if(note!=null){
            if(note.trim().length()>1000) throw bad("INTERNAL_NOTE_TOO_LONG","Internal note must be 1000 characters or fewer.");
            item.setInternalNote(note.isBlank()?null:note.trim());
        }
        if(reviewerId!=null) item.setAssignedReviewer(user(reviewerId));
        if(selectedForTv!=null){
            if(selectedForTv&&item.getReviewStatus()!=ReviewStatus.APPROVED) throw bad("APPROVAL_REQUIRED","Approve the submission before selecting it for television.");
            item.selectForTelecast(selectedForTv);
        }
        audit(actor,"SUBMISSION_UPDATED","SUBMISSION",id,"Operational fields updated");
        return KidsChampAdminSubmissionResponse.from(item);
    }

    @Transactional(readOnly=true)
    public Photo photo(UUID id){
        KidsChampSubmissionEntity item=submission(id);
        if(!item.isPhotoAvailable()) throw new ApiException(HttpStatus.GONE,"PHOTO_DELETED","This photo is no longer available.");
        return new Photo(storage.photo(item.getStoredFilename()),item.getOriginalFilename(),item.getMediaType());
    }

    @Transactional
    public void deleteSubmission(UUID actorId,UUID id){
        UserEntity actor=user(actorId); KidsChampSubmissionEntity item=submission(id);
        boolean wasInBatch=item.getBatch()!=null;
        item.softDelete(actor); audit(actor,"SUBMISSION_DELETED","SUBMISSION",id,wasInBatch?"Soft deleted by administrator; existing ZIP archive history retained":"Soft deleted by administrator");
    }

    /** Permanently removes every Kids Champ submission and its dedicated artwork/ZIP storage while preserving audit history. */
    @Transactional
    public PurgeResponse permanentlyDeleteAllSubmissions(UUID actorId){
        UserEntity actor=user(actorId);
        int submissionCount=(int)submissions.count();
        int batchCount=(int)batches.count();
        submissions.findAll().forEach(item->mediaCleanup.enqueue("kids",item.getStoredFilename()));
        batches.findAll().forEach(batch->mediaCleanup.enqueue("kids",batch.getArchivePath()));
        submissions.deleteAllInBatch();
        batches.deleteAllInBatch();
        entityManager.createNativeQuery("UPDATE kids_champ_guest_contacts SET submission_count = 0").executeUpdate();
        settings.findLockedById((short)1).ifPresent(KidsChampSettingsEntity::completeActiveZip);
        submissions.flush();
        batches.flush();
        audit(actor,"KIDS_CHAMP_SUBMISSIONS_PURGED","SUBMISSION",new UUID(0,1),
            "Permanently removed "+submissionCount+" submission(s) and "+batchCount+" ZIP archive(s); audit history preserved.");
        return new PurgeResponse(submissionCount,batchCount,0);
    }

    /**
     * Removes only the Kids Champ data owned by the supplied family/guest accounts.
     * Any ZIP archive containing that data is invalidated so that a deleted child's
     * photo or contact details cannot remain inside an archive.
     */
    @Transactional
    public AccountDataPurgeResult permanentlyDeleteAccountData(
        UUID actorId, Collection<UUID> registeredAccountIds, Collection<UUID> childProfileIds, Collection<UUID> guestAccountIds
    ) {
        UserEntity actor=user(actorId);
        Set<UUID> registered=new LinkedHashSet<>(registeredAccountIds==null?List.of():registeredAccountIds);
        Set<UUID> guestsToDelete=new LinkedHashSet<>(guestAccountIds==null?List.of():guestAccountIds);
        Set<UUID> childProfiles=new LinkedHashSet<>(childProfileIds==null?List.of():childProfileIds);
        List<KidsChampSubmissionEntity> owned=new ArrayList<>();
        if(!registered.isEmpty()) owned.addAll(submissions.findAllByUserPublicIdIn(registered));
        if(!guestsToDelete.isEmpty()) owned.addAll(submissions.findAllByGuestContactPublicIdIn(guestsToDelete));
        owned=new ArrayList<>(new LinkedHashSet<>(owned));

        List<KidsChampGuestContactEntity> guestAccounts=guestsToDelete.isEmpty()?List.of():guests.findAllByPublicIdIn(guestsToDelete);
        if(guestAccounts.size()!=guestsToDelete.size()) throw bad("GUEST_NOT_FOUND","One or more selected guest accounts no longer exist.");
        List<KidsChampGuestParticipantEntity> guestChildren=guestsToDelete.isEmpty()?List.of():guestParticipants.findAllByGuestContactPublicIdIn(guestsToDelete);
        Set<UUID> participantReferences=new LinkedHashSet<>(childProfiles);
        participantReferences.addAll(guestsToDelete);
        guestChildren.forEach(value->participantReferences.add(value.getPublicId()));
        if(!participantReferences.isEmpty()) {
            messageRecipients.deleteAllByParticipantReferenceIn(participantReferences);
            whatsappPreferences.deleteAllById(participantReferences);
            ignoredGuestMatches.deleteAllByGuestIdIn(participantReferences);
        }
        if(!guestChildren.isEmpty()) {
            entityManager.createNativeQuery("DELETE FROM kids_champ_participant_merges WHERE source_guest_participant_id IN (:ids)")
                .setParameter("ids",guestChildren.stream().map(KidsChampGuestParticipantEntity::getId).toList()).executeUpdate();
        }

        Set<UUID> ownedReferences=new LinkedHashSet<>(participantReferences);
        owned.forEach(value->ownedReferences.add(value.getPublicId()));
        if(!ownedReferences.isEmpty()) audits.deleteAllByEntityPublicIdIn(ownedReferences);

        Set<KidsChampBatchEntity> affectedBatches=new LinkedHashSet<>();
        owned.forEach(value->{if(value.getBatch()!=null) affectedBatches.add(value.getBatch());});
        for(KidsChampBatchEntity batch:affectedBatches){
            mediaCleanup.enqueue("kids",batch.getArchivePath());
            batch.markDeleted(actor);
        }
        for(KidsChampSubmissionEntity submission:owned) mediaCleanup.enqueue("kids",submission.getStoredFilename());
        submissions.deleteAll(owned);
        submissions.flush();
        guestParticipants.deleteAll(guestChildren);
        guests.deleteAll(guestAccounts);
        return new AccountDataPurgeResult(owned.size(),childProfiles.size(),guestChildren.size(),affectedBatches.size());
    }

    @Transactional
    public void deletePhoto(UUID actorId,UUID id){
        lockedSettings();
        UserEntity actor=user(actorId);KidsChampSubmissionEntity item=lockedSubmission(id);
        if(item.getBatch()!=null)throw bad("SUBMISSION_BATCHED","Artwork included in a ZIP batch is managed by the ZIP retention process.");
        if(item.getStoredFilename()==null)return;
        if(item.getPhotoDeletedAt()==null){
            item.markPhotoDeletionPending();
            audit(actor,"PHOTO_DELETE_QUEUED","SUBMISSION",id,"Manual administrator deletion; cleanup queued");
        }
        afterCommit(()->retryPhotoCleanup(id,actorId,"Manual administrator deletion"));
    }

    @Transactional
    public KidsChampAdminSubmissionResponse preview(UUID actorId,UUID id,boolean previewed){
        UserEntity actor=user(actorId); KidsChampSubmissionEntity item=submission(id);
        item.setPreviewed(previewed);
        audit(actor,previewed ? "SUBMISSION_PREVIEWED" : "SUBMISSION_PREVIEW_CLEARED","SUBMISSION",id,null);
        return KidsChampAdminSubmissionResponse.from(item);
    }

    @Transactional
    public BatchResponse createBatch(UUID actorId,int limit,boolean includeRemainder){
        lockedSettings();
        if(limit<1) throw bad("BATCH_LIMIT_INVALID","ZIP photo count must be at least 1.");
        List<KidsChampSubmissionEntity> items=eligibleZipPhotos(limit);
        if(items.isEmpty()) throw bad("NO_PHOTOS","There are no approved photos with available artwork waiting.");
        if(items.size()<limit&&!includeRemainder) throw bad("REMAINDER_CONFIRMATION_REQUIRED",
            items.size()+" photos remain. Choose “Include remaining photos” to create a smaller ZIP.");
        return buildBatch(user(actorId),items);
    }

    @Transactional
    public BatchResponse createSelectedBatch(UUID actorId,List<UUID> ids){
        return createSelectedBatch(actorId,ids,null);
    }

    @Transactional
    public BatchResponse createSelectedBatch(UUID actorId,List<UUID> ids,String reason){
        KidsChampSettingsEntity current=lockedSettings();
        if(ids==null||ids.isEmpty()) throw bad("SUBMISSION_SELECTION_INVALID","Select at least one submission.");
        if(ids!=null && new HashSet<>(ids).size()>current.getZipBatchSize())throw bad("BATCH_SELECTION_TOO_LARGE","Use split ZIP recovery for this selection.");
        if(reason!=null&&reason.isBlank())throw bad("RECOVERY_REASON_REQUIRED","Add a reason for manual ZIP recovery.");
        List<KidsChampSubmissionEntity> items=submissions.findAllByPublicIdInAndDeletedAtIsNull(new LinkedHashSet<>(ids));
        if(items.size()!=new HashSet<>(ids).size()) throw bad("SUBMISSION_NOT_FOUND","One or more selected submissions were not found.");
        for(KidsChampSubmissionEntity item:items){
            if(item.getReviewStatus()!=ReviewStatus.APPROVED) throw bad("APPROVAL_REQUIRED",item.getTrackingCode()+" is not approved.");
            if(item.getBatch()!=null) throw bad("ALREADY_BATCHED",item.getTrackingCode()+" is already in a ZIP batch.");
            if(!zipSourceIsAvailable(item)) throw bad("PHOTO_NOT_AVAILABLE",item.getTrackingCode()+" has no available photo.");
        }
        items.sort(Comparator.comparing(KidsChampSubmissionEntity::getSubmittedAt).thenComparing(KidsChampSubmissionEntity::getId));
        UserEntity actor=user(actorId);BatchResponse response=buildBatch(actor,items);
        if(reason!=null)audit(actor,"MANUAL_ZIP_RECOVERY","BATCH",response.id(),reason.trim());
        return response;
    }

    @Transactional
    public List<BatchResponse> createSelectedBatches(UUID actorId,List<UUID> ids,String reason){
        if(reason==null||reason.isBlank())throw bad("RECOVERY_REASON_REQUIRED","Add a reason for manual ZIP recovery.");
        if(ids==null||ids.isEmpty())throw bad("SUBMISSION_SELECTION_INVALID","Select at least one submission.");
        KidsChampSettingsEntity current=lockedSettings();
        Set<UUID> requested=new LinkedHashSet<>(ids);List<KidsChampSubmissionEntity> items=new ArrayList<>();List<UUID> selected=new ArrayList<>(requested);
        for(int start=0;start<selected.size();start+=500)items.addAll(submissions.findAllByPublicIdInAndDeletedAtIsNull(selected.subList(start,Math.min(start+500,selected.size()))));
        if(items.size()!=requested.size())throw bad("SUBMISSION_NOT_FOUND","One or more selected submissions were not found.");
        for(var item:items){
            if(item.getReviewStatus()!=ReviewStatus.APPROVED)throw bad("APPROVAL_REQUIRED","Every selected submission must be approved.");
            if(item.getBatch()!=null)throw bad("ALREADY_BATCHED","A selected submission already belongs to a ZIP.");
            if(!item.isPhotoAvailable()||!storage.hasReadablePhoto(item.getStoredFilename()))throw bad("PHOTO_NOT_AVAILABLE","A selected photo is unavailable.");
        }
        items.sort(Comparator.comparing(KidsChampSubmissionEntity::getSubmittedAt).thenComparing(KidsChampSubmissionEntity::getId));
        UserEntity actor=user(actorId);List<BatchResponse> result=new ArrayList<>();
        for(int start=0;start<items.size();start+=current.getZipBatchSize()){
            var batch=buildBatch(actor,items.subList(start,Math.min(start+current.getZipBatchSize(),items.size())));
            audit(actor,"MANUAL_ZIP_RECOVERY","BATCH",batch.id(),reason.trim()+"; split "+(result.size()+1));result.add(batch);
        }
        if(eligibleZipPhotoCount()==0)current.completeActiveZip();return result;
    }

    private BatchResponse buildBatch(UserEntity actor,List<KidsChampSubmissionEntity> items){
        items=new ArrayList<>(items);
        items.sort(Comparator.comparing(KidsChampSubmissionEntity::getSubmittedAt).thenComparing(KidsChampSubmissionEntity::getId));
        KidsChampSettingsEntity settingsSnapshot=settings.findById((short)1).orElseThrow();
        int retentionDays=settingsSnapshot.getZipExpiryDays();
        int warningDays=settingsSnapshot.getZipWarningDays();
        KidsChampBatchEntity batch=new KidsChampBatchEntity();
        batch.setBatchCode(newBatchCode());batch.setPhotoCount(items.size());batch.setCreatedBy(actor);
        batch.setRetentionPolicy(retentionDays,warningDays);batches.save(batch);
        Path archive=null;
        try{
            archive=storage.archive(batch.getBatchCode());
            writeArchive(archive,items);
        }catch(IOException exception){
            if(archive!=null) storage.deletePath(archive.toString());
            batches.delete(batch);
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR,"ZIP_FAILED","The ZIP could not be created.");
        }catch(ApiException exception){
            if(archive!=null) storage.deletePath(archive.toString());
            batches.delete(batch);
            throw exception;
        }
        for(KidsChampSubmissionEntity item:items)item.setBatch(batch);
        final Path createdArchive=archive;
        org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(new org.springframework.transaction.support.TransactionSynchronization(){
            @Override public void afterCompletion(int status){if(status!=STATUS_COMMITTED)storage.deletePathBestEffort(createdArchive.toString());}
        });
        batch.setArchivePath(archive.toString());batch.startRetention(retentionDays);
        audit(actor,"BATCH_CREATED","BATCH",batch.getPublicId(),"Photos: "+items.size()+"; expires after "+retentionDays+" days");
        return response(batch, retentionDays, items.stream().map(KidsChampSubmissionEntity::getPublicId).toList());
    }

    private void writeArchive(Path archive,List<KidsChampSubmissionEntity> items) throws IOException{
        try(ZipOutputStream zip=new ZipOutputStream(Files.newOutputStream(archive))){
            StringBuilder csv=new StringBuilder("tracking_code,child_name,date_of_birth,age,parent_name,email,mobile,country,province,hometown,title\n");
            int index=1;
            for(KidsChampSubmissionEntity item:items){
                Path source=storage.photo(item.getStoredFilename());
                zip.putNextEntry(new ZipEntry(zipPhotoName(index++,item.getChildName(),item.getHometown())));
                writePng(source,zip,item.getTrackingCode());
                zip.closeEntry();
                csv.append(csv(item.getTrackingCode())).append(',').append(csv(item.getChildName())).append(',')
                    .append(item.getDateOfBirth()).append(',').append(item.getAgeAtSubmission()).append(',')
                    .append(csv(item.getParentName())).append(',').append(csv(item.getEmail())).append(',')
                    .append(csv(item.getPhoneE164())).append(',').append(csv(item.getCountryCode())).append(',')
                    .append(csv(item.getProvince())).append(',').append(csv(item.getHometown())).append(',')
                    .append(csv(item.getWorkTitle())).append('\n');
            }
            zip.putNextEntry(new ZipEntry("submissions.csv"));
            zip.write(csv.toString().getBytes(StandardCharsets.UTF_8));zip.closeEntry();
        }
    }

    private boolean archiveUsesCurrentNames(Path archive,List<KidsChampSubmissionEntity> items){
        try(ZipFile zip=new ZipFile(archive.toFile())){
            if(zip.getEntry("submissions.csv")==null)return false;
            for(int index=0;index<items.size();index++){
                KidsChampSubmissionEntity item=items.get(index);
                if(zip.getEntry(zipPhotoName(index+1,item.getChildName(),item.getHometown()))==null)return false;
            }
            return true;
        }catch(IOException exception){return false;}
    }

    private void replaceArchive(Path archive,List<KidsChampSubmissionEntity> items) throws IOException{
        Path parent=archive.toAbsolutePath().normalize().getParent();
        Path temporary=Files.createTempFile(parent,"kids-champ-zip-",".tmp");
        try{
            writeArchive(temporary,items);
            try{Files.move(temporary,archive,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);}
            catch(AtomicMoveNotSupportedException exception){Files.move(temporary,archive,StandardCopyOption.REPLACE_EXISTING);}
        }finally{Files.deleteIfExists(temporary);}
    }

    @Transactional(readOnly=true)
    public List<BatchResponse> batches(){
        int defaultExpiry=settings.findById((short)1).orElseThrow().getZipExpiryDays();
        List<KidsChampBatchEntity> activeBatches = batches.findAllByOrderByCreatedAtDescIdDesc().stream()
            .filter(batch -> batch.getPurgedAt() == null)
            .toList();
        if (activeBatches.isEmpty()) return List.of();
        List<UUID> batchIds = activeBatches.stream().map(KidsChampBatchEntity::getPublicId).toList();
        Map<UUID, List<UUID>> submissionIdsByBatch = new HashMap<>();
        for (var row : submissions.findSubmissionIdsByBatchPublicIdIn(batchIds)) {
            submissionIdsByBatch.computeIfAbsent(row.getBatchPublicId(), k -> new ArrayList<>())
                .add(row.getSubmissionPublicId());
        }
        return activeBatches.stream()
            .map(batch -> response(batch, defaultExpiry, List.copyOf(submissionIdsByBatch.getOrDefault(batch.getPublicId(), List.of()))))
            .toList();
    }

    @Transactional(readOnly=true)
    public ZipProgressResponse zipProgress(){
        KidsChampSettingsEntity entity=settings.findById((short)1).orElseThrow();
        long ready=eligibleZipPhotoCount();
        int target=entity.getActiveZipTargetSize()==null?entity.getZipBatchSize():entity.getActiveZipTargetSize();
        return new ZipProgressResponse(ready,target,entity.getZipBatchSize(),entity.getActiveZipStartedAt());
    }

    // Scan stable pages without deleting or losing references to unreadable uploads.
    private List<KidsChampSubmissionEntity> eligibleZipPhotos(int maximum){
        List<KidsChampSubmissionEntity> result=new ArrayList<>();
        for(int page=0;result.size()<maximum;page++){
            var candidates=submissions.findAllByReviewStatusAndBatchIsNullAndDeletedAtIsNullAndPhotoDeletedAtIsNullAndStoredFilenameIsNotNullOrderBySubmittedAtAscIdAsc(ReviewStatus.APPROVED,PageRequest.of(page,500));
            for(var item:candidates)if(zipSourceIsAvailable(item)&&result.size()<maximum)result.add(item);
            if(candidates.size()<500)break;
        }
        return result;
    }
    private long eligibleZipPhotoCount(){
        long count=0;
        for(int page=0;;page++){
            var candidates=submissions.findAllByReviewStatusAndBatchIsNullAndDeletedAtIsNullAndPhotoDeletedAtIsNullAndStoredFilenameIsNotNullOrderBySubmittedAtAscIdAsc(ReviewStatus.APPROVED,PageRequest.of(page,500));
            for(var item:candidates)if(item.isPhotoAvailable()&&storage.hasPhoto(item.getStoredFilename()))count++;
            if(candidates.size()<500)break;
        }
        return count;
    }

    @Transactional
    public Download download(UUID actorId,UUID id){
        UserEntity actor=user(actorId);KidsChampBatchEntity batch=activeLockedBatch(id);
        if(batch.getArchivePath()==null) throw new ApiException(HttpStatus.GONE,"BATCH_DELETED","This ZIP has been deleted.");
        Path file=Paths.get(batch.getArchivePath());
        List<KidsChampSubmissionEntity> items=submissions.findAllByBatchPublicIdOrderBySubmittedAtAscIdAsc(id);
        boolean missing=!Files.isRegularFile(file);
        if(missing||!archiveUsesCurrentNames(file,items))try{
            replaceArchive(file,items);audit(actor,missing?"BATCH_ARCHIVE_RECOVERED":"BATCH_ARCHIVE_RENAMED","BATCH",id,
                missing?"Missing archive rebuilt from retained source artwork":"Photo names updated to ID_Name_City.png");
        }catch(ApiException exception){throw new ApiException(HttpStatus.GONE,"BATCH_SOURCE_PHOTO_MISSING","One or more source photos are no longer available, so this ZIP cannot be rebuilt.");}
        catch(IOException exception){throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR,"ZIP_REBUILD_FAILED","The ZIP could not be prepared for download. Please try again.");}
        Path snapshot=storage.downloadSnapshot(file,batch.getBatchCode());
        if(TransactionSynchronizationManager.isActualTransactionActive())TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization(){
            @Override public void afterCompletion(int status){if(status!=TransactionSynchronization.STATUS_COMMITTED)storage.deletePathBestEffort(snapshot.toString());}
        });
        return new Download(snapshot,batch.getBatchCode()+".zip",batch.getPublicId(),actor.getPublicId());
    }

    public void completeDownload(Download download){
        if(download==null)return;
        if(TransactionSynchronizationManager.isActualTransactionActive())completeDownloadInTransaction(download);
        else cleanupTransactions.executeWithoutResult(status->completeDownloadInTransaction(download));
    }

    private void completeDownloadInTransaction(Download download){
        KidsChampBatchEntity batch=activeLockedBatch(download.batchId());
        boolean first=batch.getFirstDownloadedAt()==null;batch.markDownloaded(batch.getRetentionDays());
        if(first)audit(user(download.actorId()),"BATCH_FIRST_DOWNLOAD","BATCH",batch.getPublicId(),"Deletes at "+batch.getDeleteAfter());
    }

    @Transactional
    public BatchResponse schedule(UUID actorId,UUID id,LocalDate date,LocalDate alternate){
        if(date==null) throw bad("TELECAST_DATE_REQUIRED","Choose a telecast date.");
        if(date.isBefore(LocalDate.now(ZoneId.of("Asia/Colombo"))))throw bad("TELECAST_DATE_PAST","Choose today or a future telecast date.");
        if(alternate!=null&&alternate.isBefore(date))throw bad("ALTERNATE_TELECAST_INVALID","The backup telecast date cannot be before the scheduled date.");
        UserEntity actor=user(actorId);KidsChampBatchEntity batch=activeLockedBatch(id);int limit=settings.findById((short)1).orElseThrow().getDailyTelecastLimit();
        long scheduled=batches.findAllByOrderByCreatedAtDescIdDesc().stream().filter(value->value.getDeletedAt()==null&&!value.getPublicId().equals(id)&&date.equals(value.getTelecastDate())).count();
        if(scheduled>=limit)throw bad("TELECAST_DAILY_LIMIT","The daily telecast limit of "+limit+" scheduled ZIPs has been reached.");
        batch.schedule(date,alternate);
        for(KidsChampSubmissionEntity item:submissions.findAllByBatchPublicIdOrderBySubmittedAtAscIdAsc(id)){
            item.scheduleTelecast();
            notify(item,"Kids Champ telecast scheduled","Telecast date: "+date+(alternate==null?"":" (alternative: "+alternate+")"));
        }
        audit(actor,"TELECAST_SCHEDULED","BATCH",id,date.toString());return response(batch);
    }

    @Transactional
    public BatchResponse completeTelecast(UUID actorId,UUID id){
        UserEntity actor=user(actorId);KidsChampBatchEntity batch=activeLockedBatch(id);
        if(batch.getTelecastDate()==null) throw bad("TELECAST_DATE_REQUIRED","Schedule a telecast date before marking this ZIP as telecasted.");
        batch.completeTelecast();
        for(KidsChampSubmissionEntity item:submissions.findAllByBatchPublicIdOrderBySubmittedAtAscIdAsc(id))item.markTelecasted();
        audit(actor,"TELECAST_COMPLETED","BATCH",id,batch.getTelecastDate().toString());return response(batch);
    }

    @Transactional
    public BatchResponse setEdited(UUID actorId,UUID id,boolean edited){
        UserEntity actor=user(actorId);KidsChampBatchEntity batch=activeLockedBatch(id);
        if(batch.getFirstDownloadedAt()==null) throw bad("BATCH_DOWNLOAD_REQUIRED","Download this ZIP before marking it edited.");
        batch.setEdited(edited);
        audit(actor,edited?"BATCH_EDITED":"BATCH_EDIT_CLEARED","BATCH",id,null);
        return response(batch);
    }

    @Transactional
    public void deleteBatch(UUID actorId,UUID id){
        KidsChampBatchEntity batch=lockedBatch(id);
        if(batch.getDeletedAt()!=null&&!batch.isCleanupPending())return;
        if(batch.getDeletedAt()==null&&batch.getFirstDownloadedAt()==null) throw bad("BATCH_DOWNLOAD_REQUIRED","Download this ZIP before deleting its archive.");
        deleteBatch(batch,user(actorId),"Manual administrator deletion");
    }

    @Transactional
    public void clearBatchBin(UUID actorId,List<UUID> ids){
        if(ids==null||ids.isEmpty()||ids.size()>500) throw bad("BATCH_SELECTION_INVALID","Select between 1 and 500 ZIP records to clear.");
        UserEntity actor=user(actorId);
        for(UUID id:new LinkedHashSet<>(ids)){
            KidsChampBatchEntity batch=lockedBatch(id);
            if(batch.getDeletedAt()==null) throw bad("BATCH_NOT_IN_BIN",batch.getBatchCode()+" must be moved to the ZIP Bin before it can be cleared.");
            if(batch.isCleanupPending()) throw new ApiException(HttpStatus.CONFLICT,"BATCH_CLEANUP_PENDING",batch.getBatchCode()+" still has files waiting for automatic cleanup. Try again shortly.");
            if(batch.getPurgedAt()==null){batch.markPurged();audit(actor,"BATCH_BIN_CLEARED","BATCH",id,"Permanently cleared from the ZIP Bin");}
        }
    }

    /** Resumes any eligible queue left over after an application restart. */
    @Transactional(propagation=Propagation.REQUIRES_NEW)
    public void processAutomaticZips(UUID actorId){createAutomaticZips(user(actorId));}

    /** Processes a retained queue after startup even when no administrator action is occurring. */
    @Transactional(propagation=Propagation.REQUIRES_NEW)
    public void processAutomaticZips(){
        UserEntity actor=users.findActiveAdministrators().stream().findFirst().orElse(null);
        if(actor!=null) createAutomaticZips(actor);
    }

    @Scheduled(cron="0 */15 * * * *",zone="Asia/Colombo") @Transactional
    public void deleteExpired(){
        if(!backgroundWorkEnabled)return;
        for(KidsChampBatchEntity batch:batches.findExpiredForUpdate(Instant.now())) requestBatchCleanup(batch,null,"Automatic ZIP retention deletion");
        for(KidsChampSubmissionEntity item:submissions.findPendingPhotoCleanupForUpdate()){
            UUID id=item.getPublicId();afterCommit(()->retryPhotoCleanup(id,null,"Automatic artwork cleanup retry"));
        }
        afterCommit(()->storage.cleanupStaleDownloadSnapshots(Duration.ofDays(1)));
    }

    void releaseDownload(Download download){if(download!=null)storage.deletePathBestEffort(download.path().toString());}

    private void deleteBatch(KidsChampBatchEntity batch,UserEntity actor,String reason){
        if(batch.getDeletedAt()==null){requestBatchCleanup(batch,actor,reason);return;}
        if(!batch.isCleanupPending())return;
        UUID actorId=actor==null?null:actor.getPublicId();afterCommit(()->retryBatchCleanup(batch.getPublicId(),actorId,reason));
    }

    private void requestBatchCleanup(KidsChampBatchEntity batch,UserEntity actor,String reason){
        if(batch.getDeletedAt()==null){batch.requestCleanup(actor);audit(actor,"BATCH_DELETED","BATCH",batch.getPublicId(),reason+"; cleanup queued");}
        else if(!batch.isCleanupPending())return;
        UUID actorId=actor==null?null:actor.getPublicId();afterCommit(()->retryBatchCleanup(batch.getPublicId(),actorId,reason));
    }

    public void retryBatchCleanup(UUID batchId,UUID actorId,String reason){
        cleanupTransactions.executeWithoutResult(status->{
            KidsChampBatchEntity batch=lockedBatch(batchId);if(!batch.isCleanupPending())return;
            UserEntity actor=actorId==null?null:user(actorId);performBatchCleanup(batch,actor,reason,true);
        });
    }

    private void performBatchCleanup(KidsChampBatchEntity batch,UserEntity actor,String reason,boolean retry){
        int cleanupFailures=0;
        if(storage.deletePathBestEffort(batch.getArchivePath()))batch.setArchivePath(null);else cleanupFailures++;
        for(KidsChampSubmissionEntity item:submissions.findAllByBatchPublicIdForUpdate(batch.getPublicId())){
            if(item.getStoredFilename()==null)continue;
            if(storage.deleteBestEffort(item.getStoredFilename()))item.markPhotoDeleted();
            else{cleanupFailures++;item.markPhotoDeletionPending();}
        }
        batch.recordCleanupResult(cleanupFailures);audit(actor,"BATCH_CLEANUP_RETRIED","BATCH",batch.getPublicId(),
            reason+"; file cleanup failures: "+cleanupFailures);
    }

    public void retryPhotoCleanup(UUID submissionId,UUID actorId,String reason){
        cleanupTransactions.executeWithoutResult(status->{
            KidsChampSubmissionEntity item=lockedSubmission(submissionId);
            if(item.getBatch()!=null||item.getPhotoDeletedAt()==null||item.getStoredFilename()==null)return;
            performPhotoCleanup(item,actorId==null?null:user(actorId),reason);
        });
    }

    private void performPhotoCleanup(KidsChampSubmissionEntity item,UserEntity actor,String reason){
        if(item.getStoredFilename()==null||item.getPhotoDeletedAt()==null)return;
        if(storage.deleteBestEffort(item.getStoredFilename())){
            item.markPhotoDeleted();
            audit(actor,"PHOTO_DELETED","SUBMISSION",item.getPublicId(),reason);
        }else audit(actor,"PHOTO_CLEANUP_RETRY_FAILED","SUBMISSION",item.getPublicId(),reason+"; cleanup will retry automatically");
    }
    private void notify(KidsChampSubmissionEntity item,String title,String message){
        if(item.getUser()!=null) notifications.create(item.getUser(),"KIDS_CHAMP",title,truncate(message,500));
        events.publishEvent(new KidsChampStatusEmailRequested(item.getEmail(),item.getChildName(),item.getTrackingCode(),title,message));
    }
    private BatchResponse response(KidsChampBatchEntity b){
        int defaultExpiry=settings.findById((short)1).orElseThrow().getZipExpiryDays();
        return response(b,defaultExpiry);
    }
    private BatchResponse response(KidsChampBatchEntity b,int defaultExpiry){
        List<UUID> submissionIds = submissions.findAllByBatchPublicIdOrderBySubmittedAtAscIdAsc(b.getPublicId()).stream()
            .map(KidsChampSubmissionEntity::getPublicId).toList();
        return response(b, defaultExpiry, submissionIds);
    }
    private BatchResponse response(KidsChampBatchEntity b,int defaultExpiry,List<UUID> submissionIds){
        long days=b.getDeleteAfter()==null?defaultExpiry:Math.max(0,(long)Math.ceil(Duration.between(Instant.now(),b.getDeleteAfter()).toHours()/24.0));
        return new BatchResponse(b.getPublicId(),b.getBatchCode(),b.getStatus(),b.getPhotoCount(),b.getFirstDownloadedAt(),b.getEditedAt(),
            b.getDeleteAfter(),days,b.getTelecastDate(),b.getAlternateTelecastDate(),b.getTelecastCompletedAt(),b.getCreatedAt(),b.getDeletedAt(),
            submissionIds,b.isCleanupPending(),b.getCleanupFailureCount(),b.getLastCleanupAttemptAt(),b.getWarningDays(),days<=b.getWarningDays());
    }
    private KidsChampSettingsEntity lockedSettings(){return settings.findLockedById((short)1).orElseThrow(()->bad("SETTINGS_MISSING","Kids Champ settings are unavailable."));}
    private UserEntity user(UUID id){return users.findByPublicId(id).orElseThrow(()->bad("ACCOUNT_NOT_FOUND","Account not found."));}
    private KidsChampSubmissionEntity submission(UUID id){return submissions.findByPublicId(id).orElseThrow(()->new ApiException(HttpStatus.NOT_FOUND,"SUBMISSION_NOT_FOUND","Submission not found."));}
    private KidsChampBatchEntity batch(UUID id){return batches.findByPublicId(id).orElseThrow(()->new ApiException(HttpStatus.NOT_FOUND,"BATCH_NOT_FOUND","ZIP batch not found."));}
    private KidsChampSubmissionEntity lockedSubmission(UUID id){return submissions.findLockedByPublicId(id).orElseThrow(()->new ApiException(HttpStatus.NOT_FOUND,"SUBMISSION_NOT_FOUND","Submission not found."));}
    private KidsChampBatchEntity lockedBatch(UUID id){return batches.findLockedByPublicId(id).orElseThrow(()->new ApiException(HttpStatus.NOT_FOUND,"BATCH_NOT_FOUND","ZIP batch not found."));}
    private KidsChampBatchEntity activeLockedBatch(UUID id){
        KidsChampBatchEntity batch=lockedBatch(id);
        if(batch.getDeletedAt()!=null)throw new ApiException(HttpStatus.GONE,"BATCH_DELETED","This ZIP is in the ZIP Bin and cannot be changed.");
        return batch;
    }
    private KidsChampCalendarTaskEntity task(UUID id){return tasks.findByPublicIdAndDeletedAtIsNull(id).orElseThrow(()->new ApiException(HttpStatus.NOT_FOUND,"TASK_NOT_FOUND","Calendar task not found."));}
    private void audit(UserEntity actor,String action,String type,UUID id,String details){KidsChampAuditEntity a=new KidsChampAuditEntity();a.setActor(actor);a.setAction(action);a.setEntityType(type);a.setEntityPublicId(id);a.setDetails(details);audits.save(a);afterCommit(()->liveUpdates.publish(action,type,id));}
    private DuplicateAnalysis duplicateAnalysis(){
        List<KidsChampGuestParticipantEntity> guestValues=guestParticipants.findAllByMergedAtIsNullOrderByUpdatedAtDesc();
        List<KidsChampSubmissionEntity> all=submissions.findAllForParticipantMatching();
        Map<UUID,KidsChampSubmissionEntity> registered=new LinkedHashMap<>();
        Map<UUID,Integer> registeredCounts=new HashMap<>();
        Map<UUID,Integer> guestCounts=new HashMap<>();
        for(var item:all){
            if(item.getGuestParticipant()!=null){
                guestCounts.merge(item.getGuestParticipant().getPublicId(),1,Integer::sum);
            }else if(item.getChildProfile()!=null){
                UUID childId=item.getChildProfile().getPublicId();
                registeredCounts.merge(childId,1,Integer::sum);
                if(item.getDeletedAt()==null)registered.putIfAbsent(childId,item);
            }
        }
        Set<String> ignoredPairs=ignoredGuestMatches.findAll().stream()
            .map(item->pairKey(item.getFirstGuestId(),item.getSecondGuestId()))
            .collect(java.util.stream.Collectors.toSet());
        return new DuplicateAnalysis(guestValues,registered,registeredCounts,guestCounts,ignoredPairs);
    }

    private String pairKey(UUID a,UUID b){return first(a,b)+":"+second(a,b);}
    private record DuplicateAnalysis(List<KidsChampGuestParticipantEntity> guests,Map<UUID,KidsChampSubmissionEntity> registered,
        Map<UUID,Integer> registeredCounts,Map<UUID,Integer> guestCounts,Set<String> ignoredPairs){}

    private void afterCommit(Runnable action){
        Runnable safe=()->{try{action.run();}catch(RuntimeException ignored){}};
        if(TransactionSynchronizationManager.isActualTransactionActive())TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization(){@Override public void afterCommit(){safe.run();}});
        else safe.run();
    }
    private String newBatchCode(){String code;do{code="KCZIP-"+LocalDate.now().toString().replace("-","")+"-"+UUID.randomUUID().toString().substring(0,6).toUpperCase();}while(batches.existsByBatchCode(code));return code;}
    static String csv(String value){
        if(value==null)return "";
        String normalized=value.replace("\r\n","\n").replace("\r","\n");
        String[] lines=normalized.split("\n",-1);
        for(int i=0;i<lines.length;i++){
            String line=lines[i];
            String stripped=line.stripLeading();
            char firstRaw=line.isEmpty()?'\0':line.charAt(0);
            char firstStripped=stripped.isEmpty()?'\0':stripped.charAt(0);
            if("=+-@|\t".indexOf(firstRaw)>=0||"=+-@|\t".indexOf(firstStripped)>=0){
                lines[i]="'"+line;
            }
        }
        String safe=String.join("\n",lines);
        if(safe.startsWith("\n")) safe="'"+safe;
        return "\""+safe.replace("\"","\"\"")+"\"";
    }
    static String zipPhotoName(int index,String childName,String hometown){
        return String.format("%03d_%s_%s.png",index,safeZipPart(childName),safeZipPart(hometown));
    }
    static void writePng(Path source,OutputStream target,String trackingCode) throws IOException{
        KidsChampStorage.writePng(source,target,trackingCode);
    }
    private static String safeZipPart(String value){
        String cleaned=value==null?"Unknown":value.trim().replaceAll("[^\\p{L}\\p{N} -]+"," ").replaceAll("\\s+"," ").replaceAll("-+","-");
        cleaned=cleaned.replaceAll("^[ -]+|[ -]+$","");
        return cleaned.isBlank()?"Unknown":cleaned.substring(0,Math.min(cleaned.length(),60));
    }
    private boolean same(String a,String b){return a!=null&&b!=null&&!a.isBlank()&&a.trim().equalsIgnoreCase(b.trim());}
    private String normalized(String value){return value==null?"":value.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]","");}
    private String phoneTail(String value){String digits=value==null?"":value.replaceAll("\\D","");return digits.length()<7?UUID.randomUUID().toString():digits.substring(digits.length()-7);}
    private UUID first(UUID a,UUID b){return a.toString().compareTo(b.toString())<0?a:b;}
    private UUID second(UUID a,UUID b){return a.toString().compareTo(b.toString())<0?b:a;}
    private ApiException bad(String c,String m){return new ApiException(HttpStatus.BAD_REQUEST,c,m);}
    private CampaignResponse campaignResponse(KidsChampMessageCampaignEntity campaign){return campaignResponse(campaign, whatsappCampaignStatus.counts(campaign));}
    private CampaignResponse campaignResponse(KidsChampMessageCampaignEntity campaign, KidsChampWhatsAppCampaignStatus.Counts c){
        if (c == null) c = whatsappCampaignStatus.counts(campaign);
        return new CampaignResponse(campaign.getPublicId(),campaign.getChannel(),campaign.getStatus(),campaign.getRecipientCount(),campaign.getMessageTemplate(),campaign.getName(),campaign.getSource(),campaign.getTemplateName(),campaign.getLanguageCode(),c.queued(),c.sending(),c.accepted(),c.delivered(),c.read(),c.failed(),c.ignored(),campaign.getCreatedAt(),campaign.getCompletedAt());
    }
    public record BatchResponse(UUID id,String batchCode,String status,int photoCount,Instant firstDownloadedAt,Instant editedAt,Instant deleteAfter,long daysRemaining,LocalDate telecastDate,LocalDate alternateTelecastDate,Instant telecastCompletedAt,Instant createdAt,Instant deletedAt,List<UUID> submissionIds,boolean cleanupPending,int cleanupFailureCount,Instant lastCleanupAttemptAt,int warningDays,boolean expiringSoon){}
    public record ZipProgressResponse(long readyPhotos,int activeTargetSize,int nextTargetSize,Instant activeStartedAt){}
    public record Download(Path path,String filename,UUID batchId,UUID actorId){}
    public record Photo(Path path,String filename,String mediaType){}
    public record GuestResponse(UUID id,String parentName,String mobile,String email,String countryCode,String province,
        String hometown,int submissionCount,Instant firstSubmittedAt,Instant lastSubmittedAt){}
    public record DuplicateGuestResponse(UUID firstId,UUID secondId,String firstName,String secondName,String firstType,String secondType,
        String firstParentName,String secondParentName,String firstPhone,String secondPhone,String firstHometown,String secondHometown,
        LocalDate firstDateOfBirth,LocalDate secondDateOfBirth,int firstSubmissions,int secondSubmissions,List<String> reasons,String matchType){}
    public record ParticipantResponse(UUID id,String name,int age,LocalDate dateOfBirth,String type,String location,String phone,boolean phoneEditable,long submissions,long approved,long telecasted,Instant joinedAt,Instant lastSubmissionAt,boolean whatsappConsented,String whatsappConsentStatus){}
    public record ParticipantMergeResponse(UUID id,UUID sourceId,String sourceName,String sourceType,UUID targetId,String targetName,String targetType,
        String reason,List<String> matchingReasons,int movedSubmissions,String mergedBy,Instant mergedAt,Instant undoneAt,String undoneBy,String undoReason){}
    public record ApprovalResponse(int approvedCount,int alreadyApprovedCount,String zipWarning){}
    public record PurgeResponse(int deletedSubmissions,int deletedBatches,int deletedAuditEntries){}
    public record AccountDataPurgeResult(int deletedSubmissions,int deletedChildProfiles,int deletedGuestChildProfiles,int invalidatedZipArchives){}
    private record ZipProcessingResult(String warning){
        static ZipProcessingResult withUnavailable(List<String> trackingCodes){
            if(trackingCodes.isEmpty()) return new ZipProcessingResult(null);
            String codes=String.join(", ",trackingCodes.stream().limit(3).toList());
            String more=trackingCodes.size()>3?" and "+(trackingCodes.size()-3)+" more":"";
            return new ZipProcessingResult("ZIP processing needs attention for "+codes+more+". Those submissions remain approved; their artwork was removed from ZIP processing.");
        }
    }
    public record SubmissionPageResponse(List<KidsChampAdminSubmissionResponse> items,int page,int size,long totalItems,int totalPages){}
    public record OverviewResponse(long totalSubmissions,long newToday,long pendingReviews,long approved,long selectedForTv,long telecasted,long uniqueParticipants,long activeBatches){}
    public enum ZipQueueCountPolicy { KEEP_CURRENT, APPLY_NEW }
    public record SettingsRequest(List<String> categories,int maxFileSizeMb,String allowedFileTypes,int minimumAge,int maximumAge,int dailyTelecastLimit,LocalTime defaultTelecastTime,int zipBatchSize,int zipExpiryDays,int zipWarningDays,int frequentParticipantThreshold,boolean requireWhatsAppConsent,int campaignLimit,String defaultMessage,ZipQueueCountPolicy zipQueueCountPolicy){
        public SettingsRequest(List<String> categories,int maxFileSizeMb,String allowedFileTypes,int minimumAge,int maximumAge,int dailyTelecastLimit,LocalTime defaultTelecastTime,int zipBatchSize,int zipExpiryDays,int zipWarningDays,int frequentParticipantThreshold,boolean requireWhatsAppConsent,int campaignLimit,String defaultMessage){
            this(categories,maxFileSizeMb,allowedFileTypes,minimumAge,maximumAge,dailyTelecastLimit,defaultTelecastTime,zipBatchSize,zipExpiryDays,zipWarningDays,frequentParticipantThreshold,requireWhatsAppConsent,campaignLimit,defaultMessage,null);
        }
    }
    public record SettingsResponse(List<String> categories,int maxFileSizeMb,String allowedFileTypes,int minimumAge,int maximumAge,int dailyTelecastLimit,LocalTime defaultTelecastTime,int zipBatchSize,int zipExpiryDays,int zipWarningDays,int frequentParticipantThreshold,boolean requireWhatsAppConsent,int campaignLimit,String defaultMessage,Instant updatedAt){
        static SettingsResponse from(KidsChampSettingsEntity e){return new SettingsResponse(Arrays.stream(e.getCategories().split(",")).map(String::trim).filter(v->!v.isEmpty()).toList(),e.getMaxFileSizeMb(),e.getAllowedFileTypes(),e.getMinimumAge(),e.getMaximumAge(),e.getDailyTelecastLimit(),e.getDefaultTelecastTime(),e.getZipBatchSize(),e.getZipExpiryDays(),e.getZipWarningDays(),e.getFrequentParticipantThreshold(),e.isRequireWhatsAppConsent(),e.getCampaignLimit(),e.getDefaultMessage(),e.getUpdatedAt());}}
    public record CalendarTaskResponse(UUID id,LocalDate date,String title,String details,Instant completedAt,Instant createdAt){static CalendarTaskResponse from(KidsChampCalendarTaskEntity e){return new CalendarTaskResponse(e.getPublicId(),e.getTaskDate(),e.getTitle(),e.getDetails(),e.getCompletedAt(),e.getCreatedAt());}}
    public record ActivityResponse(String action,String entityType,UUID entityId,String details,String actor,Instant createdAt){}
    public record GrowthResponse(LocalDate date,long submissions,long participants){}
    public record CampaignResponse(UUID id,String channel,String status,int recipientCount,String messageTemplate,String name,String source,String templateName,String languageCode,long queuedCount,long sendingCount,long acceptedCount,long deliveredCount,long readCount,long failedCount,long ignoredCount,Instant createdAt,Instant completedAt){}
    public record MessageRecipientResponse(Long id,UUID participantId,String name,String destination,String status,int attempts,String failureReason,Instant sentAt,Instant lastAttemptAt,Instant nextAttemptAt,Instant deliveredAt,Instant readAt){static MessageRecipientResponse from(KidsChampMessageRecipientEntity e){return new MessageRecipientResponse(e.getId(),e.getParticipantReference(),e.getParticipantName(),e.getDestination(),e.getStatus(),e.getAttempts(),e.getFailureReason(),e.getSentAt(),e.getLastAttemptAt(),e.getNextAttemptAt(),e.getDeliveredAt(),e.getReadAt());}}
    public record DeliveryEventResponse(Long id,String status,String providerStatus,int attempt,String details,Instant providerTimestamp,Instant occurredAt){static DeliveryEventResponse from(KidsChampMessageDeliveryEventEntity e){return new DeliveryEventResponse(e.getId(),e.getStatus(),e.getProviderStatus(),e.getAttempt(),e.getDetails(),e.getProviderTimestamp(),e.getOccurredAt());}}
    public record WhatsAppPreferenceResponse(UUID participantId,String status,String source,String reason,Instant optedInAt,Instant optedOutAt,Instant updatedAt){static WhatsAppPreferenceResponse from(KidsChampWhatsAppPreferenceEntity e){return new WhatsAppPreferenceResponse(e.getParticipantReference(),e.getStatus(),e.getSource(),e.getReason(),e.getOptedInAt(),e.getOptedOutAt(),e.getUpdatedAt());}}
}
