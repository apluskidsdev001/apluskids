# YouTube Integration and Watch page

This implementation is local. It has not been deployed or pushed to GitHub. No real YouTube API key or channel is seeded. Restart the local backend with the updated source to apply the new Flyway migrations; the running development backend was left running during implementation.

## What is implemented

- A database-backed Watch library with server-rendered featured artwork and popular videos, search, category/channel/playlist filters, Latest/Oldest/Most viewed/Featured sorting, and bounded pagination. Desktop shows up to five cards per row; tablet and phone layouts reduce to three, two or one.
- Direct `/watch/{youtubeVideoId}/` pages with a deferred official YouTube player, full description, publication date, channel, share control, related videos, Up Next and voluntary YouTube links. Non-embeddable and player-error states provide a fallback without redirecting visitors.
- The existing weekly TV schedule and programme assignments. The public main navbar, logo, login and Live controls are not redesigned by this integration.
- `/admin/youtube/`: Overview, API keys, Channels, Videos, Sync settings and History. The existing Watch editor retains headings, layout switches, categories and timetable controls. Imported featured selections/order are controlled in YouTube Integration → Videos. Manual CMS video picks remain in place until a channel is connected; connecting a channel switches the public library to synchronized data.
- Multiple configurable channels and encrypted API configurations; channel ID, handle, `/channel/ID`, `/@handle` and legacy `/user/name` resolution through the official channels API.
- Historical uploads pagination, new-upload polling, full metadata/availability refresh, public playlists and their membership, Unicode text, tags, thumbnails, duration, YouTube views, embedding and children's-status metadata where supplied by the API.
- Durable jobs with page checkpoints, leases, channel serialization, deduplicated pending requests, restart recovery, exponential retries and Pacific-midnight quota recovery. Manual requests wait behind current channel work rather than being discarded.
- Separate website overrides for publication, hiding, featuring/order, programme, categories, type and optional title/description. Synchronization never replaces these choices. Auto-publication and default categories apply to new imports.
- Aggregate site playback counts. Each new player playback counts once; pause/buffering/resume do not add counts, while replay after completion does. Only the YouTube ID and total are stored in the counter table. YouTube totals remain separately labelled.

The Info page preserves its original client-logo interaction, cinematic introduction, programme-card previews and other page animations, following the latest animation-preservation request. The floating section-bar correction remains. Decorative-video replacements on other pages are retained, and full programme playback stays on demand.

## Database migrations

The current pre-feature schema ends at V60. The new migrations are additive and do not update existing application tables or reset any data:

| Migration | New tables |
| --- | --- |
| `V61__watch_video_view_totals.sql` | `watch_video_view_totals` — YouTube video ID and atomic aggregate count only |
| `V62__youtube_integration.sql` | `youtube_api_configurations`, `youtube_channels`, `youtube_videos`, `youtube_video_overrides`, `youtube_video_categories`, `youtube_playlists`, `youtube_playlist_videos`, `youtube_sync_settings`, `youtube_sync_jobs`, `youtube_sync_logs`, `youtube_quota_usage` |

Unique video IDs prevent duplicates. Foreign keys protect channel/configuration and video relationships. Indexes cover publication date, channel, views, featured order, category and playlist membership, refresh queues and full-text search. Website category/programme IDs refer to the existing published CMS JSON; their existing storage is not replaced.

Flyway applies these on normal backend startup with cleaning disabled. Existing users, registrations, competition records, birthday bookings and consent data are not modified by these migrations. Back up the production database before a future approved deployment. Do not use any database-reset, seed-reset or profiles-only cleanup routine to install this feature.

## Environment and secrets

| Setting | Where | Purpose |
| --- | --- | --- |
| `YOUTUBE_ENCRYPTION_KEY` | Backend environment only | Base64 encoding of exactly 32 random bytes; AES-256-GCM master key |
| `YOUTUBE_ENCRYPTION_KEY_FILE` | Compose external settings | Host file mounted as `/run/secrets/youtube_encryption_key`; defaults to `/dev/null` until configured |
| `APLUS_BACKGROUND_WORK_ENABLED=true` | Existing backend setting | Enables all existing scheduled workers, including the YouTube queue. Required for manual queued jobs as well as automatic sync |
| `API_INTERNAL_URL` | Existing Next.js server setting | Backend address; `http://api:8081` in Compose |
| `SITE_ORIGIN=https://aplustv.lk` | Existing Next.js server setting | Absolute canonical and social URLs for video pages |

