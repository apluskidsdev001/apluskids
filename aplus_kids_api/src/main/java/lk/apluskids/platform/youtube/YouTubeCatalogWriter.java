package lk.apluskids.platform.youtube;

import static lk.apluskids.platform.youtube.YouTubeModels.*;
import static lk.apluskids.platform.youtube.YouTubeStore.*;
import com.fasterxml.jackson.databind.JsonNode;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

/** Writes remote metadata only. Website overrides are inserted once and never replaced by synchronization. */
@Repository
public class YouTubeCatalogWriter {
    private final JdbcTemplate jdbc;
    private final YouTubeAutoClassifier classifier;
    private final YouTubeCatalogCache cache;

    public YouTubeCatalogWriter(JdbcTemplate jdbc) {
        this(jdbc, null, null);
    }

    @Autowired
    public YouTubeCatalogWriter(JdbcTemplate jdbc, YouTubeAutoClassifier classifier, YouTubeCatalogCache cache) {
        this.jdbc = jdbc;
        this.classifier = classifier;
        this.cache = cache;
    }

    public boolean known(String id) { return Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM youtube_videos WHERE id=?)",Boolean.class,id)); }
    public List<String> videoIds(String channel,String after) { return jdbc.queryForList("SELECT id FROM youtube_videos WHERE channel_id=? AND id>? ORDER BY id LIMIT 50",String.class,channel,after); }
    public String nextPlaylist(String channel,String after) { return jdbc.queryForList("SELECT id FROM youtube_playlists WHERE channel_id=? AND id>? AND title<>'' AND metadata_checked_at>now()-interval '29 days' ORDER BY id LIMIT 1",String.class,channel,after).stream().findFirst().orElse(""); }

    @Transactional
    public Batch videos(Channel channel,List<String> requested,JsonNode response) {
        int imported=0,updated=0,unavailable=0;Set<String> returned=new HashSet<>();
        for(JsonNode item:response.path("items")) {
            String id=item.path("id").asText();if(!id.matches("[A-Za-z0-9_-]{11}") || !requested.contains(id))continue;
            JsonNode snippet=item.path("snippet"),status=item.path("status"),details=item.path("contentDetails");
            // A public playlist can contain other channels' videos; ownership is never inferred from the playlist.
            if(!channel.id().equals(snippet.path("channelId").asText()))continue;
            returned.add(id);boolean existed=known(id);
            String privacy=status.path("privacyStatus").asText("");
            String availability="public".equals(privacy)?"PUBLIC":"private".equals(privacy)?"PRIVATE":"UNAVAILABLE";
            Long views=nullableLong(item.path("statistics").get("viewCount"));
            Boolean kids=status.has("madeForKids")?status.path("madeForKids").asBoolean():null;
            Boolean captions=details.has("caption")?"true".equals(details.path("caption").asText()):null;
            jdbc.update("""
                INSERT INTO youtube_videos(id,channel_id,channel_title,title,description,thumbnails,published_at,duration_seconds,youtube_view_count,tags,embeddable,made_for_kids,captions_available,broadcast_status,availability)
                VALUES (?,?,?,?,?,CAST(? AS jsonb),?,?,?,CAST(? AS jsonb),?,?,?,?,?)
                ON CONFLICT(id) DO UPDATE SET channel_title=EXCLUDED.channel_title,title=EXCLUDED.title,description=EXCLUDED.description,thumbnails=EXCLUDED.thumbnails,published_at=EXCLUDED.published_at,duration_seconds=EXCLUDED.duration_seconds,youtube_view_count=EXCLUDED.youtube_view_count,tags=EXCLUDED.tags,embeddable=EXCLUDED.embeddable,made_for_kids=EXCLUDED.made_for_kids,captions_available=EXCLUDED.captions_available,broadcast_status=EXCLUDED.broadcast_status,availability=EXCLUDED.availability,metadata_checked_at=now(),availability_checked_at=now(),metadata_purged=false,updated_at=now()
                """,id,channel.id(),snippet.path("channelTitle").asText(channel.name()),snippet.path("title").asText(),snippet.path("description").asText(),json(snippet.path("thumbnails")),timestamp(snippet.path("publishedAt").asText()),seconds(details.path("duration").asText()),views,json(snippet.has("tags")?snippet.path("tags"):List.of()),status.path("embeddable").asBoolean(false),kids,captions,snippet.path("liveBroadcastContent").asText("none"),availability);
            jdbc.update("INSERT INTO youtube_video_overrides(video_id,published) VALUES (?,?) ON CONFLICT DO NOTHING",id,channel.autoPublish());
            if(!existed && !channel.defaultCategoryId().isBlank())jdbc.update("INSERT INTO youtube_video_categories(video_id,category_id,category_name) VALUES (?,?,?) ON CONFLICT DO NOTHING",id,channel.defaultCategoryId(),channel.defaultCategoryName());
            if (classifier != null) classifier.classifyVideoIfAutomatic(id);
            // Do not retain site tracking for a video whose children's status changed or is unknown.
            if(!Boolean.FALSE.equals(kids))jdbc.update("DELETE FROM watch_video_view_totals WHERE youtube_video_id=?",id);
            if(existed)updated++;else imported++;
            if(!"PUBLIC".equals(availability))unavailable++;
        }
        for(String id:requested)if(!returned.contains(id)) {
            unavailable+=jdbc.update("UPDATE youtube_videos SET availability='UNAVAILABLE',availability_checked_at=now(),updated_at=now() WHERE id=? AND channel_id=? AND availability<>'UNAVAILABLE'",id,channel.id());
        }
        if (cache != null) cache.invalidateAll();
        return new Batch(imported,updated,unavailable);
    }

