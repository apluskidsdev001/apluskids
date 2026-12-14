-- Additive Watch analytics only. Existing content, accounts and media are untouched.
-- No viewer IDs, IP addresses, sessions, events or individual viewing records.
CREATE TABLE watch_video_view_totals (
    youtube_video_id VARCHAR(11) PRIMARY KEY,
    view_count BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT watch_video_id_format CHECK (youtube_video_id ~ '^[A-Za-z0-9_-]{11}$'),
    CONSTRAINT watch_video_view_count_nonnegative CHECK (view_count >= 0)
);
