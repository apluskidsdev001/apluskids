-- V65: YouTube-style Watch experience (Shorts, Playlists, Auto-Categorization, Comments, Likes, Saved),
-- high-scale keyset/catalog indexes, and frictionless Quick-Mobile registration with deferred email verification.

-- 1. Allow mobile-first accounts without an initial email; keep non-null emails strictly unique.
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
DROP INDEX IF EXISTS uq_users_email_lower;
CREATE UNIQUE INDEX uq_users_email_lower
    ON users (lower(email))
    WHERE email IS NOT NULL AND btrim(email) <> '';

ALTER TABLE users ADD COLUMN IF NOT EXISTS pending_email VARCHAR(254);
ALTER TABLE users ADD COLUMN IF NOT EXISTS hometown VARCHAR(120);
ALTER TABLE users ADD COLUMN IF NOT EXISTS registration_channel VARCHAR(24) NOT NULL DEFAULT 'FULL_EMAIL';

-- 2. Manual override protection flags & denormalized high-scale engagement counters on YouTube catalog.
ALTER TABLE youtube_video_overrides
    ADD COLUMN IF NOT EXISTS manual_type_override BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE youtube_video_overrides
    ADD COLUMN IF NOT EXISTS manual_category_override BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE youtube_videos
    ADD COLUMN IF NOT EXISTS site_like_count BIGINT NOT NULL DEFAULT 0 CHECK (site_like_count >= 0);
ALTER TABLE youtube_videos
    ADD COLUMN IF NOT EXISTS site_comment_count BIGINT NOT NULL DEFAULT 0 CHECK (site_comment_count >= 0);

-- 3. High-scale catalog partial & composite indexes (keep filtered queries <5ms at 100k+ videos).
CREATE INDEX IF NOT EXISTS idx_yt_overrides_public_type
    ON youtube_video_overrides (video_type, video_id)
    WHERE published AND NOT hidden;

CREATE INDEX IF NOT EXISTS idx_yt_videos_public_published
    ON youtube_videos (published_at DESC NULLS LAST, id)
    WHERE availability = 'PUBLIC' AND NOT metadata_purged;

CREATE INDEX IF NOT EXISTS idx_yt_videos_public_views
    ON youtube_videos (youtube_view_count DESC NULLS LAST, id)
    WHERE availability = 'PUBLIC' AND NOT metadata_purged;

CREATE INDEX IF NOT EXISTS idx_yt_playlist_videos_pos
    ON youtube_playlist_videos (playlist_id, position ASC, video_id);

-- 4. Watch Comments, Replies, Likes, Watch Later, and Moderation Reports.
CREATE TABLE IF NOT EXISTS watch_video_comments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    public_id UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    video_id VARCHAR(11) NOT NULL REFERENCES youtube_videos(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    parent_comment_id BIGINT REFERENCES watch_video_comments(id) ON DELETE CASCADE,
    body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1500),
    like_count INTEGER NOT NULL DEFAULT 0 CHECK (like_count >= 0),
    reply_count INTEGER NOT NULL DEFAULT 0 CHECK (reply_count >= 0),
    pinned BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(16) NOT NULL DEFAULT 'VISIBLE' CHECK (status IN ('VISIBLE', 'HIDDEN', 'DELETED')),
    edited_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Keyset pagination indexes for Top & Newest top-level comments and chronological replies.
CREATE INDEX IF NOT EXISTS idx_watch_comments_video_top
    ON watch_video_comments (video_id, pinned DESC, like_count DESC, id DESC)
    WHERE parent_comment_id IS NULL AND status = 'VISIBLE';

CREATE INDEX IF NOT EXISTS idx_watch_comments_video_newest
    ON watch_video_comments (video_id, pinned DESC, created_at DESC, id DESC)
    WHERE parent_comment_id IS NULL AND status = 'VISIBLE';

CREATE INDEX IF NOT EXISTS idx_watch_comments_parent
    ON watch_video_comments (parent_comment_id, created_at ASC, id ASC)
    WHERE parent_comment_id IS NOT NULL AND status = 'VISIBLE';

