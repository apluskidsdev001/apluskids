package lk.apluskids.platform.kidschamp;

import static org.junit.jupiter.api.Assertions.*;

import java.io.ByteArrayOutputStream;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Objects;
import java.util.UUID;
import javax.imageio.ImageIO;
import lk.apluskids.platform.user.AccountStatus;
import lk.apluskids.platform.user.UserEntity;
import lk.apluskids.platform.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest(properties = "spring.config.location=classpath:/application-reconciliation.yml")
@Import(FinalTestIsolation.class)
@Transactional
class KidsChampRemediationRegressionTests extends LegacyKidsChampFixtures {
    @Autowired private KidsChampService publicService;
    @Autowired private KidsChampSubmissionRepository submissions;
    @Autowired private UserRepository users;
    @Autowired private KidsChampStorage storage;

    @Test
    void anonymousSubmissionDoesNotOverwriteExistingGuestParticipantMetadata() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        LocalDate dob = LocalDate.now().minusYears(8);
        String phone = "+9475" + digits(suffix, 11);
        var first = publicService.submit(
            null, null, "Guest Child " + suffix, dob, "Guardian One",
            "guardian-" + suffix + "@example.com", phone, "LK", "Western", "Colombo",
            "Drawing", "First Work", null, true, false, validPhoto()
        );
        var second = publicService.submit(
            null, null, "guest child " + suffix, dob, "Guardian One",
            "guardian-" + suffix + "@example.com", phone, "LK", "Southern", "Hambantota",
            "Drawing", "Second Work", null, true, false, validPhoto()
        );
        try {
            var participant = submissions.findByTrackingCodeIgnoreCase(second.trackingCode())
                .orElseThrow().getGuestParticipant();
            assertEquals("Guest Child " + suffix, participant.getChildName());
            assertEquals("Western", participant.getProvince());
            assertEquals("Colombo", participant.getHometown());
        } finally {
            deletePhoto(first.trackingCode());
            deletePhoto(second.trackingCode());
        }
    }

    @Test
    void claimableReturnsOnlyUnmergedParticipantsMatchingVerifiedGuardianContact() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        LocalDate dob = LocalDate.now().minusYears(8);
        String matchingEmail = "claim-" + suffix + "@example.com";
        String matchingPhone = "+9476" + digits(suffix, 21);
        String otherPhone = "+9476" + digits(suffix, 22);
        var matchSub = publicService.submit(
            null, null, "Claimable Child " + suffix, dob, "Claim Guardian",
            matchingEmail, matchingPhone, "LK", "Western", "Colombo",
            "Drawing", "Claim Work", null, true, false, validPhoto()
        );
        var otherSub = publicService.submit(
            null, null, "Other Child " + suffix, dob, "Other Guardian",
            "other-" + suffix + "@example.com", otherPhone, "LK", "Central", "Kandy",
            "Drawing", "Other Work", null, true, false, validPhoto()
        );
        try {
            var guardian = new UserEntity();
            guardian.setAccountHolderName("Claim Guardian");
            guardian.setEmail(matchingEmail);
            guardian.setPhoneE164(matchingPhone);
            guardian.setPasswordHash("unusable-test-only");
            guardian.setStatus(AccountStatus.ACTIVE);
            guardian.setEmailVerifiedAt(Instant.now());
            users.saveAndFlush(guardian);

            var claimable = publicService.claimable(guardian.getPublicId());
            var expectedParticipantId = submissions.findByTrackingCodeIgnoreCase(matchSub.trackingCode())
                .orElseThrow().getGuestParticipant().getPublicId();
            var otherParticipantId = submissions.findByTrackingCodeIgnoreCase(otherSub.trackingCode())
                .orElseThrow().getGuestParticipant().getPublicId();
            assertTrue(claimable.stream().anyMatch(item ->
                item.id().equals(expectedParticipantId) && item.submissionCount() == 1
            ));
            assertTrue(claimable.stream().noneMatch(item ->
                item.id().equals(otherParticipantId)
            ));
        } finally {
            deletePhoto(matchSub.trackingCode());
            deletePhoto(otherSub.trackingCode());
        }
    }

    @Test
    void uploadPolicyIncludesAgeRangeAndAllowsYoungChildrenWithClearBoundsMessage() {
        var policy = publicService.uploadPolicy();
        assertEquals(0, policy.minimumAge());
        assertEquals(17, policy.maximumAge());

        String suffix = UUID.randomUUID().toString().substring(0, 8);
        LocalDate colomboToday = LocalDate.now(java.time.ZoneId.of("Asia/Colombo"));
        var youngSub = publicService.submit(
            null, null, "Toddler " + suffix, colomboToday.minusYears(3), "Parent",
            null, "+9474" + digits(suffix, 31), "LK", "Uva", "Lunugala",
            "Drawing", "Sun", null, true, false, validPhoto()
        );
        try {
            assertEquals(3, youngSub.ageAtSubmission());
        } finally {
            deletePhoto(youngSub.trackingCode());
        }

        var tooOld = assertThrows(lk.apluskids.platform.common.error.ApiException.class, () -> publicService.submit(
            null, null, "Adult " + suffix, colomboToday.minusYears(19), "Parent",
            null, "+9474" + digits(suffix, 32), "LK", "Uva", "Lunugala",
            "Drawing", "Sky", null, true, false, validPhoto()
        ));
        assertEquals("CHILD_AGE_INVALID", tooOld.getCode());
        assertTrue(tooOld.getMessage().contains("0") && tooOld.getMessage().contains("17"), tooOld.getMessage());
    }

    private String digits(String seed, int salt) {
        return String.format("%07d", Math.abs(Objects.hash(seed, salt)) % 10_000_000);
    }

    private void deletePhoto(String trackingCode) {
        submissions.findByTrackingCodeIgnoreCase(trackingCode)
            .map(KidsChampSubmissionEntity::getStoredFilename)
            .filter(Objects::nonNull)
            .ifPresent(storage::deleteBestEffort);
    }

    private MockMultipartFile validPhoto() {
        try {
            var image = new java.awt.image.BufferedImage(2, 2, java.awt.image.BufferedImage.TYPE_INT_RGB);
            var output = new ByteArrayOutputStream();
            if (!ImageIO.write(image, "png", output)) {
                throw new IllegalStateException("PNG writer unavailable");
            }
            return new MockMultipartFile("photo", "participant.png", "image/png", output.toByteArray());
        } catch (Exception exception) {
            throw new IllegalStateException(exception);
        }
    }
}
