package lk.apluskids.platform.watch;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.DateTimeException;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import lk.apluskids.platform.common.error.ApiException;
import lk.apluskids.platform.kidschamp.KidsChampAdminService;
import lk.apluskids.platform.user.AccountStatus;
import lk.apluskids.platform.user.UserEntity;
import lk.apluskids.platform.user.UserRepository;
import lk.apluskids.platform.youtube.YouTubeCatalogCache;
import lk.apluskids.platform.youtube.YouTubeModels;
import lk.apluskids.platform.youtube.YouTubeStore;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * High-scale, secure Watch community engine: keyset-paginated threaded comments & replies,
 * atomic denormalized counters, idempotent video/comment likes, Watch Later library, and moderation.
 */
@Service
public class WatchCommunityService {
    private static final int MAX_COMMENT_LENGTH = 1500;
    private static final int MAX_COMMENTS_PER_MINUTE_PER_USER = 6;
    private static final String PUBLIC_VIDEO_CHECK =
        "SELECT EXISTS(SELECT 1 FROM youtube_videos v " +
        "JOIN youtube_channels c ON c.id = v.channel_id " +
        "JOIN youtube_video_overrides o ON o.video_id = v.id " +
        "WHERE v.id = ? AND c.enabled AND c.public_visible AND o.published AND NOT o.hidden " +
        "AND v.availability = 'PUBLIC' AND NOT v.metadata_purged AND v.metadata_checked_at > now() - interval '29 days')";

    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate named;
    private final UserRepository users;
    private final YouTubeStore youtubeStore;
    private final YouTubeCatalogCache catalogCache;
    private final KidsChampAdminService adminAudit;

    @Autowired
    public WatchCommunityService(
        JdbcTemplate jdbc,
        UserRepository users,
        YouTubeStore youtubeStore,
        @Autowired(required = false) YouTubeCatalogCache catalogCache,
        @Autowired(required = false) KidsChampAdminService adminAudit
    ) {
        this.jdbc = jdbc;
        this.named = new NamedParameterJdbcTemplate(jdbc);
        this.users = users;
        this.youtubeStore = youtubeStore;
        this.catalogCache = catalogCache;
        this.adminAudit = adminAudit;
    }

    @Transactional(readOnly = true)
    public EngagementView engagement(String videoId, UUID viewerPublicId) {
        requirePublicVideo(videoId);
        long viewerUserId = resolveActiveUserId(viewerPublicId);
        return jdbc.queryForObject(
            """
            SELECT v.site_like_count,
                   v.site_comment_count,
                   EXISTS(SELECT 1 FROM watch_video_likes l WHERE l.video_id = v.id AND l.user_id = ?) AS viewer_liked,
                   EXISTS(SELECT 1 FROM watch_saved_videos s WHERE s.video_id = v.id AND s.user_id = ?) AS viewer_saved
            FROM youtube_videos v
            WHERE v.id = ?
            """,
            (rs, n) -> new EngagementView(
                rs.getLong("site_like_count"),
                rs.getLong("site_comment_count"),
                rs.getBoolean("viewer_liked"),
                rs.getBoolean("viewer_saved")
            ),
            viewerUserId, viewerUserId, videoId
        );
    }

