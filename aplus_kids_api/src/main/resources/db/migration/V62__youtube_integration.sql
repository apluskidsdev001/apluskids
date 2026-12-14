-- Additive YouTube metadata integration. No existing tables or rows are changed.
CREATE TABLE youtube_api_configurations (
    id UUID PRIMARY KEY,
    label VARCHAR(120) NOT NULL,
    encrypted_key TEXT NOT NULL,
    key_suffix VARCHAR(4) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    daily_quota_limit INTEGER NOT NULL DEFAULT 9000 CHECK (daily_quota_limit BETWEEN 50 AND 1000000),
    connection_status VARCHAR(24) NOT NULL DEFAULT 'VALID',
    tested_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE youtube_channels (
    id VARCHAR(24) PRIMARY KEY,
    name TEXT NOT NULL,
    handle TEXT NOT NULL DEFAULT '',
    thumbnail_url TEXT NOT NULL DEFAULT '',
    uploads_playlist_id TEXT NOT NULL,
    api_configuration_id UUID NOT NULL REFERENCES youtube_api_configurations(id) ON DELETE RESTRICT,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    public_visible BOOLEAN NOT NULL DEFAULT TRUE,
    auto_publish BOOLEAN NOT NULL DEFAULT TRUE,
    default_category_id TEXT NOT NULL DEFAULT '',
    default_category_name TEXT NOT NULL DEFAULT '',
    initial_import_complete BOOLEAN NOT NULL DEFAULT FALSE,
    metadata_checked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_new_sync_at TIMESTAMPTZ,
    last_metadata_sync_at TIMESTAMPTZ,
    last_availability_sync_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX youtube_channels_config_idx ON youtube_channels(api_configuration_id);
CREATE TABLE youtube_videos (
    id VARCHAR(11) PRIMARY KEY CHECK (id ~ '^[A-Za-z0-9_-]{11}$'),
    channel_id VARCHAR(24) NOT NULL REFERENCES youtube_channels(id) ON DELETE RESTRICT,
    channel_title TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    thumbnails JSONB NOT NULL DEFAULT '{}'::jsonb,
    published_at TIMESTAMPTZ,
    duration_seconds BIGINT NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
    youtube_view_count BIGINT CHECK (youtube_view_count >= 0),
    tags JSONB NOT NULL DEFAULT '[]'::jsonb,
    embeddable BOOLEAN NOT NULL DEFAULT FALSE,
    made_for_kids BOOLEAN,
    captions_available BOOLEAN,
    broadcast_status VARCHAR(20) NOT NULL DEFAULT 'none',
    availability VARCHAR(20) NOT NULL DEFAULT 'PUBLIC' CHECK (availability IN ('PUBLIC','PRIVATE','UNAVAILABLE','STALE')),
    metadata_checked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    availability_checked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    metadata_purged BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    search_document TSVECTOR GENERATED ALWAYS AS (to_tsvector('simple', title || ' ' || description || ' ' || channel_title)) STORED
);
CREATE INDEX youtube_videos_published_idx ON youtube_videos(published_at DESC, id);
CREATE INDEX youtube_videos_channel_idx ON youtube_videos(channel_id, published_at DESC, id);
CREATE INDEX youtube_videos_views_idx ON youtube_videos(youtube_view_count DESC NULLS LAST, id);
CREATE INDEX youtube_videos_search_idx ON youtube_videos USING GIN(search_document);
CREATE INDEX youtube_videos_refresh_idx ON youtube_videos(channel_id, metadata_checked_at, id);
CREATE INDEX youtube_videos_availability_idx ON youtube_videos(channel_id, availability_checked_at, id);
CREATE TABLE youtube_video_overrides (
    video_id VARCHAR(11) PRIMARY KEY REFERENCES youtube_videos(id) ON DELETE RESTRICT,
    published BOOLEAN NOT NULL DEFAULT FALSE,
    hidden BOOLEAN NOT NULL DEFAULT FALSE,
    featured BOOLEAN NOT NULL DEFAULT FALSE,
    featured_order INTEGER NOT NULL DEFAULT 0 CHECK (featured_order >= 0),
    programme_id TEXT NOT NULL DEFAULT '',
    programme_name TEXT NOT NULL DEFAULT '',
    custom_title TEXT,
    custom_description TEXT,
    video_type VARCHAR(12) NOT NULL DEFAULT 'Program' CHECK (video_type IN ('Program','Trailer','Short')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX youtube_overrides_featured_idx ON youtube_video_overrides(featured, featured_order, video_id);
-- Existing categories/programmes are managed in published CMS JSON. Their stable
-- CMS identifiers are referenced here without altering the existing CMS schema.
CREATE TABLE youtube_video_categories (
    video_id VARCHAR(11) NOT NULL REFERENCES youtube_videos(id) ON DELETE RESTRICT,
    category_id TEXT NOT NULL,
    category_name TEXT NOT NULL,
    PRIMARY KEY(video_id, category_id)
);
CREATE INDEX youtube_video_categories_filter_idx ON youtube_video_categories(category_id, video_id);
CREATE TABLE youtube_playlists (
    id TEXT PRIMARY KEY,
    channel_id VARCHAR(24) NOT NULL REFERENCES youtube_channels(id) ON DELETE RESTRICT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    thumbnails JSONB NOT NULL DEFAULT '{}'::jsonb,
    published_at TIMESTAMPTZ,
    metadata_checked_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX youtube_playlists_channel_idx ON youtube_playlists(channel_id);
CREATE TABLE youtube_playlist_videos (
    playlist_id TEXT NOT NULL REFERENCES youtube_playlists(id) ON DELETE CASCADE,
    video_id VARCHAR(11) NOT NULL REFERENCES youtube_videos(id) ON DELETE RESTRICT,
    position INTEGER NOT NULL DEFAULT 0,
    seen_in_job UUID,
    PRIMARY KEY(playlist_id, video_id)
);
CREATE INDEX youtube_playlist_videos_reverse_idx ON youtube_playlist_videos(video_id, playlist_id);
CREATE TABLE youtube_sync_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    new_video_interval_minutes INTEGER NOT NULL DEFAULT 5 CHECK (new_video_interval_minutes IN (1,5,10,15,30,60)),
    metadata_interval_hours INTEGER NOT NULL DEFAULT 12 CHECK (metadata_interval_hours BETWEEN 1 AND 168),
    availability_interval_hours INTEGER NOT NULL DEFAULT 24 CHECK (availability_interval_hours BETWEEN 1 AND 168),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO youtube_sync_settings(id) VALUES (1);
CREATE TABLE youtube_sync_jobs (
    id UUID PRIMARY KEY,
    channel_id VARCHAR(24) NOT NULL REFERENCES youtube_channels(id) ON DELETE RESTRICT,
    mode VARCHAR(16) NOT NULL CHECK (mode IN ('NEW','HISTORY','METADATA','AVAILABILITY','PLAYLISTS','VIDEO')),
    video_id VARCHAR(11),
    status VARCHAR(16) NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED','RUNNING','RETRY','SUCCEEDED','FAILED')),
    cursor JSONB NOT NULL DEFAULT '{}'::jsonb,
    imported_count INTEGER NOT NULL DEFAULT 0,
    updated_count INTEGER NOT NULL DEFAULT 0,
    unavailable_count INTEGER NOT NULL DEFAULT 0,
    api_units INTEGER NOT NULL DEFAULT 0,
    attempts INTEGER NOT NULL DEFAULT 0,
    last_error_code VARCHAR(48),
    last_error_message TEXT,
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    lease_until TIMESTAMPTZ,
    worker_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    started_at TIMESTAMPTZ,
    finished_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX youtube_sync_one_running_channel_idx ON youtube_sync_jobs(channel_id) WHERE status IN ('RUNNING','RETRY');
CREATE UNIQUE INDEX youtube_sync_queued_request_idx ON youtube_sync_jobs(channel_id,mode,COALESCE(video_id,'')) WHERE status='QUEUED';
CREATE INDEX youtube_sync_claim_idx ON youtube_sync_jobs(next_attempt_at, created_at) WHERE status IN ('QUEUED','RUNNING','RETRY');
CREATE INDEX youtube_sync_history_idx ON youtube_sync_jobs(created_at DESC);
CREATE TABLE youtube_sync_logs (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    job_id UUID NOT NULL REFERENCES youtube_sync_jobs(id) ON DELETE RESTRICT,
    channel_id VARCHAR(24) NOT NULL REFERENCES youtube_channels(id) ON DELETE RESTRICT,
    status VARCHAR(20) NOT NULL,
    imported_count INTEGER NOT NULL DEFAULT 0,
    updated_count INTEGER NOT NULL DEFAULT 0,
    unavailable_count INTEGER NOT NULL DEFAULT 0,
    api_units INTEGER NOT NULL DEFAULT 0,
    duration_ms BIGINT NOT NULL DEFAULT 0,
    message TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX youtube_sync_logs_job_idx ON youtube_sync_logs(job_id, created_at DESC);
CREATE TABLE youtube_quota_usage (
    api_configuration_id UUID NOT NULL REFERENCES youtube_api_configurations(id) ON DELETE CASCADE,
    quota_day DATE NOT NULL,
    units INTEGER NOT NULL DEFAULT 0 CHECK (units >= 0),
    PRIMARY KEY(api_configuration_id, quota_day)
);
