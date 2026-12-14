package lk.apluskids.platform.sitecontent;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
class WatchVideoViewRepository {
    static final String INCREMENT_SQL = """
        INSERT INTO watch_video_view_totals (youtube_video_id, view_count)
        VALUES (?, 1)
        ON CONFLICT (youtube_video_id)
        DO UPDATE SET view_count = watch_video_view_totals.view_count + 1
        RETURNING view_count
        """;
    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate named;

    WatchVideoViewRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
        this.named = new NamedParameterJdbcTemplate(jdbc);
    }

    long increment(String youtubeId) {
        Long count = jdbc.queryForObject(INCREMENT_SQL, Long.class, youtubeId);
        if (count == null) throw new IllegalStateException("No view total returned");
        return count;
    }

    Map<String, Long> totals(List<String> ids) {
        Map<String, Long> totals = new LinkedHashMap<>();
        ids.forEach(id -> totals.put(id, 0L));
        if (ids.isEmpty()) return totals;
        named.query("SELECT youtube_video_id, view_count FROM watch_video_view_totals WHERE youtube_video_id IN (:ids)",
            Map.of("ids", ids), (RowCallbackHandler) row -> totals.put(row.getString("youtube_video_id"), row.getLong("view_count")));
        return totals;
    }
}