There is **no** `NEXT_PUBLIC_YOUTUBE_API_KEY`. The Data API credential is entered later in the Super Admin panel and stored only as authenticated ciphertext. Saved credentials are returned as a mask plus the final four characters. Connection tests, exceptions and audit entries exclude secret values. Credential request objects also redact their string representation.

Generate the master once and keep a separate secured backup alongside your database recovery procedures. A lost or changed master makes existing ciphertext unreadable; re-entering the API keys restores access. Runtime YouTube API-key replacement does not require rebuilding or restarting the application. Changing the environment master key does require backend configuration/restart and deliberate credential re-encryption or re-entry.

For an initial Windows development shell, generate a fresh session value without printing it:

```powershell
$ytMasterBytes = [byte[]]::new(32)
[System.Security.Cryptography.RandomNumberGenerator]::Fill($ytMasterBytes)
$env:YOUTUBE_ENCRYPTION_KEY = [Convert]::ToBase64String($ytMasterBytes)
```

Securely persist and back up that value before relying on saved API credentials across shell restarts. Do not commit it, paste it into frontend settings or put it in command arguments/shared logs.

On Ubuntu, an administrator can create a new external master file without displaying its content:

```sh
umask 077
openssl rand -base64 32 > /etc/apluskids/secrets/youtube_encryption_key
```

Run this only when creating a new master; do not overwrite a working file. Match the deployment's existing secret-file ownership/readability approach so the non-root API container can read the mounted file. Set the file path in external settings; the runtime entrypoint imports it.

## Local development

Use the project's existing database, JWT, mail and frontend-origin configuration. The normal local command from the repository remains:

```powershell
cd E:\Website\wwb\apluskids\aplus_kids_api
$env:APLUS_LOCAL_CONFIG_IMPORT="optional:file:./application-local.yml,optional:file:./application-whatsapp.yml"
$env:APLUS_BACKGROUND_WORK_ENABLED="true"
# Set the stable private YOUTUBE_ENCRYPTION_KEY in this shell first.
.\mvnw.cmd spring-boot:run
```

If using environment-only configuration, set `SPRING_CONFIG_IMPORT` to an empty value and supply the existing database/JWT/mail variables as described in README. Do not run a second backend on an occupied port. Restart the existing development process normally to load this code and migrate V61/V62.

In another shell:

```powershell
cd E:\Website\wwb\apluskids\aplus_kids_web
npm run dev
```

The backend is normally on port 8081 and Next.js on 3000. The integration remains empty until a real key and channel are configured. A missing encryption master does not prevent the rest of the application from starting; the admin page reports it and refuses credential persistence.

## Configure the integration

1. In Google Cloud, enable **YouTube Data API v3** for your project and create an API key. Restrict the key to that API. A local development key can omit IP restrictions; restrict the production key to the OVH VPS's actual outbound public IP. Browser-referrer restrictions are unsuitable for these server-side requests.
2. Sign in as an active Super Admin and open **YouTube Integration → API keys**. Add a label and key, optionally test it, and choose a daily quota budget. Save always validates before activation. A failed replacement leaves the current encrypted key unchanged.
3. In **Channels**, choose a configuration and enter a real channel ID, URL or handle. Resolve and connect it. Choose public visibility, channel enablement, default category and auto-publication, then save channel settings.
4. Choose **Import full history**. Watch progress and errors in Overview/History. Uploads are read in pages of 50, with a batched video-details request; video bytes are never fetched. Playlist metadata/membership follows the historical scan.
5. In **Videos**, filter or search the imported library. Assign existing programmes/categories, classify Shorts explicitly, set featured order, and publish/hide videos. Bulk controls apply only the chosen change to selected videos. Blank custom title/description follows YouTube again.
6. In **Sync settings**, enable automatic sync. Defaults are new uploads every 5 minutes, metadata every 12 hours, and availability/playlists every 24 hours. Upload interval options are 1/5/10/15/30/60 minutes; refresh intervals accept 1–168 hours. Overview reports when backend workers are disabled.
7. Use **Watch Page** to edit page headings, layout visibility, Learning/Entertainment category mappings and the weekly timetable. Publish these CMS drafts using its existing Publish action. Imported video changes save directly through the integration controls.
8. Open `/watch/` and a direct video link. Press Play to initialize YouTube. Verify an embed-enabled video, a non-embeddable fallback, mobile layout and the actual Google project's restrictions before production release.