    public void playlists(Channel channel,JsonNode response) {
        for(JsonNode item:response.path("items")) {
            JsonNode snippet=item.path("snippet");if(!channel.id().equals(snippet.path("channelId").asText()))continue;
            jdbc.update("INSERT INTO youtube_playlists(id,channel_id,title,description,thumbnails,published_at) VALUES (?,?,?,?,CAST(? AS jsonb),?) ON CONFLICT(id) DO UPDATE SET title=EXCLUDED.title,description=EXCLUDED.description,thumbnails=EXCLUDED.thumbnails,published_at=EXCLUDED.published_at,metadata_checked_at=now()",item.path("id").asText(),channel.id(),snippet.path("title").asText(),snippet.path("description").asText(),json(snippet.path("thumbnails")),timestamp(snippet.path("publishedAt").asText()));
        }
        if (cache != null) cache.invalidateAll();
    }
    public void channelMetadata(Channel channel,JsonNode response){JsonNode item=response.path("items").path(0);if(!channel.id().equals(item.path("id").asText()))return;JsonNode snippet=item.path("snippet");jdbc.update("UPDATE youtube_channels SET name=?,handle=?,thumbnail_url=?,metadata_checked_at=now(),updated_at=now() WHERE id=?",snippet.path("title").asText(),snippet.path("customUrl").asText(),thumbnail(snippet.path("thumbnails")),channel.id()); if (cache != null) cache.invalidateAll();}
    public void playlistMembers(Channel channel,String playlist,JsonNode response,UUID job,boolean finished) {
        Set<String> touched = new HashSet<>();
        for(JsonNode item:response.path("items")) {
            String id=item.path("contentDetails").path("videoId").asText();
            int changed = jdbc.update("INSERT INTO youtube_playlist_videos(playlist_id,video_id,position,seen_in_job) SELECT ?,id,?,? FROM youtube_videos WHERE id=? AND channel_id=? ON CONFLICT(playlist_id,video_id) DO UPDATE SET position=EXCLUDED.position,seen_in_job=EXCLUDED.seen_in_job",playlist,item.path("snippet").path("position").asInt(),job,id,channel.id());
            if (changed > 0) touched.add(id);
        }
        if(finished)jdbc.update("DELETE FROM youtube_playlist_videos WHERE playlist_id=? AND seen_in_job IS DISTINCT FROM ?",playlist,job);
        if (classifier != null) {
            for (String videoId : touched) classifier.classifyVideoIfAutomatic(videoId);
        }
        if (cache != null) cache.invalidateAll();
    }
    /** API metadata is hidden before 30 days and removed at the retention boundary; manual choices and IDs survive. */
    @Transactional
    public void purgeExpiredMetadata() {
        jdbc.update("UPDATE youtube_videos SET title='',description='',channel_title='',thumbnails='{}',tags='[]',published_at=NULL,duration_seconds=0,youtube_view_count=NULL,embeddable=false,made_for_kids=NULL,captions_available=NULL,availability='STALE',metadata_purged=true,updated_at=now() WHERE metadata_checked_at<=now()-interval '30 days' AND NOT metadata_purged");
        jdbc.update("UPDATE youtube_playlists SET title='',description='',thumbnails='{}',published_at=NULL WHERE metadata_checked_at<=now()-interval '30 days'");
        jdbc.update("UPDATE youtube_channels SET name='',handle='',thumbnail_url='' WHERE metadata_checked_at<=now()-interval '30 days'");
        jdbc.update("DELETE FROM youtube_playlist_videos pv USING youtube_playlists p WHERE pv.playlist_id=p.id AND p.metadata_checked_at<=now()-interval '30 days'");
        jdbc.update("DELETE FROM watch_video_view_totals w USING youtube_videos v WHERE w.youtube_video_id=v.id AND (v.made_for_kids IS DISTINCT FROM false OR v.metadata_purged)");
        if (cache != null) cache.invalidateAll();
    }
    static long seconds(String duration) { try{return Math.max(0,Duration.parse(duration).getSeconds());}catch(Exception e){return 0;} }
    static Long nullableLong(JsonNode value) {try{return value==null||value.isNull()?null:Math.max(0,Long.parseLong(value.asText()));}catch(NumberFormatException e){return null;} }
    static Timestamp timestamp(String value) {try{return Timestamp.from(Instant.parse(value));}catch(Exception e){return null;} }
}
