package lk.apluskids.platform.youtube;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Deterministic, zero-API-quota Sinhala & English classifier that maps synced YouTube videos
 * into video_type (Program / Short / Trailer) and canonical Watch categories using playlist titles,
 * video title/description/tags, and duration. Never overwrites manual admin overrides.
 */
@Service
public class YouTubeAutoClassifier {
    private static final Pattern TRAILER_PLAYLIST = Pattern.compile("(trailer|teaser|promo)", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    private static final Pattern TRAILER_TITLE = Pattern.compile("\\b(trailer|teaser|promo|coming soon)\\b", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    private static final Pattern SHORTS_PLAYLIST = Pattern.compile("\\bshorts?\\b", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    private static final Pattern SHORTS_MARKER = Pattern.compile("#shorts?\\b|\"#?shorts?\"", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    private static final Pattern STORIES_PL = Pattern.compile("(stor|katha|kathandara|dobby|ekomath|poth pincha|කතා|කතන්දර|පොත් පිංච|එකෝමත්)", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    private static final Pattern STORIES_META = Pattern.compile("(kathandara|story time|bedtime story|jathaka|කතාව|කතාන්දර|ජාතක|කතන්දර)", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    private static final Pattern EDUCATION_PL = Pattern.compile("(learn|french|dictation|guru gedara|alphabet|viruddha|tamil plus|english|samana pada|prasthawa|hoda purudu|hodiya|akurata|chooty teacher|knowledge|tips lab|gadget|maker space|craft|art plus|documentary|plus word|ශිෂ්‍යත්ව|විරුද්ධ|සමාන පද|ප්‍රස්ථාව|හොද පුරුදු|පාට ඉගෙන|දළදා|සද්ධර්ම)", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    private static final Pattern EDUCATION_META = Pattern.compile("(ශිෂ්‍යත්ව|ඉගෙන|පාඩම|හෝඩිය|alphabet|dictation|english lesson|science|math|craft|diy|art plus|tips lab|maker space|good habits)", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    private static final Pattern SONGS_PL = Pattern.compile("(song|rhyme|jam room|poem|rhythm|concert|ගීත|සිංදු|කවි)", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    private static final Pattern SONGS_META = Pattern.compile("(nursery rhyme|kids song|lama gee|ළමා ගී|ගීතය|සිංදු|කවි|jam room)", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    private static final Pattern EVENTS_PL = Pattern.compile("(anniversary|nakath|wesak|avrudu|avurudu|new year|mother|poson|christmas|pongle|birthday|important days|ada avilla|coverage|special|winners|havelock|අද ඇවිල්ලා|අවුරුදු|වෙසක්|පොසොන්|නැකැත්|උපන්දින)", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    private static final Pattern EVENTS_META = Pattern.compile("(wesak|vesak|poson|avurudu|christmas|new year|anniversary|mother's day|වෙසක්|පොසොන්|අවුරුදු|උපන්දින)", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    private final JdbcTemplate jdbc;

    public YouTubeAutoClassifier(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public static String classifyType(String playlistTitles, String title, String description, String tagsJson, long durationSeconds) {
        String pl = safe(playlistTitles);
        String t = safe(title);
        String d = safe(description);
        String tags = safe(tagsJson);
        if (TRAILER_PLAYLIST.matcher(pl).find() || TRAILER_TITLE.matcher(t).find()) {
            return "Trailer";
        }
        if (SHORTS_PLAYLIST.matcher(pl).find()
            || SHORTS_MARKER.matcher(t).find()
            || SHORTS_MARKER.matcher(d).find()
            || SHORTS_MARKER.matcher(tags).find()
            || (durationSeconds >= 1 && durationSeconds <= 60)) {
            return "Short";
        }
        return "Program";
    }

    public static Map<String, String> classifyCategories(String playlistTitles, String title, String description, String tagsJson) {
        String pl = safe(playlistTitles);
        String meta = safe(title) + " " + safe(description) + " " + safe(tagsJson);
        Map<String, String> categories = new LinkedHashMap<>();

        if (STORIES_PL.matcher(pl).find() || STORIES_META.matcher(meta).find()) {
            categories.put("stories", "Stories");
        }
        if (EDUCATION_PL.matcher(pl).find() || EDUCATION_META.matcher(meta).find()) {
            categories.put("education", "Education");
        }
        if (SONGS_PL.matcher(pl).find() || SONGS_META.matcher(meta).find()) {
            categories.put("songs", "Songs & Rhymes");
        }
        if (EVENTS_PL.matcher(pl).find() || EVENTS_META.matcher(meta).find()) {
            categories.put("events", "Events");
        }
        if (categories.isEmpty()) {
            categories.put("tv-programs", "TV Programs");
        }
        return categories;
    }

    @Transactional
    public void classifyVideoIfAutomatic(String videoId) {
        if (videoId == null || videoId.isBlank()) return;
        List<VideoClassificationInput> rows = jdbc.query("""
            SELECT v.id, v.title, v.description, v.tags::text AS tags_text, v.duration_seconds,
                   o.manual_type_override, o.manual_category_override,
                   COALESCE(c.default_category_id, '') AS default_category_id,
                   COALESCE(c.default_category_name, '') AS default_category_name,
                   COALESCE((SELECT string_agg(p.title, ' | ')
                             FROM youtube_playlist_videos pv
                             JOIN youtube_playlists p ON p.id = pv.playlist_id
                             WHERE pv.video_id = v.id), '') AS playlist_titles
            FROM youtube_videos v
            JOIN youtube_channels c ON c.id = v.channel_id
            JOIN youtube_video_overrides o ON o.video_id = v.id
            WHERE v.id = ? AND NOT v.metadata_purged
            """,
            (rs, n) -> new VideoClassificationInput(
                rs.getString("id"),
                rs.getString("title"),
                rs.getString("description"),
                rs.getString("tags_text"),
                rs.getLong("duration_seconds"),
                rs.getBoolean("manual_type_override"),
                rs.getBoolean("manual_category_override"),
                rs.getString("default_category_id"),
                rs.getString("default_category_name"),
                rs.getString("playlist_titles")
            ),
            videoId
        );
        if (rows.isEmpty()) return;
        applyClassification(rows.getFirst());
    }

    @Transactional
    public ReclassifyResult reclassifyAllAutomatic() {
        List<VideoClassificationInput> rows = jdbc.query("""
            SELECT v.id, v.title, v.description, v.tags::text AS tags_text, v.duration_seconds,
                   o.manual_type_override, o.manual_category_override,
                   COALESCE(c.default_category_id, '') AS default_category_id,
                   COALESCE(c.default_category_name, '') AS default_category_name,
                   COALESCE((SELECT string_agg(p.title, ' | ')
                             FROM youtube_playlist_videos pv
                             JOIN youtube_playlists p ON p.id = pv.playlist_id
                             WHERE pv.video_id = v.id), '') AS playlist_titles
            FROM youtube_videos v
            JOIN youtube_channels c ON c.id = v.channel_id
            JOIN youtube_video_overrides o ON o.video_id = v.id
            WHERE NOT v.metadata_purged
              AND (NOT o.manual_type_override OR NOT o.manual_category_override)
            """,
            (rs, n) -> new VideoClassificationInput(
                rs.getString("id"),
                rs.getString("title"),
                rs.getString("description"),
                rs.getString("tags_text"),
                rs.getLong("duration_seconds"),
                rs.getBoolean("manual_type_override"),
                rs.getBoolean("manual_category_override"),
                rs.getString("default_category_id"),
                rs.getString("default_category_name"),
                rs.getString("playlist_titles")
            )
        );
        int shorts = 0, trailers = 0, programs = 0, categorized = 0;
        for (VideoClassificationInput row : rows) {
            String type = applyClassification(row);
            if ("Short".equals(type)) shorts++;
            else if ("Trailer".equals(type)) trailers++;
            else programs++;
            if (!row.manualCategoryOverride()) categorized++;
        }
        return new ReclassifyResult(rows.size(), shorts, trailers, programs, categorized);
    }

    private String applyClassification(VideoClassificationInput row) {
        String resolvedType = classifyType(row.playlistTitles(), row.title(), row.description(), row.tagsText(), row.durationSeconds());
        if (!row.manualTypeOverride()) {
            jdbc.update(
                "UPDATE youtube_video_overrides SET video_type = ?, updated_at = now() WHERE video_id = ? AND NOT manual_type_override AND video_type <> ?",
                resolvedType, row.id(), resolvedType
            );
        }
        if (!row.manualCategoryOverride()) {
            Map<String, String> categories = new LinkedHashMap<>();
            if (row.defaultCategoryId() != null && !row.defaultCategoryId().isBlank()) {
                categories.put(row.defaultCategoryId(), row.defaultCategoryName() == null || row.defaultCategoryName().isBlank() ? row.defaultCategoryId() : row.defaultCategoryName());
            } else {
                categories.putAll(classifyCategories(row.playlistTitles(), row.title(), row.description(), row.tagsText()));
            }
            jdbc.update("DELETE FROM youtube_video_categories WHERE video_id = ?", row.id());
            List<Object[]> batch = new ArrayList<>(categories.size());
            for (Map.Entry<String, String> entry : categories.entrySet()) {
                batch.add(new Object[]{row.id(), entry.getKey(), entry.getValue()});
            }
            jdbc.batchUpdate(
                "INSERT INTO youtube_video_categories(video_id, category_id, category_name) VALUES (?,?,?) ON CONFLICT DO NOTHING",
                batch
            );
        }
        return resolvedType;
    }

    private static String safe(String value) {
        return value == null ? "" : value.toLowerCase(Locale.ROOT);
    }

    private record VideoClassificationInput(
        String id,
        String title,
        String description,
        String tagsText,
        long durationSeconds,
        boolean manualTypeOverride,
        boolean manualCategoryOverride,
        String defaultCategoryId,
        String defaultCategoryName,
        String playlistTitles
    ) {}

    public record ReclassifyResult(int scanned, int shorts, int trailers, int programs, int categorized) {}
}
