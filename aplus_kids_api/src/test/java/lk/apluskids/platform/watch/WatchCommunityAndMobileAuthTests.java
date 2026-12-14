package lk.apluskids.platform.watch;

import static org.junit.jupiter.api.Assertions.*;

import java.util.UUID;
import lk.apluskids.platform.auth.AuthService;
import lk.apluskids.platform.auth.dto.LoginRequest;
import lk.apluskids.platform.auth.dto.QuickMobileRegisterRequest;
import lk.apluskids.platform.common.error.ApiException;
import lk.apluskids.platform.kidschamp.FinalTestIsolation;
import lk.apluskids.platform.profile.ProfileActionPurpose;
import lk.apluskids.platform.profile.ProfileService;
import lk.apluskids.platform.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest(properties = "spring.config.location=classpath:/application-reconciliation.yml")
@Import(FinalTestIsolation.class)
@Transactional
class WatchCommunityAndMobileAuthTests {

    @Autowired AuthService auth;
    @Autowired ProfileService profiles;
    @Autowired WatchCommunityService community;
    @Autowired UserRepository users;
    @Autowired JdbcTemplate jdbc;

    private String videoId;

    @BeforeEach
    void seedPublicVideo() {
        UUID configId = UUID.randomUUID();
        String channelId = "UC" + UUID.randomUUID().toString().replace("-", "").substring(0, 22);
        videoId = "w" + UUID.randomUUID().toString().replace("-", "").substring(0, 10);
        jdbc.update(
            "INSERT INTO youtube_api_configurations(id, label, encrypted_key, key_suffix, enabled, daily_quota_limit, connection_status, tested_at) VALUES (?, 'Test', 'enc', '1234', true, 1000, 'VALID', now())",
            configId
        );
        jdbc.update(
            "INSERT INTO youtube_channels(id, name, handle, thumbnail_url, uploads_playlist_id, api_configuration_id, enabled, public_visible, auto_publish) VALUES (?, 'A Plus Test', '@aplus', '', 'UUtest', ?, true, true, true)",
            channelId, configId
        );
        jdbc.update(
            "INSERT INTO youtube_videos(id, channel_id, channel_title, title, description, published_at, duration_seconds, youtube_view_count, embeddable, made_for_kids, availability) VALUES (?, ?, 'A Plus Test', 'Test Story', 'Fun description', now(), 120, 500, true, false, 'PUBLIC')",
            videoId, channelId
        );
        jdbc.update(
            "INSERT INTO youtube_video_overrides(video_id, published, hidden, video_type) VALUES (?, true, false, 'Program')",
            videoId
        );
    }

    @Test
    void quickMobileSignupLogsInImmediatelyRejectsDuplicatePhoneAndAllowsDeferredEmailSetup() {
        String localPhone = "077" + String.format("%07d", Math.floorMod(UUID.randomUUID().hashCode(), 10_000_000));
        var created = auth.quickMobileRegister(new QuickMobileRegisterRequest(
            "Kasun Silva", localPhone, "KidSafe2026", "Colombo", true
        ));
        assertNotNull(created.response().accessToken());
        assertEquals("Kasun Silva", created.response().user().accountHolderName());
        assertNull(created.response().user().email());

        // Duplicate mobile number must be rejected (no account takeover)
        ApiException dup = assertThrows(ApiException.class, () ->
            auth.quickMobileRegister(new QuickMobileRegisterRequest("Attacker", localPhone, "OtherPass123", null, false))
        );
        assertEquals("PHONE_ALREADY_REGISTERED", dup.getCode());

        // Weak password rejected
        ApiException weak = assertThrows(ApiException.class, () ->
            auth.quickMobileRegister(new QuickMobileRegisterRequest("Another", "0711234567", "onlyletters", null, false))
        );
        assertEquals("WEAK_PASSWORD", weak.getCode());

        // Can sign in directly with local mobile format + password
        var loggedIn = auth.login(new LoginRequest(localPhone, "KidSafe2026", false));
        assertEquals(created.response().user().publicId(), loggedIn.response().user().publicId());

        // Mobile-only user can request email verification later
        UUID userId = created.response().user().publicId();
        var pending = profiles.requestEmailVerification(userId, "kasun." + userId.toString().substring(0, 6) + "@example.test");
        assertNotNull(pending.pendingEmail());
        assertNull(pending.email());
        assertFalse(pending.emailVerified());
        assertEquals("MOBILE_QUICK", pending.registrationChannel());
        assertEquals("Colombo", pending.hometown());
        assertEquals(1, jdbc.queryForObject(
            "SELECT count(*) FROM profile_action_codes WHERE purpose = ? AND consumed_at IS NULL",
            Integer.class, ProfileActionPurpose.VERIFY_EMAIL.name()
        ));
    }