To replace a key later, use **Replace key**. You can also update a selected configuration's daily budget without supplying another key. Unused configurations can be deleted; a configuration assigned to a channel is protected. Disabling a channel hides its public library without deleting imports or overrides. Disabling only its API configuration stops remote synchronization while valid stored metadata remains available within the retention window.

## Reliability, quota and retention

- Visitors and searches read PostgreSQL only. Public responses and server-side catalogue metadata cache for up to 15 seconds. Thumbnails are lazy loaded, with featured artwork prioritized and thumbnail/placeholder fallbacks. The official IFrame API is loaded only when Play is chosen.
- Google list methods used here normally cost one quota unit each. The uploads playlist avoids the expensive search endpoint. Request attempts reserve a unit before calling Google; historical/library size determines the number of requests.
- Quota accounting is an estimate per API configuration and Pacific date, rather than a report from Google. Ad hoc key tests are not part of stored job totals. Keys in one Google project share Google's project quota, and other applications may consume it too; choose budgets accordingly. Google quota failures are still handled even if the local estimate is below its budget.
- Each channel runs one active/retrying job at a time, while independent channels can use the two worker slots. A page's metadata and its cursor commit together. A worker interrupted after an external request can repeat that page safely. The lease is 90 seconds; expired work can be reclaimed after restart.
- Transient failures use increasing backoff with jitter, capped at six hours, with a bounded number of non-quota failures. Quota failures wait until shortly after Pacific midnight. A rejected API configuration stops automatic requeueing until corrected; manual sync can retest corrected Google restrictions.
- Jobs retain checkpoints and sanitized error history. The **Retry saved job** control resumes a failed job. If Google invalidates an old page token, start a new full-history import instead; IDs/overrides prevent duplicate entries or lost manual choices.
- Public content is hidden after 29 days without successful metadata refresh. At 30 days the retention worker removes stale imported titles, descriptions, thumbnails, tags, duration, statistics and playlist details, preserving IDs and manual website choices. Refreshing metadata can restore availability. The cutoff is enforced by public queries even when automatic sync is off. Disabled global workers must be re-enabled for physical metadata cleanup; keep background work enabled in normal service operation.
- A missing video in a successful details response is marked unavailable and hidden. An unauthenticated public API request cannot reliably distinguish every deleted/private/restricted condition; the public UI uses a general unavailable state where appropriate.
- Children's-status metadata is used only when supplied. Site tracking is disabled for `Made for Kids=true` and unknown status; a later change to these states clears stored site totals. Official YouTube playback can still have its own applicable privacy behavior. No viewer profiles, browser identifiers, daily user history or per-play database records are introduced.

