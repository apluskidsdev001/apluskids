package lk.apluskids.platform.kidschamp;

import java.security.SecureRandom;
import java.time.*;
import java.util.*;
import java.util.regex.Pattern;
import lk.apluskids.platform.child.*;
import lk.apluskids.platform.common.error.ApiException;
import lk.apluskids.platform.user.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

@Service
public class KidsChampService {
    private static final ZoneId COLOMBO_ZONE = ZoneId.of("Asia/Colombo");
    private static final Pattern PHONE_CHARACTERS = Pattern.compile("^[0-9+()\\-\\s]+$");
    private static final String CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
    private final SecureRandom random = new SecureRandom();
    private final KidsChampSubmissionRepository submissions;
    private final KidsChampGuestContactRepository guests;
    private final KidsChampGuestParticipantRepository guestParticipants;
    private final ChildProfileRepository children;
    private final UserRepository users;
    private final KidsChampStorage storage;
    private final KidsChampAuditRepository audits;
    private final KidsChampLiveUpdates liveUpdates;
    private final KidsChampSettingsRepository settings;
    private final KidsChampParticipantMergeRepository participantMerges;

    public KidsChampService(KidsChampSubmissionRepository submissions, KidsChampGuestContactRepository guests, KidsChampGuestParticipantRepository guestParticipants,
                            ChildProfileRepository children, UserRepository users, KidsChampStorage storage,KidsChampAuditRepository audits,KidsChampLiveUpdates liveUpdates, KidsChampSettingsRepository settings, KidsChampParticipantMergeRepository participantMerges) {
        this.submissions=submissions; this.guests=guests; this.guestParticipants=guestParticipants; this.children=children; this.users=users; this.storage=storage;this.audits=audits;this.liveUpdates=liveUpdates;this.settings=settings;this.participantMerges=participantMerges;
    }

    @Transactional(readOnly=true)
    public UploadPolicyResponse uploadPolicy(){
        KidsChampSettingsEntity current=settings.findById((short)1)
            .orElseThrow(()->bad("SETTINGS_MISSING","Kids Champ upload settings are unavailable."));
        return new UploadPolicyResponse(
            current.getMaxFileSizeMb(),
            KidsChampStorage.ALLOWED_FILE_TYPES,
            current.getMinimumAge(),
            Math.min(current.getMaximumAge(), 17)
        );
    }

