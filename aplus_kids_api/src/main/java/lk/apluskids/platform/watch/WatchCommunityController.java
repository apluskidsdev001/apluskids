package lk.apluskids.platform.watch;

import java.util.List;
import java.util.UUID;
import lk.apluskids.platform.common.error.ApiException;
import lk.apluskids.platform.youtube.YouTubeModels;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.bind.annotation.*;

@RestController
public class WatchCommunityController {
    private final WatchCommunityService community;

    public WatchCommunityController(WatchCommunityService community) {
        this.community = community;
    }

    @GetMapping("/api/v1/watch/videos/{videoId}/engagement")
    public ResponseEntity<WatchCommunityService.EngagementView> engagement(
        @PathVariable String videoId,
        Authentication auth
    ) {
        UUID viewer = optionalSubject(auth);
        WatchCommunityService.EngagementView view = community.engagement(videoId, viewer);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(view);
    }

    @GetMapping("/api/v1/watch/videos/{videoId}/comments")
    public ResponseEntity<WatchCommunityService.CommentPage> comments(
        @PathVariable String videoId,
        @RequestParam(defaultValue = "top") String sort,
        @RequestParam(defaultValue = "") String cursor,
        @RequestParam(defaultValue = "20") int size,
        Authentication auth
    ) {
        WatchCommunityService.CommentPage page = community.listComments(videoId, sort, cursor, size, optionalSubject(auth));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(page);
    }

    @GetMapping("/api/v1/watch/comments/{commentId}/replies")
    public ResponseEntity<WatchCommunityService.CommentPage> replies(
        @PathVariable UUID commentId,
        @RequestParam(defaultValue = "") String cursor,
        @RequestParam(defaultValue = "15") int size,
        Authentication auth
    ) {
        WatchCommunityService.CommentPage page = community.listReplies(commentId, cursor, size, optionalSubject(auth));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(page);
    }

    @PostMapping("/api/v1/watch/videos/{videoId}/comments")
    @ResponseStatus(HttpStatus.CREATED)
    public WatchCommunityService.CommentView addComment(
        @PathVariable String videoId,
        @RequestBody CreateCommentRequest request,
        JwtAuthenticationToken auth
    ) {
        if (request == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "COMMENT_EMPTY", "Write a comment before posting.");
        }
        return community.addComment(videoId, requireSubject(auth), request.body(), request.parentId());
    }

    @PatchMapping("/api/v1/watch/comments/{commentId}")
    public WatchCommunityService.CommentView editComment(
        @PathVariable UUID commentId,
        @RequestBody EditCommentRequest request,
        JwtAuthenticationToken auth
    ) {
        if (request == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "COMMENT_EMPTY", "Write a comment before saving.");
        }
        return community.editComment(commentId, requireSubject(auth), request.body());
    }

    @DeleteMapping("/api/v1/watch/comments/{commentId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteComment(@PathVariable UUID commentId, JwtAuthenticationToken auth) {
        community.deleteComment(commentId, requireSubject(auth), isAdmin(auth));
    }

    @PostMapping("/api/v1/watch/comments/{commentId}/like")
    public WatchCommunityService.ToggleResult toggleCommentLike(
        @PathVariable UUID commentId,
        JwtAuthenticationToken auth
    ) {
        return community.toggleCommentLike(commentId, requireSubject(auth));
    }

    @PostMapping("/api/v1/watch/comments/{commentId}/report")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void reportComment(
        @PathVariable UUID commentId,
        @RequestBody(required = false) ReportCommentRequest request,
        JwtAuthenticationToken auth
    ) {
        community.reportComment(
            commentId,
            requireSubject(auth),
            request == null ? "INAPPROPRIATE" : request.reason(),
            request == null ? "" : request.details()
        );
    }

    @PostMapping("/api/v1/watch/videos/{videoId}/like")
    public WatchCommunityService.ToggleResult toggleVideoLike(
        @PathVariable String videoId,
        JwtAuthenticationToken auth
    ) {
        return community.toggleVideoLike(videoId, requireSubject(auth));
    }

    @PostMapping("/api/v1/watch/videos/{videoId}/save")
    public WatchCommunityService.ToggleResult toggleVideoSave(
        @PathVariable String videoId,
        JwtAuthenticationToken auth
    ) {
        return community.toggleVideoSave(videoId, requireSubject(auth));
    }

    @GetMapping("/api/v1/watch/me/library")
    public YouTubeModels.Page<YouTubeModels.Video> myLibrary(
        @RequestParam(defaultValue = "liked") String type,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size,
        JwtAuthenticationToken auth
    ) {
        return community.viewerLibrary(requireSubject(auth), type, page, size);
    }

    @PostMapping("/api/v1/admin/watch/comments/{commentId}/pin")
    public WatchCommunityService.CommentView pinComment(
        @PathVariable UUID commentId,
        JwtAuthenticationToken auth
    ) {
        requireAdmin(auth);
        return community.togglePin(commentId, requireSubject(auth));
    }

    @DeleteMapping("/api/v1/admin/watch/comments/{commentId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void moderateDeleteComment(@PathVariable UUID commentId, JwtAuthenticationToken auth) {
        requireAdmin(auth);
        community.deleteComment(commentId, requireSubject(auth), true);
    }

    private static UUID optionalSubject(Authentication auth) {
        if (!(auth instanceof JwtAuthenticationToken jwt) || !jwt.isAuthenticated()) return null;
        try {
            return UUID.fromString(jwt.getToken().getSubject());
        } catch (IllegalArgumentException ignored) {
            return null;
        }
    }

    private static UUID requireSubject(JwtAuthenticationToken auth) {
        if (auth == null || !auth.isAuthenticated()) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "AUTHENTICATION_REQUIRED", "Sign in to continue.");
        }
        try {
            return UUID.fromString(auth.getToken().getSubject());
        } catch (IllegalArgumentException error) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "AUTHENTICATION_REQUIRED", "Sign in again to continue.");
        }
    }

    private static boolean isAdmin(JwtAuthenticationToken auth) {
        List<String> roles = auth.getToken().getClaimAsStringList("roles");
        return roles != null && (roles.contains("ROLE_ADMIN") || roles.contains("ROLE_SUPER_ADMIN"));
    }

    private static void requireAdmin(JwtAuthenticationToken auth) {
        if (!isAdmin(auth)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "ADMIN_REQUIRED", "Administrator access is required.");
        }
    }

    public record CreateCommentRequest(String body, UUID parentId) {}
    public record EditCommentRequest(String body) {}
    public record ReportCommentRequest(String reason, String details) {}
}