The official policy basis is [YouTube developer policies](https://developers.google.com/youtube/terms/developer-policies), with player behavior from the [IFrame Player API](https://developers.google.com/youtube/iframe_api_reference) and quota estimates from [YouTube quota costs](https://developers.google.com/youtube/v3/determine_quota_cost).

## API surface

Public, rate-limited, database-only endpoints:

- `GET /api/v1/youtube/videos`: search, channel/category/playlist/type, featured-only, sort and page/size; size capped at 48.
- `GET /api/v1/youtube/videos/{id}` and `GET /api/v1/youtube/options`.
- `GET /api/v1/watch/views?ids=...` and `POST /api/v1/watch/views/{id}`: aggregate eligible counts only; both no-store.

Administrator endpoints are under `/api/v1/admin/youtube`: dashboard/permissions/options; configurations and key test/replace; channels and synchronization; settings; paginated video queries and individual/bulk overrides; individual refresh; jobs/retry; logs. Saved key management and tests require Super Admin claims on the backend, in addition to the existing active-administrator membership filter. Ordinary administrators can manage channels, videos and jobs. Connection-test/key-write requests have a separate per-IP rate budget.

## Future production deployment — only after approval

No deployment steps below were executed.

1. Take and verify the existing PostgreSQL/media backup. Preserve its encryption master separately. Review the source diff and confirm the host is at the intended migration baseline; V61/V62 must not already exist with different checksums.
2. Provision the master file and external `YOUTUBE_ENCRYPTION_KEY_FILE` setting. Keep the actual YouTube API key out of Compose settings and enter it in the panel later. Set `APLUS_BACKGROUND_WORK_ENABLED=true` for normal operation. The existing deployment defaults it off for rehearsals.
3. Validate the Compose file without printing resolved secrets:

   ```sh
   docker compose --env-file /etc/apluskids/settings.env -f deploy/compose.yml config --quiet
   ```

4. Build/recreate the affected services using the existing non-destructive Compose workflow:

   ```sh
   docker compose --env-file /etc/apluskids/settings.env -f deploy/compose.yml up -d --build api web nginx
   ```

   Do not delete volumes or run database-reset/competition-cleanup scripts. Flyway adds the new tables on API startup. For the TLS stack, use the site's actual existing Compose overrides and Nginx setup rather than replacing it.
5. Check API health and migration logs, confirm existing registration/admin/programme/birthday flows, then configure the restricted key/channel in the panel and import. Verify playback/search/mobile behavior and existing HTTPS/CSP headers before declaring the release ready.

Both Nginx configurations and Next.js CSP allow the official YouTube script hosts used by the IFrame API. Existing iframe and thumbnail allowances are retained. No public database or backend ports, new service, paid dependency or video-storage volume is added.

## Verification and limits

Automated checks use synthetic fixtures and mocked Google responses, never a real API key or YouTube quota. PostgreSQL tests use a new disposable PostgreSQL 18 cluster bound to loopback, separate from the running application database. The migration check applied V1–V60, hashed every pre-existing application table, applied V61/V62, and confirmed unchanged prior table contents and valid Flyway history.

Checks cover encryption/tampering, invalid key handling and safe replacement, runtime key reload, backend role enforcement, channel resolution and hostile URL rejection, historical pagination, new uploads, duplicate prevention, manual hidden/override preservation, missing/private videos, multiple channels, quota and temporary failures, restart leases/checkpoints, manual queued requests, Unicode/search/filter pagination, playlists, metadata expiry, aggregate-counter concurrency, and children's tracking restrictions.

Frontend tests cover the retained CMS headings/schedule, strict YouTube links, bounded cards, direct playback pages, deferred player loading, non-embeddable fallback, count semantics and other existing navigation/Info/directory behavior. TypeScript and targeted ESLint checks pass. The production Next.js webpack build uses the same build mode as the Dockerfile; backend compilation/package and Spring context checks are recorded in the delivery summary.

Delivery results (24 November 2026, including the Info animation restoration): **72 frontend tests passed; 33 backend feature/security/PostgreSQL tests passed; one full Spring application-context test passed.** The counter concurrency check completed 100 starts with 100 distinct atomic totals and no lost increments. Key-rotation tests also cover an old in-flight failure occurring after replacement. Next.js production build and the executable Spring Boot JAR package both passed. The final frontend source was hash-compared with the successful isolated build copy, with no differences.

Useful local commands:

```powershell
# Frontend (no backend or real credentials needed)
cd E:\Website\wwb\apluskids\aplus_kids_web
node --test scripts/test-*.mjs
npx tsc --noEmit --incremental false
npx eslint src/components/watch src/components/admin/youtube src/components/admin/WatchAdmin.tsx src/components/admin/WatchLayoutEditor.tsx src/components/admin/WatchViewInsights.tsx src/app/watch src/app/admin/youtube
npm run build -- --webpack

# Backend pure/mocked checks
cd E:\Website\wwb\apluskids\aplus_kids_api
.\mvnw.cmd '-Dtest=YouTubeSecurityTests,YouTubeDataClientTests,WatchVideoViewServiceTests,WatchVideoViewControllerTests,SecurityConfigurationCorsTests' test
.\mvnw.cmd -DskipTests package
```

Do not build into the same `.next` directory while a development process is using it. The delivery build was run in an isolated source copy. To include PostgreSQL checks, create a fresh disposable database named `aplus_youtube_test` (or `aplus_youtube_test_<suffix>`) in an isolated loopback PostgreSQL instance, owned by `youtube_test`, then set `YOUTUBE_TEST_DB_URL=jdbc:postgresql://127.0.0.1:<port>/<test-name>` and run `-Dtest=YouTube*Tests,WatchVideoView*Tests,SecurityConfigurationCorsTests`. Those tests intentionally refuse the normal `aplus_kids` database name. Existing reconciliation suites have separate fixture requirements and were not all rerun against the user's database.

Live Google-key validation, real channel import and real embedded playback still require the user-supplied key/channel and a working browser. Browser automation was unavailable during this implementation, so desktop/mobile visual appearance and real playback were not verified interactively. No Lighthouse or real-world speed score is claimed. The source layout, automated rendering checks and successful build do not replace those final live checks.

This uses the Next.js server/Docker deployment; static export cannot supply dynamic video pages or the database-backed catalogue. API-key access imports accessible public content only, not private or owner-only YouTube data. Shorts are explicitly classified in admin; duration alone is never used to infer a Short.

## Files

New backend implementation:

- `aplus_kids_api/src/main/java/lk/apluskids/platform/youtube/`: `YouTubeModels.java`, `YouTubeKeyCipher.java`, `YouTubeDataClient.java`, `YouTubeStore.java`, `YouTubeCatalogWriter.java`, `YouTubeJobs.java`, `YouTubeIntegrationService.java`, `YouTubeSyncWorker.java`, `YouTubeSyncScheduler.java`, `YouTubeAdminController.java`, `YouTubePublicController.java`.
- `aplus_kids_api/src/main/java/lk/apluskids/platform/sitecontent/`: `WatchVideoViewRepository.java`, `WatchVideoViewService.java`, `WatchVideoViewController.java`.
- `aplus_kids_api/src/main/resources/db/migration/`: `V61__watch_video_view_totals.sql`, `V62__youtube_integration.sql`.
- Tests: `youtube/YouTubeDataClientTests.java`, `youtube/YouTubeSecurityTests.java`, `youtube/YouTubePostgresTests.java`, `youtube/YouTubeControllerTests.java`, `sitecontent/WatchVideoViewServiceTests.java`, `sitecontent/WatchVideoViewControllerTests.java`, `sitecontent/WatchVideoViewPostgresTests.java` under `src/test/java/lk/apluskids/platform/`.

New frontend implementation:

- `aplus_kids_web/src/components/watch/`: `watchModel.ts`, `youtubeCatalog.ts`, `catalogServer.ts`, `CatalogWatch.tsx`, `PlaybackPage.tsx`, `WatchSchedule.tsx`, `YouTubeThumbnail.tsx`, `YouTubePlayer.tsx`, `useWatchViews.ts`.
- `aplus_kids_web/src/components/admin/`: `WatchLayoutEditor.tsx`, `WatchViewInsights.tsx`; `youtube/shared.tsx`, `youtube/ConfigurationPanels.tsx`, `youtube/VideosPanel.tsx`, `youtube/YouTubeAdmin.tsx`.
- `aplus_kids_web/src/app/admin/youtube/page.tsx`, `src/app/watch/[videoId]/page.tsx`, `src/app/watch/[videoId]/not-found.tsx`.

Updated existing files for this feature:

- Frontend: `src/components/watch/Watch.tsx`, `Watch.module.css`, `src/app/watch/page.tsx`, `src/components/admin/WatchAdmin.tsx`, `adminData.ts`, `adminNavigation.ts`, `next.config.ts`, `scripts/test-watch-content.mjs`, `scripts/test-admin-navigation.mjs`.
- Backend: `security/SecurityConfiguration.java`, `security/PublicRequestRateLimitFilter.java`, `src/main/resources/application.yml`, `.env.example`, `docker-entrypoint.sh`.
- Deployment: `deploy/compose.yml`, `deploy/.env.example`, `deploy/nginx/default.conf`, `deploy/nginx/tls.conf`.
- Documentation: this file and the README link.

Earlier requested performance/bar work is in the existing Home/Info/TaskBar/layout components plus `src/components/illustrations/CreativeScene.tsx`, its CSS and lightweight SVG artwork. No media files or existing application records were deleted to implement this module.