    @Transactional(readOnly = true)
    public CommentPage listComments(String videoId, String sort, String cursor, int size, UUID viewerPublicId) {
        requirePublicVideo(videoId);
        int safeSize = Math.max(1, Math.min(40, size));
        boolean newest = "newest".equalsIgnoreCase(sort == null ? "" : sort.trim());
        long viewerUserId = resolveActiveUserId(viewerPublicId);
        long total = jdbc.queryForObject(
            "SELECT site_comment_count FROM youtube_videos WHERE id = ?",
            Long.class,
            videoId
        );

        Map<String, Object> params = new LinkedHashMap<>();
        params.put("videoId", videoId);
        params.put("viewerId", viewerUserId);
        params.put("limit", safeSize + 1);

        StringBuilder where = new StringBuilder("c.video_id = :videoId AND c.parent_comment_id IS NULL AND c.status = 'VISIBLE'");
        if (cursor != null && !cursor.isBlank()) {
            String[] parts = cursor.split("\\|", 3);
            if (parts.length == 3) {
                try {
                    boolean cPinned = "1".equals(parts[0]);
                    long cId = Long.parseLong(parts[2]);
                    params.put("cPinned", cPinned);
                    params.put("cId", cId);
                    if (newest) {
                        Instant cTs = parseCursorTimestamp(parts[1]);
                        if (cTs != null) {
                            params.put("cTs", Timestamp.from(cTs));
                            where.append(" AND ((c.pinned < :cPinned) OR (c.pinned = :cPinned AND c.created_at < :cTs) OR (c.pinned = :cPinned AND c.created_at = :cTs AND c.id < :cId))");
                        }
                    } else {
                        int cLikes = Integer.parseInt(parts[1]);
                        params.put("cLikes", cLikes);
                        where.append(" AND ((c.pinned < :cPinned) OR (c.pinned = :cPinned AND c.like_count < :cLikes) OR (c.pinned = :cPinned AND c.like_count = :cLikes AND c.id < :cId))");
                    }
                } catch (IllegalArgumentException | DateTimeException ignored) {}
            }
        }

        String orderBy = newest
            ? "c.pinned DESC, c.created_at DESC, c.id DESC"
            : "c.pinned DESC, c.like_count DESC, c.id DESC";

        String sql = """
            SELECT c.id, c.public_id, c.video_id, c.body, c.like_count, c.reply_count, c.pinned,
                   c.edited_at, c.created_at,
                   u.account_holder_name, u.public_id AS author_public_id,
                   EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
                          WHERE ur.user_id = u.id AND r.name IN ('ROLE_ADMIN','ROLE_SUPER_ADMIN')) AS author_is_admin,
                   (c.user_id = :viewerId) AS is_owner,
                   EXISTS(SELECT 1 FROM watch_comment_likes cl WHERE cl.comment_id = c.id AND cl.user_id = :viewerId) AS liked_by_viewer
            FROM watch_video_comments c
            JOIN users u ON u.id = c.user_id
            WHERE\s""" + where + " ORDER BY " + orderBy + " LIMIT :limit";

        List<RowWithId> rows = named.query(sql, params, (rs, n) -> mapComment(rs, null));
        boolean hasMore = rows.size() > safeSize;
        List<RowWithId> pageRows = hasMore ? rows.subList(0, safeSize) : rows;
        String nextCursor = null;
        if (hasMore && !pageRows.isEmpty()) {
            RowWithId last = pageRows.getLast();
            String pinBit = last.view().pinned() ? "1" : "0";
            if (newest) {
                nextCursor = pinBit + "|" + last.view().createdAt().toString() + "|" + last.internalId();
            } else {
                nextCursor = pinBit + "|" + last.view().likeCount() + "|" + last.internalId();
            }
        }
        return new CommentPage(pageRows.stream().map(RowWithId::view).toList(), nextCursor, hasMore, total);
    }