    @Transactional
    public KidsChampResponse submit(UUID userId, UUID childId, String childName, LocalDate dob,
                                    String parentName, String email, String phone, String country,
                                    String province, String hometown, String category, String title, String description,
                                    boolean consent, boolean whatsappConsent, MultipartFile photo) {
        if (!consent) throw bad("CONSENT_REQUIRED", "Parent or guardian consent is required.");
        var currentSettings=settings.findById((short)1).orElseThrow(()->bad("SETTINGS_MISSING","Kids Champ settings are unavailable."));
        int maximum=currentSettings.getMaxFileSizeMb();
        if(photo!=null&&photo.getSize()>(long)maximum*1024*1024)throw bad("PHOTO_TOO_LARGE","The photo must be "+maximum+" MB or smaller.");
        String normalizedCategory = blankToNull(category);
        if (normalizedCategory == null || !Arrays.stream(currentSettings.getCategories().split(",")).map(String::trim).anyMatch(normalizedCategory::equals))
            throw bad("CATEGORY_INVALID", "Choose Drawing, Painting, or Handcraft.");
        ChildProfileEntity registeredChild = null;
        UserEntity registeredUser = null;
        LocalDate resolvedDob;
        if (userId == null) {
            childName = requireSingleLine(childName, "child name", 120);
            parentName = requireSingleLine(parentName, "parent name", 120);
            country = requireCountry(country);
            province = requireSingleLine(province, "province", 120);
            hometown = requireSingleLine(hometown, "hometown", 120);
            if (dob == null) throw bad("DOB_REQUIRED", "Please enter the child's date of birth.");
            resolvedDob = dob;
            normalizeGuestPhone(phone);
            if (email != null && !email.isBlank()) {
                String cleanEmail = singleLine(email);
                if (cleanEmail.length() > 254 || !cleanEmail.matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")) {
                    throw bad("EMAIL_INVALID", "Enter a valid email address.");
                }
            }
        } else {
            if (childId == null) throw bad("CHILD_REQUIRED", "Please select a child profile.");
            registeredChild = children.findByPublicIdAndUserPublicIdAndDeletedAtIsNull(childId, userId)
                .orElseThrow(() -> bad("CHILD_NOT_FOUND", "The selected child profile was not found."));
            registeredUser = users.findByPublicId(userId).orElseThrow(() -> bad("ACCOUNT_NOT_FOUND", "Account not found."));
            resolvedDob = registeredChild.getDateOfBirth();
        }
        LocalDate today = LocalDate.now(COLOMBO_ZONE);
        if (resolvedDob.isAfter(today)) {
            throw bad("CHILD_AGE_INVALID", "Date of birth cannot be in the future.");
        }
        int minAge = currentSettings.getMinimumAge();
        int maxAge = Math.min(currentSettings.getMaximumAge(), 17);
        int age = Period.between(resolvedDob, today).getYears();
        if (age < minAge || age > maxAge) {
            throw bad("CHILD_AGE_INVALID", "Child must be between " + minAge + " and " + maxAge + " years old to submit to Kids Champ.");
        }
        String normalizedTitle = optionalSingleLine(title, "artwork title", 160);
        String normalizedDescription = optionalText(description, "description", 1000);
        var stored = storage.store(photo);
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization(){
            @Override public void afterCompletion(int status){if(status!=STATUS_COMMITTED)storage.deleteBestEffort(stored.storedName());}
        });
        try {
            KidsChampSubmissionEntity item = new KidsChampSubmissionEntity();
            if (userId != null) {
                item.setUser(registeredUser); item.setChildProfile(registeredChild);
                item.setChildName(registeredChild.getFullName());
                item.setParentName(registeredUser.getAccountHolderName()); item.setEmail(registeredUser.getEmail());
                item.setPhoneE164(registeredUser.getPhoneE164()); item.setCountryCode(registeredChild.getCountryCode());
                item.setProvince(registeredChild.getProvince()); item.setHometown(registeredChild.getHometown());
            } else {
                require(childName, "child name"); require(parentName, "parent name"); require(country, "country");
                require(province, "province"); require(hometown, "hometown");
                String normalizedPhone = normalizeGuestPhone(phone);
                String normalizedEmail = email == null || email.isBlank() ? null : singleLine(email).toLowerCase(Locale.ROOT);
                var guest = guests.findByPhoneE164(normalizedPhone).orElseGet(KidsChampGuestContactEntity::new);
                // Anonymous uploads must not replace the identity used to claim historical submissions.
                if(guest.getId()==null){
                    guest.setPhoneE164(normalizedPhone);guest.setEmail(normalizedEmail);guest.setParentName(parentName.trim());
                    guest.setCountryCode(country.trim().toUpperCase(Locale.ROOT));guest.setProvince(province.trim());guest.setHometown(hometown.trim());
                }
                guest.recordSubmission();guests.save(guest);
                var guestParticipant=guestParticipants.findByGuestContactAndNormalizedChildNameAndDateOfBirth(guest,KidsChampGuestParticipantEntity.normalizeName(childName),resolvedDob)
                    .orElseGet(KidsChampGuestParticipantEntity::new);
                if(guestParticipant.getMergedAt()!=null)throw bad("PARTICIPANT_ALREADY_MERGED","This guest history has been merged. Please use the registered profile or contact an administrator.");
                // Anonymous uploads must not overwrite an existing guest participant's historical metadata.
                if(guestParticipant.getId()==null){
                    guestParticipant.setGuestContact(guest);guestParticipant.setChildName(childName.trim());guestParticipant.setDateOfBirth(resolvedDob);
                    guestParticipant.setProvince(province.trim());guestParticipant.setHometown(hometown.trim());guestParticipants.save(guestParticipant);
                }
                item.setGuestContact(guest); item.setChildName(childName.trim());
                item.setGuestParticipant(guestParticipant);
                item.setParentName(parentName.trim()); item.setEmail(normalizedEmail); item.setPhoneE164(normalizedPhone);
                item.setCountryCode(country.trim().toUpperCase(Locale.ROOT)); item.setProvince(province.trim());
                item.setHometown(hometown.trim());
            }
            item.setDateOfBirth(resolvedDob); item.setAgeAtSubmission(age);
            item.setCategory(normalizedCategory);
            item.setWorkTitle(normalizedTitle); item.setWorkDescription(normalizedDescription);
            item.setTrackingCode(newTrackingCode()); item.setOriginalFilename(stored.originalName());
            item.setStoredFilename(stored.storedName()); item.setMediaType(stored.mediaType());
            item.setFileSize(stored.size()); item.setConsentAcceptedAt(Instant.now());
            if(whatsappConsent)item.setWhatsappConsentAt(Instant.now());
            KidsChampResponse response=KidsChampResponse.from(submissions.save(item));
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization(){@Override public void afterCommit(){liveUpdates.publish("SUBMISSION_RECEIVED","SUBMISSION",response.id());}});
            return response;
        } catch (RuntimeException exception) {
            storage.delete(stored.storedName());
            throw exception;
        }
    }

    @Transactional(readOnly = true)
    public KidsChampResponse track(String code) {
        var item=submissions.findByTrackingCodeIgnoreCase(normalizeCode(code)).filter(value->value.getDeletedAt()==null)
            .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "TRACKING_NOT_FOUND", "Tracking code not found."));
        var status=KidsChampResponse.from(item);
        // A tracking code permits a status lookup, not disclosure of a child's identity or free-text notes.
        return new KidsChampResponse(null,null,status.trackingCode(),null,null,0,null,status.reviewStatus(),null,
            status.telecastStatus(),status.telecastDate(),status.alternateTelecastDate(),status.submittedAt(),status.photoAvailable());
    }

    @Transactional(readOnly = true)
    public List<KidsChampResponse> profile(UUID userId) {
        return submissions.findAllByUserPublicIdOrderBySubmittedAtDesc(userId).stream().map(KidsChampResponse::from).toList();
    }

    @Transactional(readOnly=true)
    public org.springframework.data.domain.Page<KidsChampResponse> profilePage(UUID userId,int page,int size) {
        if(page<0 || size<1 || size>50) throw bad("INVALID_PAGE","Page must be nonnegative and size between 1 and 50.");
        return submissions.findByUserPublicIdAndDeletedAtIsNull(userId,org.springframework.data.domain.PageRequest.of(page,size,
            org.springframework.data.domain.Sort.by(org.springframework.data.domain.Sort.Direction.DESC,"submittedAt","id")))
            .map(KidsChampResponse::from);
    }

    @Transactional(readOnly=true)
    public List<ClaimableGuestResponse> claimable(UUID userId){
        UserEntity user=users.findByPublicId(userId).orElseThrow(()->bad("ACCOUNT_NOT_FOUND","Account not found."));
        String verifiedEmail = user.getEmailVerifiedAt() != null ? user.getEmail() : null;
        String verifiedPhone = user.getPhoneVerifiedAt() != null ? user.getPhoneE164() : null;
        if (verifiedEmail == null && verifiedPhone == null) {
            return List.of();
        }
        List<KidsChampGuestParticipantEntity> matched = guestParticipants.findAllClaimable(verifiedEmail, verifiedPhone).stream()
            .filter(p -> ownsContact(user, p.getContact()))
            .toList();
        if (matched.isEmpty()) {
            return List.of();
        }
        List<UUID> participantIds = matched.stream().map(KidsChampGuestParticipantEntity::getPublicId).toList();
        Map<UUID, List<KidsChampSubmissionEntity>> itemsByParticipant = new HashMap<>();
        for (KidsChampSubmissionEntity submission : submissions.findAllByGuestParticipantPublicIdInOrderBySubmittedAtDesc(participantIds)) {
            if (submission.getGuestParticipant() != null) {
                itemsByParticipant.computeIfAbsent(submission.getGuestParticipant().getPublicId(), k -> new ArrayList<>()).add(submission);
            }
        }
        return matched.stream()
            .map(p -> {
                var items = itemsByParticipant.getOrDefault(p.getPublicId(), List.of());
                Instant first = items.stream().map(KidsChampSubmissionEntity::getSubmittedAt).filter(Objects::nonNull).min(Comparator.naturalOrder()).orElseGet(() -> p.getCreatedAt() == null ? Instant.now() : p.getCreatedAt());
                Instant last = items.stream().map(KidsChampSubmissionEntity::getSubmittedAt).filter(Objects::nonNull).max(Comparator.naturalOrder()).orElseGet(() -> p.getUpdatedAt() == null ? first : p.getUpdatedAt());
                return new ClaimableGuestResponse(p.getPublicId(), p.getChildName(), p.getContact().getParentName(), maskPhone(p.getContact().getPhoneE164()), items.size(), first, last);
            }).toList();
    }

    @Transactional
    public List<KidsChampResponse> claim(UUID userId,UUID guestId,UUID childId){
        settings.findLockedById((short)1).orElseThrow(()->bad("SETTINGS_MISSING","Kids Champ settings are unavailable."));
        UserEntity user=users.findByPublicId(userId).orElseThrow(()->bad("ACCOUNT_NOT_FOUND","Account not found."));
        var child=children.findByPublicIdAndUserPublicIdAndDeletedAtIsNull(childId,userId).orElseThrow(()->bad("CHILD_NOT_FOUND","The selected child profile was not found."));
        KidsChampGuestParticipantEntity participant=guestParticipants.findLockedByPublicId(guestId).orElseThrow(()->bad("GUEST_HISTORY_NOT_FOUND","Guest history was not found or was already claimed."));
        if(participant.getMergedAt()!=null || participant.getContact().getDeletedAt()!=null)throw bad("GUEST_HISTORY_NOT_FOUND","Guest history was not found or was already claimed.");
        if(!ownsContact(user,participant.getContact())) throw new ApiException(HttpStatus.FORBIDDEN,"CLAIM_NOT_VERIFIED","The account's verified phone or email does not match this guest history.");
        List<KidsChampSubmissionEntity> items=submissions.findAllByGuestParticipantPublicIdForUpdate(guestId).stream()
            .filter(item->item.getDeletedAt()==null).toList();
        if(items.stream().anyMatch(item->item.getLastParticipantMerge()!=null))throw bad("MERGE_UNDO_DEPENDENCY","An administrator must undo earlier merges before this history can be claimed.");
        KidsChampParticipantMergeEntity merge=new KidsChampParticipantMergeEntity();merge.create(participant,child.getPublicId(),"REGISTERED","Claimed by the verified family account",List.of("Verified phone or email"),items.size(),user);participantMerges.save(merge);
        items.forEach(item->item.mergeIntoRegistered(user,child,merge));participant.markMerged(child.getPublicId(),"REGISTERED",user,"Claimed by the verified family account");
        KidsChampAuditEntity audit=new KidsChampAuditEntity();audit.setActor(user);audit.setAction("GUEST_HISTORY_CLAIMED");audit.setEntityType("GUEST_CONTACT");audit.setEntityPublicId(guestId);audit.setDetails("Submissions: "+items.size());audits.save(audit);
        return items.stream().map(KidsChampResponse::from).toList();
    }

    private boolean ownsContact(UserEntity user,KidsChampGuestContactEntity guest){
        boolean email=user.getEmailVerifiedAt()!=null&&user.getEmail()!=null&&guest.getEmail()!=null&&user.getEmail().equalsIgnoreCase(guest.getEmail());
        boolean phone=user.getPhoneVerifiedAt()!=null&&user.getPhoneE164().equals(guest.getPhoneE164());return email||phone;
    }
    private String maskPhone(String phone){return phone.length()<6?"***":phone.substring(0,3)+"***"+phone.substring(phone.length()-3);}
    private String normalizeGuestPhone(String value){
        String input=value==null?"":value.trim();
        if(!PHONE_CHARACTERS.matcher(input).matches()||input.indexOf('+')>0)throw bad("PHONE_INVALID","Enter a phone number using 7 to 19 digits. Local or international format is accepted.");
        String digits=input.replaceAll("\\D","");
        if(digits.length()<7||digits.length()>19)throw bad("PHONE_INVALID","Enter a phone number using 7 to 19 digits. Local or international format is accepted.");
        if(input.startsWith("00") && digits.length()>=9 && digits.length()<=17) return "+"+digits.substring(2);
        if(input.startsWith("+")) return "+"+digits;
        if(digits.length()==10 && digits.startsWith("0")) return "+94"+digits.substring(1);
        if(digits.length()==11 && digits.startsWith("94")) return "+"+digits;
        return digits;
    }

    private String singleLine(String value) {
        return value.replaceAll("[\\r\\n]+", " ").trim().replaceAll("\\s+", " ");
    }

    private String requireSingleLine(String value, String label, int maxLen) {
        if (value == null || value.isBlank()) throw bad("FIELD_REQUIRED", "Please enter the " + label + ".");
        String cleaned = singleLine(value);
        if (cleaned.isEmpty()) throw bad("FIELD_REQUIRED", "Please enter the " + label + ".");
        if (cleaned.length() > maxLen) throw bad("FIELD_TOO_LONG", "The " + label + " must be " + maxLen + " characters or fewer.");
        return cleaned;
    }

    private String requireCountry(String value) {
        String cleaned = requireSingleLine(value, "country", 2).toUpperCase(Locale.ROOT);
        if (!cleaned.matches("^[A-Z]{2}$")) throw bad("COUNTRY_INVALID", "Choose a valid two-letter country code.");
        return cleaned;
    }

    private String optionalSingleLine(String value, String label, int maxLen) {
        if (value == null || value.isBlank()) return null;
        String cleaned = singleLine(value);
        if (cleaned.length() > maxLen) throw bad("FIELD_TOO_LONG", "The " + label + " must be " + maxLen + " characters or fewer.");
        return cleaned;
    }

    private String optionalText(String value, String label, int maxLen) {
        if (value == null || value.isBlank()) return null;
        String cleaned = value.trim();
        if (cleaned.length() > maxLen) throw bad("FIELD_TOO_LONG", "The " + label + " must be " + maxLen + " characters or fewer.");
        return cleaned;
    }

    private String newTrackingCode() {
        for (int attempt=0; attempt<10; attempt++) {
            StringBuilder value = new StringBuilder("KC-").append(Year.now().getValue()).append("-");
            for (int i=0; i<10; i++) value.append(CODE_ALPHABET.charAt(random.nextInt(CODE_ALPHABET.length())));
            if (!submissions.existsByTrackingCodeIgnoreCase(value.toString())) return value.toString();
        }
        throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "TRACKING_CODE_FAILED", "A tracking code could not be created.");
    }
    private String normalizeCode(String v) { return v == null ? "" : v.trim().toUpperCase(Locale.ROOT); }
    private void require(String value, String label) { if (value == null || value.isBlank()) throw bad("FIELD_REQUIRED", "Please enter the " + label + "."); }
    private String blankToNull(String value) { return value == null || value.isBlank() ? null : value.trim(); }
    private ApiException bad(String code, String message) { return new ApiException(HttpStatus.BAD_REQUEST, code, message); }
    public record ClaimableGuestResponse(UUID id,String childName,String parentName,String maskedPhone,int submissionCount,Instant firstSubmittedAt,Instant lastSubmittedAt){}
    public record UploadPolicyResponse(int maxFileSizeMb, String allowedFileTypes, int minimumAge, int maximumAge) {
        public UploadPolicyResponse(int maxFileSizeMb, String allowedFileTypes) {
            this(maxFileSizeMb, allowedFileTypes, 0, 17);
        }
    }
}
