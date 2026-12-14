-- Multilingual substring, Unicode, and typo-tolerant fuzzy search acceleration for Watch videos.
-- pg_trgm is a trusted PostgreSQL contrib extension (no superuser required on PG 13+).
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS youtube_videos_title_trgm_idx
    ON youtube_videos USING GIN (lower(title) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS youtube_videos_desc_trgm_idx
    ON youtube_videos USING GIN (lower(description) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS youtube_videos_channel_trgm_idx
    ON youtube_videos USING GIN (lower(channel_title) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS youtube_overrides_custom_title_trgm_idx
    ON youtube_video_overrides USING GIN (lower(COALESCE(custom_title, '')) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS youtube_overrides_programme_trgm_idx
    ON youtube_video_overrides USING GIN (lower(programme_name) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS youtube_playlists_title_trgm_idx
    ON youtube_playlists USING GIN (lower(title) gin_trgm_ops);