    @Transactional(readOnly = true)
    public CommentPage listReplies(UUID parentPublicId, String cursor, int size, UUID viewerPublicId) {
        int safeSize = Math.max(1, Math.min(30, size));
        long viewerUserId = resolveActiveUserId(viewerPublicId);
        ParentMeta parent = jdbc.query(
            "SELECT id, video_id, reply_count FROM watch_video_comments WHERE public_id = ? AND parent_comment_id IS NULL AND status = 'VISIBLE'",
            (rs, n) -> new ParentMeta(rs.getLong("id"), rs.getString("video_id"), rs.getInt("reply_count")),
            parentPublicId
        ).stream().findFirst().orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "COMMENT_NOT_FOUND", "Comment was not found."));
        requirePublicVideo(parent.videoId());

        Map<String, Object> params = new LinkedHashMap<>();
        params.put("parentId", parent.id());
        params.put("viewerId", viewerUserId);
        params.put("limit", safeSize + 1);

        StringBuilder where = new StringBuilder("c.parent_comment_id = :parentId AND c.status = 'VISIBLE'");
        if (cursor != null && !cursor.isBlank()) {
            String[] parts = cursor.split("\\|", 2);
            if (parts.length == 2) {
                try {
                    Instant cTs = parseCursorTimestamp(parts[0]);
                    long cId = Long.parseLong(parts[1]);
                    if (cTs != null) {
                        params.put("cTs", Timestamp.from(cTs));
                        params.put("cId", cId);
                        where.append(" AND (c.created_at > :cTs OR (c.created_at = :cTs AND c.id > :cId))");
                    }
                } catch (IllegalArgumentException | DateTimeException ignored) {}
            }
        }

        String sql = """
            SELECT c.id, c.public_id, c.video_id, c.body, c.like_count, c.reply_count, c.pinned,
                   c.edited_at, c.created_at,
                   u.account_holder_name, u.public_id AS author_public_id,
                   EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
                          WHERE ur.user_id = u.id AND r.name IN ('ROLE_ADMIN','ROLE_SUPER_ADMIN')) AS author_is_admin,
                   (c.user_id = :viewerId) AS is_owner,
                   EXISTS(SELECT 1 FROM watch_comment_likes cl WHERE cl.comment_id = c.id AND cl.user_id = :viewerId) AS liked_by_viewer
            FROM watch_video_comments c
            JOIN users u ON u.id = c.user_id
            WHERE\s""" + where + " ORDER BY c.created_at ASC, c.id ASC LIMIT :limit";

        List<RowWithId> rows = named.query(sql, params, (rs, n) -> mapComment(rs, parentPublicId));
        boolean hasMore = rows.size() > safeSize;
        List<RowWithId> pageRows = hasMore ? rows.subList(0, safeSize) : rows;
        String nextCursor = null;
        if (hasMore && !pageRows.isEmpty()) {
            RowWithId last = pageRows.getLast();
            nextCursor = last.view().createdAt().toString() + "|" + last.internalId();
        }
        return new CommentPage(pageRows.stream().map(RowWithId::view).toList(), nextCursor, hasMore, parent.replyCount());
    }

    private static final Instant MIN_CURSOR_TS = Instant.parse("2000-01-01T00:00:00Z");
    private static final Instant MAX_CURSOR_TS = Instant.parse("2200-01-01T00:00:00Z");

    private static Instant parseCursorTimestamp(String raw) {
        if (raw == null || raw.isBlank()) return null;
        Instant ts;
        if (raw.contains("T")) {
            ts = Instant.parse(raw);
        } else {
            ts = Instant.ofEpochMilli(Long.parseLong(raw));
        }
        if (ts.isBefore(MIN_CURSOR_TS) || ts.isAfter(MAX_CURSOR_TS)) return null;
        return ts;
    }

    private void invalidateCacheAfterCommit() {
        if (catalogCache == null) return;
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    catalogCache.invalidateAll();
                }
            });
        } else {
            catalogCache.invalidateAll();
        }
    }

    @Transactional
    public CommentView addComment(String videoId, UUID actorPublicId, String rawBody, UUID parentPublicId) {
        requirePublicVideo(videoId);
        UserEntity actor = requireActiveUser(actorPublicId);
        String body = sanitizeCommentBody(rawBody);

        // Per-user anti-spam burst & duplicate guard
        Integer recentCount = jdbc.queryForObject(
            "SELECT count(*) FROM watch_video_comments WHERE user_id = ? AND created_at > now() - interval '1 minute'",
            Integer.class,
            actor.getId()
        );
        if (recentCount != null && recentCount >= MAX_COMMENTS_PER_MINUTE_PER_USER) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "COMMENT_RATE_LIMIT", "You are posting too quickly. Please wait a moment and try again.");
        }
        Boolean duplicate = jdbc.queryForObject(
            "SELECT EXISTS(SELECT 1 FROM watch_video_comments WHERE user_id = ? AND video_id = ? AND body = ? AND status = 'VISIBLE' AND created_at > now() - interval '1 minute')",
            Boolean.class,
            actor.getId(), videoId, body
        );
        if (Boolean.TRUE.equals(duplicate)) {
            throw new ApiException(HttpStatus.CONFLICT, "COMMENT_DUPLICATE", "You already posted this comment just now.");
        }

        Long rootParentId = null;
        UUID rootParentPublicId = null;
        if (parentPublicId != null) {
            // Flatten replies to top-level parent like YouTube
            List<ParentLookup> found = jdbc.query(
                """
                SELECT c.id, c.public_id, c.parent_comment_id, p.public_id AS root_public_id
                FROM watch_video_comments c
                LEFT JOIN watch_video_comments p ON p.id = c.parent_comment_id
                WHERE c.public_id = ? AND c.video_id = ? AND c.status = 'VISIBLE'
                """,
                (rs, n) -> new ParentLookup(
                    rs.getLong("id"),
                    rs.getObject("public_id", UUID.class),
                    rs.getObject("parent_comment_id", Long.class),
                    rs.getObject("root_public_id", UUID.class)
                ),
                parentPublicId, videoId
            );
            if (found.isEmpty()) {
                throw new ApiException(HttpStatus.NOT_FOUND, "PARENT_COMMENT_NOT_FOUND", "The comment you are replying to is no longer available.");
            }
            ParentLookup lookup = found.getFirst();
            if (lookup.parentId() != null) {
                rootParentId = lookup.parentId();
                rootParentPublicId = lookup.rootPublicId();
            } else {
                rootParentId = lookup.id();
                rootParentPublicId = lookup.publicId();
            }
        }

        UUID commentPublicId = UUID.randomUUID();
        Timestamp createdAt = jdbc.queryForObject(
            """
            INSERT INTO watch_video_comments (public_id, video_id, user_id, parent_comment_id, body)
            VALUES (?, ?, ?, ?, ?)
            RETURNING created_at
            """,
            Timestamp.class,
            commentPublicId, videoId, actor.getId(), rootParentId, body
        );

        if (rootParentId != null) {
            jdbc.update("UPDATE watch_video_comments SET reply_count = reply_count + 1, updated_at = now() WHERE id = ?", rootParentId);
        }
        jdbc.update("UPDATE youtube_videos SET site_comment_count = site_comment_count + 1 WHERE id = ?", videoId);
        invalidateCacheAfterCommit();

        boolean isAdmin = actor.getRoles().stream().anyMatch(r -> "ROLE_ADMIN".equals(r.getName()) || "ROLE_SUPER_ADMIN".equals(r.getName()));
        return new CommentView(
            commentPublicId,
            videoId,
            rootParentPublicId,
            actor.getAccountHolderName(),
            initials(actor.getAccountHolderName()),
            isAdmin ? "A+ Team" : null,
            body,
            0,
            0,
            false,
            false,
            true,
            false,
            createdAt == null ? Instant.now() : createdAt.toInstant()
        );
    }

    @Transactional
    public CommentView editComment(UUID commentPublicId, UUID actorPublicId, String rawBody) {
        UserEntity actor = requireActiveUser(actorPublicId);
        String body = sanitizeCommentBody(rawBody);
        int updated = jdbc.update(
            "UPDATE watch_video_comments SET body = ?, edited_at = now(), updated_at = now() WHERE public_id = ? AND user_id = ? AND status = 'VISIBLE'",
            body, commentPublicId, actor.getId()
        );
        if (updated == 0) {
            throw new ApiException(HttpStatus.FORBIDDEN, "COMMENT_EDIT_DENIED", "You can only edit your own active comments.");
        }
        return loadCommentByPublicId(commentPublicId, actor.getId());
    }

    @Transactional
    public void deleteComment(UUID commentPublicId, UUID actorPublicId, boolean isAdmin) {
        UserEntity actor = requireActiveUser(actorPublicId);
        List<DeleteMeta> found = jdbc.query(
            "SELECT id, video_id, user_id, parent_comment_id, reply_count FROM watch_video_comments WHERE public_id = ? AND status = 'VISIBLE'",
            (rs, n) -> new DeleteMeta(
                rs.getLong("id"),
                rs.getString("video_id"),
                rs.getLong("user_id"),
                rs.getObject("parent_comment_id", Long.class),
                rs.getInt("reply_count")
            ),
            commentPublicId
        );
        if (found.isEmpty()) {
            throw new ApiException(HttpStatus.NOT_FOUND, "COMMENT_NOT_FOUND", "Comment was not found.");
        }
        DeleteMeta target = found.getFirst();
        boolean owner = target.userId() == actor.getId();
        if (!owner && !isAdmin) {
            throw new ApiException(HttpStatus.FORBIDDEN, "COMMENT_DELETE_DENIED", "You do not have permission to remove this comment.");
        }
        String nextStatus = owner ? "DELETED" : "HIDDEN";
        int changed = jdbc.update(
            "UPDATE watch_video_comments SET status = ?, deleted_at = now(), updated_at = now() WHERE id = ? AND status = 'VISIBLE'",
            nextStatus, target.id()
        );
        if (changed == 0) return;

        int decrementVideo;
        if (target.parentId() != null) {
            jdbc.update("UPDATE watch_video_comments SET reply_count = GREATEST(0, reply_count - 1), updated_at = now() WHERE id = ?", target.parentId());
            decrementVideo = 1;
        } else {
            int hiddenReplies = jdbc.update(
                "UPDATE watch_video_comments SET status = ?, deleted_at = now(), updated_at = now() WHERE parent_comment_id = ? AND status = 'VISIBLE'",
                nextStatus, target.id()
            );
            decrementVideo = 1 + hiddenReplies;
        }
        jdbc.update("UPDATE youtube_videos SET site_comment_count = GREATEST(0, site_comment_count - ?) WHERE id = ?", decrementVideo, target.videoId());
        if (!owner && adminAudit != null) {
            adminAudit.auditAdministratorAction(actorPublicId, "WATCH_COMMENT_MODERATED", "WATCH_COMMENT", commentPublicId, "Moderated comment on video " + target.videoId() + ".");
        }
        invalidateCacheAfterCommit();
    }

    @Transactional
    public ToggleResult toggleCommentLike(UUID commentPublicId, UUID actorPublicId) {
        UserEntity actor = requireActiveUser(actorPublicId);
        Long commentId = jdbc.query(
            "SELECT id FROM watch_video_comments WHERE public_id = ? AND status = 'VISIBLE'",
            (rs, n) -> rs.getLong("id"),
            commentPublicId
        ).stream().findFirst().orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "COMMENT_NOT_FOUND", "Comment was not found."));

        int deleted = jdbc.update("DELETE FROM watch_comment_likes WHERE comment_id = ? AND user_id = ?", commentId, actor.getId());
        boolean active;
        if (deleted > 0) {
            jdbc.update("UPDATE watch_video_comments SET like_count = GREATEST(0, like_count - 1) WHERE id = ?", commentId);
            active = false;
        } else {
            int inserted = jdbc.update("INSERT INTO watch_comment_likes(comment_id, user_id) VALUES (?, ?) ON CONFLICT DO NOTHING", commentId, actor.getId());
            if (inserted > 0) {
                jdbc.update("UPDATE watch_video_comments SET like_count = like_count + 1 WHERE id = ?", commentId);
            }
            active = true;
        }
        long count = jdbc.queryForObject("SELECT like_count FROM watch_video_comments WHERE id = ?", Long.class, commentId);
        return new ToggleResult(active, count);
    }

    @Transactional
    public void reportComment(UUID commentPublicId, UUID actorPublicId, String reason, String details) {
        UserEntity actor = requireActiveUser(actorPublicId);
        Long commentId = jdbc.query(
            "SELECT id FROM watch_video_comments WHERE public_id = ? AND status = 'VISIBLE'",
            (rs, n) -> rs.getLong("id"),
            commentPublicId
        ).stream().findFirst().orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "COMMENT_NOT_FOUND", "Comment was not found."));
        String safeReason = (reason == null || reason.isBlank()) ? "INAPPROPRIATE" : reason.trim().toUpperCase(Locale.ROOT);
        if (safeReason.length() > 64) safeReason = safeReason.substring(0, 64);
        String safeDetails = details == null ? "" : details.trim();
        if (safeDetails.length() > 300) safeDetails = safeDetails.substring(0, 300);
        jdbc.update(
            "INSERT INTO watch_comment_reports(comment_id, reporter_user_id, reason, details) VALUES (?, ?, ?, ?) ON CONFLICT (comment_id, reporter_user_id) DO UPDATE SET reason = EXCLUDED.reason, details = EXCLUDED.details",
            commentId, actor.getId(), safeReason, safeDetails
        );
    }

    @Transactional
    public CommentView togglePin(UUID commentPublicId, UUID adminPublicId) {
        UserEntity admin = requireActiveUser(adminPublicId);
        List<PinMeta> found = jdbc.query(
            "SELECT id, video_id, pinned FROM watch_video_comments WHERE public_id = ? AND parent_comment_id IS NULL AND status = 'VISIBLE'",
            (rs, n) -> new PinMeta(rs.getLong("id"), rs.getString("video_id"), rs.getBoolean("pinned")),
            commentPublicId
        );
        if (found.isEmpty()) {
            throw new ApiException(HttpStatus.NOT_FOUND, "COMMENT_NOT_FOUND", "Only visible top-level comments can be pinned.");
        }
        PinMeta meta = found.getFirst();
        boolean nextPinned = !meta.pinned();
        if (nextPinned) {
            jdbc.update("UPDATE watch_video_comments SET pinned = FALSE WHERE video_id = ? AND pinned = TRUE", meta.videoId());
        }
        jdbc.update("UPDATE watch_video_comments SET pinned = ?, updated_at = now() WHERE id = ?", nextPinned, meta.id());
        if (adminAudit != null) {
            adminAudit.auditAdministratorAction(adminPublicId, nextPinned ? "WATCH_COMMENT_PINNED" : "WATCH_COMMENT_UNPINNED", "WATCH_COMMENT", commentPublicId, (nextPinned ? "Pinned" : "Unpinned") + " comment on video " + meta.videoId() + ".");
        }
        return loadCommentByPublicId(commentPublicId, admin.getId());
    }

    @Transactional
    public ToggleResult toggleVideoLike(String videoId, UUID actorPublicId) {
        requirePublicVideo(videoId);
        UserEntity actor = requireActiveUser(actorPublicId);
        int deleted = jdbc.update("DELETE FROM watch_video_likes WHERE video_id = ? AND user_id = ?", videoId, actor.getId());
        boolean active;
        if (deleted > 0) {
            jdbc.update("UPDATE youtube_videos SET site_like_count = GREATEST(0, site_like_count - 1) WHERE id = ?", videoId);
            active = false;
        } else {
            int inserted = jdbc.update("INSERT INTO watch_video_likes(video_id, user_id) VALUES (?, ?) ON CONFLICT DO NOTHING", videoId, actor.getId());
            if (inserted > 0) {
                jdbc.update("UPDATE youtube_videos SET site_like_count = site_like_count + 1 WHERE id = ?", videoId);
            }
            active = true;
        }
        long count = jdbc.queryForObject("SELECT site_like_count FROM youtube_videos WHERE id = ?", Long.class, videoId);
        invalidateCacheAfterCommit();
        return new ToggleResult(active, count);
    }

    @Transactional
    public ToggleResult toggleVideoSave(String videoId, UUID actorPublicId) {
        requirePublicVideo(videoId);
        UserEntity actor = requireActiveUser(actorPublicId);
        int deleted = jdbc.update("DELETE FROM watch_saved_videos WHERE user_id = ? AND video_id = ?", actor.getId(), videoId);
        boolean active;
        if (deleted > 0) {
            active = false;
        } else {
            jdbc.update("INSERT INTO watch_saved_videos(user_id, video_id) VALUES (?, ?) ON CONFLICT DO NOTHING", actor.getId(), videoId);
            active = true;
        }
        long count = jdbc.queryForObject("SELECT count(*) FROM watch_saved_videos WHERE user_id = ?", Long.class, actor.getId());
        return new ToggleResult(active, count);
    }

    @Transactional(readOnly = true)
    public YouTubeModels.Page<YouTubeModels.Video> viewerLibrary(UUID actorPublicId, String type, int page, int size) {
        UserEntity actor = requireActiveUser(actorPublicId);
        int safePage = Math.max(0, Math.min(500, page));
        int safeSize = Math.max(1, Math.min(40, size));
        boolean saved = "saved".equalsIgnoreCase(type);
        String table = saved ? "watch_saved_videos" : "watch_video_likes";
        long total = jdbc.queryForObject(
            "SELECT count(*) FROM " + table + " t " +
            "JOIN youtube_videos v ON v.id = t.video_id " +
            "JOIN youtube_channels c ON c.id = v.channel_id " +
            "JOIN youtube_video_overrides o ON o.video_id = v.id " +
            "WHERE t.user_id = ? AND c.enabled AND c.public_visible AND o.published AND NOT o.hidden AND v.availability = 'PUBLIC' AND NOT v.metadata_purged AND v.metadata_checked_at > now() - interval '29 days'",
            Long.class,
            actor.getId()
        );
        List<String> ids = jdbc.queryForList(
            "SELECT t.video_id FROM " + table + " t " +
            "JOIN youtube_videos v ON v.id = t.video_id " +
            "JOIN youtube_channels c ON c.id = v.channel_id " +
            "JOIN youtube_video_overrides o ON o.video_id = v.id " +
            "WHERE t.user_id = ? AND c.enabled AND c.public_visible AND o.published AND NOT o.hidden AND v.availability = 'PUBLIC' AND NOT v.metadata_purged AND v.metadata_checked_at > now() - interval '29 days' " +
            "ORDER BY t.created_at DESC LIMIT ? OFFSET ?",
            String.class,
            actor.getId(), safeSize, (long) safePage * safeSize
        );
        List<YouTubeModels.Video> items = ids.stream()
            .map(id -> {
                try { return youtubeStore.video(id, false); } catch (ApiException ignored) { return null; }
            })
            .filter(java.util.Objects::nonNull)
            .toList();
        return new YouTubeModels.Page<>(items, total, safePage, safeSize, (total + safeSize - 1) / safeSize, true);
    }

    public static String sanitizeCommentBody(String raw) {
        if (raw == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "COMMENT_EMPTY", "Write a comment before posting.");
        }
        String normalized = raw.replace("\r\n", "\n").replace("\r", "\n");
        StringBuilder clean = new StringBuilder(normalized.length());
        for (int i = 0; i < normalized.length(); i++) {
            char ch = normalized.charAt(i);
            if (ch == '\n' || (ch >= 0x20 && ch != 0x7f)) {
                clean.append(ch);
            }
        }
        String result = clean.toString().replaceAll("\\n{3,}", "\n\n").trim();
        if (result.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "COMMENT_EMPTY", "Write a comment before posting.");
        }
        if (result.length() > MAX_COMMENT_LENGTH) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "COMMENT_TOO_LONG", "Comments can be at most " + MAX_COMMENT_LENGTH + " characters.");
        }
        return result;
    }

    private CommentView loadCommentByPublicId(UUID commentPublicId, Long viewerUserId) {
        return jdbc.queryForObject(
            """
            SELECT c.id, c.public_id, c.video_id, c.body, c.like_count, c.reply_count, c.pinned,
                   c.edited_at, c.created_at, p.public_id AS parent_public_id,
                   u.account_holder_name, u.public_id AS author_public_id,
                   EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
                          WHERE ur.user_id = u.id AND r.name IN ('ROLE_ADMIN','ROLE_SUPER_ADMIN')) AS author_is_admin,
                   (c.user_id = ?) AS is_owner,
                   EXISTS(SELECT 1 FROM watch_comment_likes cl WHERE cl.comment_id = c.id AND cl.user_id = ?) AS liked_by_viewer
            FROM watch_video_comments c
            JOIN users u ON u.id = c.user_id
            LEFT JOIN watch_video_comments p ON p.id = c.parent_comment_id
            WHERE c.public_id = ?
            """,
            (rs, n) -> mapComment(rs, rs.getObject("parent_public_id", UUID.class)).view(),
            viewerUserId, viewerUserId, commentPublicId
        );
    }

    private void requirePublicVideo(String videoId) {
        if (videoId == null || !videoId.matches("[A-Za-z0-9_-]{11}")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "YOUTUBE_VIDEO_INVALID", "Invalid video identifier.");
        }
        Boolean ok = jdbc.queryForObject(PUBLIC_VIDEO_CHECK, Boolean.class, videoId);
        if (!Boolean.TRUE.equals(ok)) {
            throw new ApiException(HttpStatus.NOT_FOUND, "YOUTUBE_VIDEO_NOT_FOUND", "This video is not available on A Plus TV.");
        }
    }

    private UserEntity requireActiveUser(UUID publicId) {
        if (publicId == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "AUTHENTICATION_REQUIRED", "Sign in to continue.");
        }
        UserEntity user = users.findByPublicId(publicId)
            .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "AUTHENTICATION_REQUIRED", "Sign in to continue."));
        if (user.getStatus() != AccountStatus.ACTIVE || user.getDeletedAt() != null) {
            throw new ApiException(HttpStatus.FORBIDDEN, "ACCOUNT_UNAVAILABLE", "Your account cannot perform this action.");
        }
        return user;
    }

    private long resolveActiveUserId(UUID publicId) {
        if (publicId == null) return -1L;
        return users.findByPublicId(publicId)
            .filter(u -> u.getStatus() == AccountStatus.ACTIVE && u.getDeletedAt() == null)
            .map(UserEntity::getId)
            .orElse(-1L);
    }

    private static RowWithId mapComment(ResultSet rs, UUID parentPublicId) throws SQLException {
        String name = rs.getString("account_holder_name");
        Timestamp editedAt = rs.getTimestamp("edited_at");
        Timestamp createdAt = rs.getTimestamp("created_at");
        CommentView view = new CommentView(
            rs.getObject("public_id", UUID.class),
            rs.getString("video_id"),
            parentPublicId,
            name,
            initials(name),
            rs.getBoolean("author_is_admin") ? "A+ Team" : null,
            rs.getString("body"),
            rs.getInt("like_count"),
            rs.getInt("reply_count"),
            rs.getBoolean("pinned"),
            editedAt != null,
            rs.getBoolean("is_owner"),
            rs.getBoolean("liked_by_viewer"),
            createdAt == null ? Instant.now() : createdAt.toInstant()
        );
        return new RowWithId(rs.getLong("id"), view);
    }

    private static String initials(String name) {
        if (name == null || name.isBlank()) return "AP";
        String[] parts = name.trim().split("\\s+");
        if (parts.length == 1) {
            return parts[0].substring(0, Math.min(2, parts[0].length())).toUpperCase(Locale.ROOT);
        }
        return (parts[0].substring(0, 1) + parts[parts.length - 1].substring(0, 1)).toUpperCase(Locale.ROOT);
    }

    private record RowWithId(long internalId, CommentView view) {}
    private record ParentMeta(long id, String videoId, int replyCount) {}
    private record ParentLookup(long id, UUID publicId, Long parentId, UUID rootPublicId) {}
    private record DeleteMeta(long id, String videoId, long userId, Long parentId, int replyCount) {}
    private record PinMeta(long id, String videoId, boolean pinned) {}

    public record EngagementView(long likeCount, long commentCount, boolean viewerLiked, boolean viewerSaved) {}
    public record ToggleResult(boolean active, long count) {}
    public record CommentView(
        UUID id,
        String videoId,
        UUID parentId,
        String authorName,
        String authorInitials,
        String authorBadge,
        String body,
        int likeCount,
        int replyCount,
        boolean pinned,
        boolean edited,
        boolean isOwner,
        boolean likedByViewer,
        Instant createdAt
    ) {}
    public record CommentPage(List<CommentView> items, String nextCursor, boolean hasMore, long totalCount) {}
}