CREATE INDEX IF NOT EXISTS idx_watch_comments_user
    ON watch_video_comments (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS watch_comment_likes (
    comment_id BIGINT NOT NULL REFERENCES watch_video_comments(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (comment_id, user_id)
);

CREATE TABLE IF NOT EXISTS watch_video_likes (
    video_id VARCHAR(11) NOT NULL REFERENCES youtube_videos(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (video_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_watch_video_likes_user
    ON watch_video_likes (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS watch_saved_videos (
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    video_id VARCHAR(11) NOT NULL REFERENCES youtube_videos(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, video_id)
);

CREATE INDEX IF NOT EXISTS idx_watch_saved_videos_user
    ON watch_saved_videos (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS watch_comment_reports (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    comment_id BIGINT NOT NULL REFERENCES watch_video_comments(id) ON DELETE CASCADE,
    reporter_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reason VARCHAR(64) NOT NULL,
    details VARCHAR(300) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (comment_id, reporter_user_id)
);

-- 5. Zero-quota smart backfill of existing synced YouTube videos:
--    a) Classify Trailers and Shorts without disturbing any manually customized overrides.
UPDATE youtube_video_overrides o
SET video_type = CASE
    WHEN EXISTS (
        SELECT 1 FROM youtube_playlist_videos pv
        JOIN youtube_playlists p ON p.id = pv.playlist_id
        WHERE pv.video_id = v.id
          AND p.title ~* '(trailer|teaser|promo)'
    ) OR v.title ~* '\m(trailer|teaser|promo|coming soon)\M'
        THEN 'Trailer'
    WHEN EXISTS (
        SELECT 1 FROM youtube_playlist_videos pv
        JOIN youtube_playlists p ON p.id = pv.playlist_id
        WHERE pv.video_id = v.id
          AND p.title ~* '\mshorts?\M'
    ) OR v.title ~* '#shorts?\M'
      OR v.description ~* '#shorts?\M'
      OR v.tags::text ~* '"#?shorts?"'
      OR (v.duration_seconds BETWEEN 1 AND 60)
        THEN 'Short'
    ELSE 'Program'
END,
updated_at = now()
FROM youtube_videos v
WHERE o.video_id = v.id
  AND NOT o.manual_type_override
  AND NOT v.metadata_purged;

--    b) Auto-assign canonical Watch categories from playlists + Sinhala/English metadata
--       only for videos that do not yet have manual category overrides.
WITH video_context AS (
    SELECT
        v.id AS video_id,
        coalesce(
            (SELECT string_agg(p.title, ' | ')
             FROM youtube_playlist_videos pv
             JOIN youtube_playlists p ON p.id = pv.playlist_id
             WHERE pv.video_id = v.id),
            ''
        ) AS pl_titles,
        coalesce(v.title, '') || ' ' || coalesce(v.description, '') || ' ' || coalesce(v.tags::text, '') AS meta_text
    FROM youtube_videos v
    JOIN youtube_video_overrides o ON o.video_id = v.id
    WHERE NOT o.manual_category_override
      AND NOT v.metadata_purged
      AND NOT EXISTS (SELECT 1 FROM youtube_video_categories existing WHERE existing.video_id = v.id)
),
matched AS (
    SELECT video_id, 'stories'::text AS category_id, 'Stories'::text AS category_name
    FROM video_context
    WHERE pl_titles ~* '(stor|katha|kathandara|dobby|ekomath|poth pincha|කතා|කතන්දර|පොත් පිංච|එකෝමත්)'
       OR meta_text ~* '(kathandara|story time|bedtime story|jathaka|කතාව|කතාන්දර|ජාතක|කතන්දර)'
    UNION ALL
    SELECT video_id, 'education', 'Education'
    FROM video_context
    WHERE pl_titles ~* '(learn|french|dictation|guru gedara|alphabet|viruddha|tamil plus|english|samana pada|prasthawa|hoda purudu|hodiya|akurata|chooty teacher|knowledge|tips lab|gadget|maker space|craft|art plus|documentary|plus word|ශිෂ්‍යත්ව|විරුද්ධ|සමාන පද|ප්‍රස්ථාව|හොද පුරුදු|පාට ඉගෙන|දළදා|සද්ධර්ම)'
       OR meta_text ~* '(ශිෂ්‍යත්ව|ඉගෙන|පාඩම|හෝඩිය|alphabet|dictation|english lesson|science|math|craft|diy|art plus|tips lab|maker space|good habits)'
    UNION ALL
    SELECT video_id, 'songs', 'Songs & Rhymes'
    FROM video_context
    WHERE pl_titles ~* '(song|rhyme|jam room|poem|rhythm|concert|ගීත|සිංදු|කවි)'
       OR meta_text ~* '(nursery rhyme|kids song|lama gee|ළමා ගී|ගීතය|සිංදු|කවි|jam room)'
    UNION ALL
    SELECT video_id, 'events', 'Events'
    FROM video_context
    WHERE pl_titles ~* '(anniversary|nakath|wesak|avrudu|avurudu|new year|mother|poson|christmas|pongle|birthday|important days|ada avilla|coverage|special|winners|havelock|අද ඇවිල්ලා|අවුරුදු|වෙසක්|පොසොන්|නැකැත්|උපන්දින)'
       OR meta_text ~* '(wesak|vesak|poson|avurudu|christmas|new year|anniversary|mother''s day|වෙසක්|පොසොන්|අවුරුදු|උපන්දින)'
    UNION ALL
    SELECT video_id, 'tv-programs', 'TV Programs'
    FROM video_context
    WHERE pl_titles ~* '(fun factory|purohitha|tie tie|my pet|travel plus|kids champ|little icon|dagakara|hedakara|kids gym|sport|milo|bench talk|chat with|ayubowewa|lunch box|jivithayata|daru patiya|kids fashion|lokkange|trailer|පුරෝහිත|මාමා|පොඩ්ඩා|ජිවිතයට|දරුපැටියා|ලොක්කන්ගේ)'
)
INSERT INTO youtube_video_categories (video_id, category_id, category_name)
SELECT DISTINCT video_id, category_id, category_name FROM matched
ON CONFLICT DO NOTHING;

-- Fallback: ensure every remaining uncategorized public video gets 'tv-programs' so no video is orphaned.
INSERT INTO youtube_video_categories (video_id, category_id, category_name)
SELECT v.id, 'tv-programs', 'TV Programs'
FROM youtube_videos v
JOIN youtube_video_overrides o ON o.video_id = v.id
WHERE NOT o.manual_category_override
  AND NOT v.metadata_purged
  AND NOT EXISTS (SELECT 1 FROM youtube_video_categories existing WHERE existing.video_id = v.id)
ON CONFLICT DO NOTHING;