    @Test
    void commentsRepliesKeysetPaginationLikesAndWatchLaterWorkAtomically() {
        String phone1 = "076" + String.format("%07d", Math.floorMod(UUID.randomUUID().hashCode(), 10_000_000));
        String phone2 = "075" + String.format("%07d", Math.floorMod(UUID.randomUUID().hashCode(), 10_000_000));
        UUID u1 = auth.quickMobileRegister(new QuickMobileRegisterRequest("Amaya Fernando", phone1, "PassWord123", "Kandy", false)).response().user().publicId();
        UUID u2 = auth.quickMobileRegister(new QuickMobileRegisterRequest("Ruwan Perera", phone2, "PassWord456", "Galle", false)).response().user().publicId();

        // Comment creation, sanitization, and atomic count
        var c1 = community.addComment(videoId, u1, "  Lovely Sinhala story!\u0000\n\n\n\nKids loved it.  ", null);
        assertEquals("Lovely Sinhala story!\n\nKids loved it.", c1.body());
        assertEquals("AF", c1.authorInitials());
        assertTrue(c1.isOwner());

        // Duplicate within 1 minute rejected
        assertEquals("COMMENT_DUPLICATE", assertThrows(ApiException.class, () ->
            community.addComment(videoId, u1, c1.body(), null)
        ).getCode());

        // Reply increments parent reply_count and video comment_count
        var r1 = community.addComment(videoId, u2, "Totally agree!", c1.id());
        assertEquals(c1.id(), r1.parentId());
        var anonEng = community.engagement(videoId, null);
        assertFalse(anonEng.viewerLiked());
        assertEquals(2L, anonEng.commentCount());
        var anonPage = community.listComments(videoId, "newest", "", 10, null);
        assertEquals(1, anonPage.items().size());
        assertFalse(anonPage.items().getFirst().isOwner());
        var repliesPage = community.listReplies(c1.id(), "", 10, null);
        assertEquals(1, repliesPage.items().size());
        var page1 = community.listComments(videoId, "top", "", 10, u1);
        assertEquals(2L, page1.totalCount());
        assertEquals(1, page1.items().size());
        assertEquals(1, page1.items().getFirst().replyCount());

        // Non-owner cannot edit or delete
        assertEquals("COMMENT_EDIT_DENIED", assertThrows(ApiException.class, () ->
            community.editComment(c1.id(), u2, "Hijack")
        ).getCode());
        assertEquals("COMMENT_DELETE_DENIED", assertThrows(ApiException.class, () ->
            community.deleteComment(c1.id(), u2, false)
        ).getCode());

        // Video Like & Watch Later toggle atomically
        var like1 = community.toggleVideoLike(videoId, u1);
        assertTrue(like1.active());
        assertEquals(1L, like1.count());
        var save1 = community.toggleVideoSave(videoId, u1);
        assertTrue(save1.active());
        var eng = community.engagement(videoId, u1);
        assertTrue(eng.viewerLiked());
        assertTrue(eng.viewerSaved());
        assertEquals(1L, eng.likeCount());
        assertEquals(2L, eng.commentCount());

        // Library returns liked and saved videos
        assertEquals(1L, community.viewerLibrary(u1, "liked", 0, 10).total());
        assertEquals(1L, community.viewerLibrary(u1, "saved", 0, 10).total());

        // Owner delete decrements video comment count including nested reply
        community.deleteComment(c1.id(), u1, false);
        assertEquals(0L, community.engagement(videoId, u1).commentCount());
    }
}
