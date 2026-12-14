# A+ KIDS TV — FULL WEBSITE BUG, PERFORMANCE & SECURITY AUDIT REPORT

**Audit Date:** 2026-11-29  
**Audit Mode:** Strictly Read-Only (zero source, configuration, migration, or database changes made during this audit)  
**Project Root:** `E:\Website\wwb\apluskids`  
**Scope Covered:**
- **Backend (`aplus_kids_api`):** All 18 Java packages (`security`, `auth`, `adminmanagement`, `user`, `profile`, `child`, `consent`, `role`, `notification`, `common`, `navigation`, `sitecontent`, `advertisement`, `specialevents`, `youtube`, `directory`, `importedcontacts`, `kidschamp`), `application.yml`, `application-local.yml`, `application-whatsapp.yml`, `pom.xml`, `Dockerfile`, `docker-entrypoint.sh`, and Flyway migrations `V1`–`V62`.
- **Frontend (`aplus_kids_web`):** All 29 App Router pages (public + admin), `globals.css`, `public-mobile.css`, `next.config.ts`, `eslint.config.mjs`, `package.json`, `Dockerfile`, shared utilities (`auth.ts`, `countries.ts`, `sitePath.ts`), Watch/YouTube pages, all public sections, and the complete Admin workspace.
- **Infrastructure & Deployment (`deploy/`, `.gitignore`, Git repository):** `compose.yml`, `compose.public.yml`, `compose.tls.yml`, `nginx/default.conf`, `nginx/tls.conf`, `ovh/Caddyfile`, all `deploy/ovh/*.sh` and `deploy/tools/*.py` scripts, `deploy/postgres/`, and Git tracking hygiene.

> **Security Hygiene Note:** No real passwords, API keys, JWT secrets, access tokens, or personal data values are reproduced in this report.

---

## 1. Executive Summary & Risk Overview

### Finding Count by Severity (Deduplicated Across Full Stack)

| Severity | Count | Primary Risk Themes |
|---|---:|---|
| **CRITICAL** | **6** | Real credentials & children's media committed to Git; percent-encoded URI bypass of `ActiveAdministratorFilter`, `PublicRequestRateLimitFilter`, and `DirectoryApprovalRouteGuard`; stored XSS via unvalidated CMS/API URLs; open redirect in `LoginPage.tsx` |
| **HIGH** | **21** | Privilege escalation in Ads & Kids Champ audit history; dual-approval bypass; audit log wipe endpoint; invited admin onboarding sabotage; admin email enumeration; unthrottled DB-writing ad redirects & 70 MB unauthenticated birthday uploads; weak/conflicting CSP + JWT/PII in Web Storage; CSV/SpreadsheetML formula injection; YouTube API key false `REJECTED` halt; directory sync trigger `state` bug; invisible ads on `/watch` & `/market`; CSP-blocked `/about-us` videos; invalid ISO country codes (`UK`/`FX`/`YU`); broken `/live` link & Watch view counts; stale `localStorage` CMS overwrites; SSE remounting active admin workspaces; broken OVH V60/release scripts & world-readable secrets |
| **MEDIUM** | **27** | Session invalidation & refresh-token reuse gaps; TOCTOU races (Super Admin lockout, OTP replay); insecure `cookie-secure` default & missing CSRF header; password reset on deleted/bootstrap accounts; unvalidated admin account updates; DB N+1 & full-table scans; YouTube retry counter & 29/30-day retention gaps; WhatsApp key reuse (`JWT_SECRET`), Graph API path injection & webhook regression; background workers ignoring `enabled=false`; `InvalidPathException` upload leaks; Tailwind v4 utility cascade conflicts; Kids Champ rejection reason loss & pagination mismatch; missing confirmation dialogs; SSR hydration mismatches; disconnected Footer/Kids Zone CMS; broken `npm run lint` (18,016 problems) |
| **LOW** | **16** | `DirectoryApprovals` NPE; minor admin saved-view IDOR; duplicate candidate pairs; overseas `location_status=UNKNOWN`; soft-delete & Feb 29 edge cases; missing DB indexes; `YouTubePlayer` state/script leak; mobile popup overflows & missing `sitePath()`; duplicated page titles & sitemap slash mismatch; dead legacy components & UI typos; missing `rel="noopener noreferrer"` |
| **TOTAL** | **70** | Full-stack confirmed findings |

### Read-Only Automated Tool Checks Executed
| Check | Command | Result |
|---|---|---|
| Frontend TypeScript | `npx tsc --noEmit --incremental false` | **PASS** (0 errors) |
| Frontend ESLint (full repo) | `npm run lint` | **FAIL** (18,016 problems: 2,319 errors, 15,697 warnings — caused by unignored `.next-creative-check/` & nested duplicate directories) |
| Frontend ESLint (`src/` only) | `npx eslint src` | **FAIL** (1 error in `TVSchedulePopup.tsx:90`, 5 warnings in `AboutUsPage.tsx`) |
| Git Tracking Hygiene | `git ls-files` | **CRITICAL** — 60,793 tracked files (52,108 `node_modules`, 6,365 `.next`, 735 `target/`, 18 `aplus_kids_api/data/`, plus credential YAML files) |

### Positive Security Controls Verified
- **No SQL Injection Found:** All dynamic queries across `DirectoryFilters`, `DirectoryQueries`, `YouTubeStore`, `ImportedContactsAdminController`, and JPA repositories use parameterized queries and strict `ORDER BY` allowlists.
- **YouTube Key Cryptography & SSRF Pinning:** `YouTubeKeyCipher` properly uses AES-256-GCM with 96-bit `SecureRandom` nonces and AAD; `YouTubeDataClient` pins `https://www.googleapis.com/youtube/v3/` with redirects disabled and sends keys in `X-Goog-Api-Key`.
- **Upload Magic-Byte & SVG Rejection:** `SiteMediaController`, `AdvertisementStorage`, `SpecialEventStorage`, and `KidsChampStorage` reject SVG/HTML and verify MIME allowlists + file headers.
- **WhatsApp Webhook HMAC:** `KidsChampWhatsAppWebhookController` uses constant-time `MessageDigest.isEqual` on `X-Hub-Signature-256`.
- **Public Kids Champ Tracking Privacy:** `GET /api/v1/kids-champ/track/{trackingCode}` strips all child PII and notes.

---

## 2. CRITICAL Findings (`SEC-001` – `SEC-006`)

### `AUDIT-001` — Real Credentials, Children's Media/ZIP Archives, Runtime Logs & 59,000+ Build Artifacts Committed to Git
- **Severity:** CRITICAL | **Category:** Security / DevOps
- **Files & Lines:**
  - `.gitignore:8-13, 21-30`
  - `aplus_kids_api/application-local.yml` (tracked in Git commit `2283e74`; worktree lines `4, 5, 10, 11, 27, 29`)
  - `aplus_kids_api/application-whatsapp.yml` (tracked in Git; `HEAD` lines `4, 5, 6`)
  - `aplus_kids_api/data/` (18 tracked files including `data/kids-champ/*.jpg` and `data/kids-champ/archives/KCZIP-20260817-*.zip`)
  - `deploy/tools/__pycache__/*.pyc`, `aplus_kids_web/aplus_kids_web/`, `aplus_kids_web/aplus_kids_api/`, `NEED_TO_ADD/`
- **Evidence:**
  - `git ls-files` confirms `aplus_kids_api/application-local.yml` (containing non-placeholder PostgreSQL username/password, Gmail SMTP username/password, and a 61-character `jwt-secret`) and `aplus_kids_api/application-whatsapp.yml` (containing a 233-character Meta WhatsApp access token and IDs in `HEAD`) are committed to Git history despite `.gitignore` entries (files added before or force-added remain tracked).
  - Total tracked files = **60,793**: **52,108** `node_modules` files, **6,365** `.next` cache files, **735** Maven `target/` files, **18** runtime `aplus_kids_api/data/` child artwork/ZIP files, runtime log files, and full nested duplicate copies (`aplus_kids_web/aplus_kids_web/` and `aplus_kids_web/aplus_kids_api/`).
  - `.gitignore:30` only ignores `/aplus_kids_api/tools/__pycache__/`, leaving `deploy/tools/__pycache__/*.pyc` unignored.
- **Impact:** Anyone with repo/backup access obtains DB, SMTP, JWT, and Meta WhatsApp credentials plus private children's artwork/ZIPs, and repository size/build hygiene is severely degraded.
- **Recommended Fix:** Rotate all exposed credentials immediately (DB password, Gmail app password, JWT secret, Meta WhatsApp access token); purge secret files, `data/`, logs, `node_modules/`, `.next/`, `out/`, `target/`, `.idea/`, and nested duplicate trees from Git history (`git filter-repo`); update `.gitignore` to `**/__pycache__/` and `*.pyc`; enforce pre-commit secret scanning.

---

### `AUDIT-002` — Percent-Encoded URI Bypass of `ActiveAdministratorFilter` (Session Revocation, Suspension & Role Re-Verification Bypass)
- **Severity:** CRITICAL | **Category:** Security (Authentication / Access Control)
- **Files & Lines:**
  - `aplus_kids_api/src/main/java/lk/apluskids/platform/security/ActiveAdministratorFilter.java:44-46, 62, 77-89`
  - `aplus_kids_api/src/main/java/lk/apluskids/platform/adminmanagement/AdministratorSessionController.java:5`
- **Evidence:**
  - `ActiveAdministratorFilter.shouldNotFilter()` checks `!request.getRequestURI().startsWith("/api/v1/")` (line 45) and sets `adminRequest = request.getRequestURI().startsWith("/api/v1/admin/")` (line 62).
  - Verified against the project's bundled `spring-security-web-7.1.0.jar` (`StrictHttpFirewall`) and `spring-web-7.0.8.jar` (`PathPatternParser` / `DefaultPathContainer`): `StrictHttpFirewall` blocks `%2f`/`%25`/`%2e`/etc., but permits percent-encoded ordinary ASCII letters. `HttpServletRequest.getRequestURI()` returns the raw undecoded URI, whereas Spring Security `PathPatternRequestMatcher` and Spring MVC `PathPatternParser` percent-decode path segments before routing.
  - `AdministratorSessionController` (`GET /api/v1/admin/session`) has no controller-level role check, relying entirely on `ActiveAdministratorFilter`.
- **Impact:**
  1. Requests with a percent-encoded ASCII character in `/api/` bypass `shouldNotFilter()`, completely skipping DB re-verification of `AccountStatus`, `bootstrapPending`, `credentialsChangedAt`, `AdministratorMembershipStatus`, and live DB roles. A suspended, demoted, removed, or password-reset admin retains full admin API access until JWT expiry (10 min), and suspended family users can still access `/api/v1/profile/**`.
  2. Any regular authenticated `ROLE_USER` can bypass `adminRequest` and receive `200 {"status":"ACTIVE"}` from `AdministratorSessionController`.
- **Recommended Fix:** Do not skip via raw `getRequestURI()` prefix matching; resolve the decoded normalized path via `ServletRequestPathUtils.parseAndCache(request).pathWithinApplication().value()` (or `RequestPath.parse(...)`), and add an explicit `ROLE_ADMIN`/`ROLE_SUPER_ADMIN` check to `AdministratorSessionController`.

---

### `AUDIT-003` — Percent-Encoded URI Bypass of `PublicRequestRateLimitFilter` (Complete Rate-Limit Bypass)
- **Severity:** CRITICAL | **Category:** Security (Brute-Force & DoS Protection Bypass)
- **Files & Lines:**
  - `aplus_kids_api/src/main/java/lk/apluskids/platform/security/PublicRequestRateLimitFilter.java:71-114`
- **Evidence:**
  - `resolvePolicy()` checks raw `String path = request.getRequestURI();` using exact `.equals(...)` and `.startsWith(...)` comparisons against `/api/v1/auth/`, `/api/v1/admin-invitations/`, `/api/v1/kids-champ/submissions`, `/api/v1/birthday/requests`, `/api/v1/watch/views/`, `/api/v1/advertisements/*/impression`, `/api/v1/youtube/`, etc.
- **Impact:** Percent-encoding an ordinary ASCII letter in the matched route causes `resolvePolicy()` to return `null` while Spring Security `permitAll()` and Spring MVC still decode and execute the endpoint—bypassing every IP rate limit in the application (login/OTP brute-force, spam birthday/Kids Champ uploads, email flooding, view/impression inflation, YouTube API test quota abuse).
- **Recommended Fix:** Normalize and decode the application path using `RequestPath.parse(request.getRequestURI(), request.getContextPath()).pathWithinApplication().value()` (or Spring `PathPattern` matchers) inside `resolvePolicy()`.

---

### `AUDIT-004` — Percent-Encoded URI Bypass of `DirectoryApprovalRouteGuard` Allowing Direct Unapproved Account Deletion & Permanent Purge
- **Severity:** CRITICAL | **Category:** Security (Authorization / Governance Bypass)
- **Files & Lines:**
  - `aplus_kids_api/src/main/java/lk/apluskids/platform/directory/DirectoryApprovalRouteGuard.java:15-20`
  - `aplus_kids_api/src/main/java/lk/apluskids/platform/adminmanagement/AccountManagementAdminController.java:68-101`
- **Evidence:**
  - `DirectoryApprovalRouteGuard` blocks legacy destructive routes (`DELETE`/`POST` on `/api/v1/admin/account-management/accounts/...`, `/permanent-deletion/...`, `/kids-champ/guests/...`) by matching regexes against raw `request.getRequestURI()`.
- **Impact:** Percent-encoding any ASCII character in the matched segments bypasses the interceptor and invokes `AccountManagementAdminController` directly: a single `ADMIN` can immediately soft-delete/restore accounts without dual-admin approval, and a single `SUPER_ADMIN` can permanently purge up to 100 accounts without dual approval while bypassing `DirectoryAccountActions.eraseDirectory(...)`, leaving orphaned PII in `directory_people`, `directory_revisions`, `birthday_requests`, and `imported_child_records`.
- **Recommended Fix:** Remove deprecated destructive endpoints from `AccountManagementAdminController` and `KidsChampAdminController` rather than relying on a route-guard interceptor, and evaluate decoded normalized paths in `DirectoryApprovalRouteGuard`.

---

### `AUDIT-005` — Stored XSS via Unvalidated CMS/API URLs (`javascript:` / `data:` / Iframe / CSS Injection)
- **Severity:** CRITICAL | **Category:** Security (XSS)
- **Files & Lines:**
  - Backend: `aplus_kids_api/src/main/java/lk/apluskids/platform/sitecontent/PublishedSiteContentController.java:17-20`
  - Frontend:
    - `aplus_kids_web/src/utils/sitePath.ts:3-9`
    - `aplus_kids_web/src/components/home/sections/HeroSection.tsx:61-62, 70-71`
    - `aplus_kids_web/src/components/home/sections/Shortcuts.tsx:28-30, 49-50`
    - `aplus_kids_web/src/components/Advertisements/AdvertisementBox.tsx:30-54, 121-123, 136-143, 179, 194`
    - `aplus_kids_web/src/components/trailers/youtube.ts:1-31`, `TrailerCard.tsx:32`, `TrailerPopup.tsx:49-57`
    - `aplus_kids_web/src/components/specialEvents/SpecialEventPopup.tsx:59-67, 129-136`
    - `aplus_kids_web/src/components/watch/CatalogWatch.tsx:16`, `PlaybackPage.tsx:26, 30`
    - `aplus_kids_web/src/components/admin/MediaUploadField.tsx:30`, `SpecialEventsAdmin.tsx:24`
- **Evidence:**
  - `PublishedSiteContentController.publish()` accepts any JSON object/array up to 200 KB for any key `[a-z0-9-]{3,120}` with zero URL-scheme validation and no audit log entry.
  - `sitePath.ts:4` returns any non-`/` string verbatim (`javascript:`, `data:`), which flows directly into `<a href>`/`<Link href>` across `HeroSection`, `Shortcuts`, `BirthdaySection`, `KidsChampSection`, and `MediaUploadField`.
  - `AdvertisementBox.tsx:35-54` checks `url.hostname.includes("youtube.com")` (bypassable by `evil-youtube.com`), falls through to `return value;` (accepting `javascript:`/`data:`), and renders `<iframe sandbox="allow-scripts allow-same-origin allow-presentation">` (combining `allow-scripts` + `allow-same-origin` allows sandbox escape).
  - `trailers/youtube.ts` fails to validate hostnames or 11-char video IDs; output is interpolated unquoted into CSS `backgroundImage: url(...)` (`TrailerCard.tsx:32`, `SpecialEventsAdmin.tsx:24`) and `<iframe src>` (`TrailerPopup.tsx:52`, `SpecialEventPopup.tsx:62`).
  - `CatalogWatch.tsx:16` and `PlaybackPage.tsx:26,30` pass raw API `video.videoUrl` into `<a href>` instead of deriving `youtubeWatchUrl(video.id)`.
- **Impact:** Amplified by `'unsafe-inline' 'unsafe-eval'` CSP and Web-Storage JWTs (`AUDIT-015`), any malicious/compromised CMS update or API response can execute arbitrary JavaScript in the origin and steal active user/Super Admin JWTs.
- **Recommended Fix:** Enforce a strict key allowlist + recursive URL-scheme validator (`https:`, `http:`, single-slash relative paths) in `PublishedSiteContentController` (plus audit logging); introduce a shared frontend `safeHref()` utility; replace `trailers/youtube.ts` with `watchModel.ts`'s strict `youtubeId()`; remove `allow-same-origin` from sandboxed ad iframes and reject non-allowlisted embed hosts; render thumbnails as `<img>` rather than unquoted CSS `url(...)`.

---

### `AUDIT-006` — Open Redirect via Backslash & Control-Character Bypass on Login (`returnTo`)
- **Severity:** CRITICAL | **Category:** Security (Open Redirect / Auth Phishing)
- **Files & Lines:** `aplus_kids_web/src/components/auth/LoginPage.tsx:133-137`
- **Evidence:**
  ```ts
  const requestedPath = new URLSearchParams(window.location.search).get("returnTo");
  const destination = requestedPath?.startsWith("/") && !requestedPath.startsWith("//")
    ? requestedPath : sitePath("/profile/");
  window.location.assign(destination);
  ```
- **Impact:** Modern browsers (WHATWG URL standard) normalize `/\evil.com` and `/\t/evil.com` into `https://evil.com/`, passing `startsWith("/") && !startsWith("//")` and redirecting newly authenticated users to an attacker-controlled domain.
- **Recommended Fix:** Reject any string containing backslashes or control characters (`/[\x00-\x1f\\]/`), parse with `new URL(requestedPath, window.location.origin)`, confirm `parsed.origin === window.location.origin`, and navigate only to `parsed.pathname + parsed.search + parsed.hash`.

---

## 3. HIGH Findings (`AUDIT-007` – `AUDIT-027`)

### Backend Security, Access Control & Data Integrity

#### `AUDIT-007` — `DELETE /api/v1/admin/kids-champ/submissions/permanent-all` Wipes the Cross-Platform Security Audit Trail
- **Severity:** HIGH | **Category:** Security / Data Integrity
- **Files & Lines:** `KidsChampAdminController.java:75`, `KidsChampAdminService.java:436-440, 677-693`, `DirectoryApprovalRouteGuard.java:14-21`
- **Evidence:** `AdministratorManagementService`, `AccountPermanentDeletionService`, `DirectoryAccountActions`, and `YouTubeIntegrationService` all log security audits to `kids_champ_audit_log`. `permanentlyDeleteAllSubmissions()` runs `submissions.deleteAllInBatch(); batches.deleteAllInBatch(); audits.deleteAllInBatch();` with no approval guard, no OTP confirmation, no audit entry for the wipe, and leaves stale `submission_count` on guest contacts/participants.
- **Impact:** A single compromised/rogue `SUPER_ADMIN` can erase the entire platform security audit log and all Kids Champ submissions in one unconfirmed call.
- **Recommended Fix:** Remove `audits.deleteAllInBatch()`, record an immutable audit event, and remove or gate bulk purge behind dual-Super-Admin approval + OTP.

#### `AUDIT-008` — Privilege-Separation Bypass: `GET /api/v1/admin/kids-champ/activity` Exposes Super-Admin Audit History to Ordinary `ADMIN`s
- **Severity:** HIGH | **Category:** Security (Authorization)
- **Files & Lines:** `KidsChampAdminController.java:39, 64, 107-111`, `KidsChampAdminService.java:432-435`
- **Evidence:** `/admin-history` requires `superAdmin(a)` while `/activity` requires only `admin(a)`, yet both call the identical unfiltered `service.activity()` returning the top 500 `kids_champ_audit_log` rows (including `ADMINISTRATOR_*`, `WHATSAPP_CONFIG`, `YOUTUBE`, `ACCOUNT_DELETION`, and account-update PII diffs).
- **Recommended Fix:** Filter `activity()` to Kids Champ operational entity types only; restrict full cross-platform audit history exclusively to `superAdmin`-protected `/admin-history`.

#### `AUDIT-009` — Regular `ADMIN` Can Modify Live `ACTIVE` / `ARCHIVED` Advertisements, Bypassing `SUPER_ADMIN` Publishing Approval
- **Severity:** HIGH | **Category:** Security / Data Integrity
- **Files & Lines:** `AdvertisementController.java:6`, `AdvertisementService.java:11-13, 23`
- **Evidence:** Publishing (`ACTIVE`), archiving (`ARCHIVED`), and deleting ads require `ROLE_SUPER_ADMIN`, but `PUT /api/v1/admin/advertisements/{id}` (`update`) and `POST .../assets/{variant}` (`upload`) require only `ROLE_ADMIN`, never check `ad.status()`, and never re-run `publishable(ad)`.
- **Impact:** Any regular `ADMIN` can redirect live public ad traffic (`destinationUrl`) or replace media on already-approved `ACTIVE` ads without `SUPER_ADMIN` review, or corrupt an `ACTIVE` ad into an unpublishable state.
- **Recommended Fix:** Require `ROLE_SUPER_ADMIN` (or reject edits unless `DRAFT`/`PAUSED`) when modifying `ACTIVE`/`ARCHIVED` ads, and re-run `publishable(ad)`.

#### `AUDIT-010` — Dual-Approval Bypass: Single `ADMIN` Can Directly Mutate Linked Child Profiles via `PATCH /api/v1/admin/kids-champ/participants/{id}`
- **Severity:** HIGH | **Category:** Security (Governance Bypass)
- **Files & Lines:** `KidsChampAdminController.java:32`, `KidsChampAdminService.java:254-275`, `DirectoryEdits.java:69-74`, `DirectoryApprovalRouteGuard.java:14-21`
- **Evidence:** `DirectoryEdits.edit()` mandates dual-admin approval for linked `REGISTERED`/`GUEST` child profiles, but `DirectoryApprovalRouteGuard` omits `PATCH /api/v1/admin/kids-champ/participants/{id}`, which directly mutates `child_profiles`, `kids_champ_guest_participants`, and `kids_champ_guest_contacts` (triggering directory sync).
- **Recommended Fix:** Block `PATCH /api/v1/admin/kids-champ/participants/[^/]+` (and consider `PATCH /api/v1/admin/account-management/accounts/(guests/)?[^/]+`) in `DirectoryApprovalRouteGuard` and route all linked profile edits through the approval workflow.

#### `AUDIT-011` — Invited Administrator Onboarding Corruption, Invitation Revocation DoS & Doubled OTP Budget via Shared `AuthService` Flow
- **Severity:** HIGH | **Category:** Security / Bug
- **Files & Lines:** `AuthService.java:395-431, 451-453`, `AdministratorManagementService.java:89-96, 118-164, 248-253`
- **Evidence:** Invited admins have `bootstrapPending = false` and store 6-digit OTPs in `email_verification_tokens` using the identical hash format (`publicId + ":" + code`) as family registrations. `AuthService.verifyEmail()` and `resendVerification()` only guard `user.isBootstrapPending()`.
- **Impact:** (1) Unauthenticated attackers can call `/api/v1/auth/resend-verification` every 61s to continuously revoke an invited admin's OTP (bypassing `verificationLockedUntil`); (2) submitting the code to `/api/v1/auth/verify-email` activates `users.status=ACTIVE` with empty roles while leaving `administrator_memberships` stuck in `PENDING_VERIFICATION`; (3) separate attempt budgets grant 10 guesses per 15-min window instead of 5.
- **Recommended Fix:** Reject accounts with any `AdministratorMembershipEntity` in `AuthService.verifyEmail()`/`resendVerification()`, and namespace admin invitation token hashes with `:ADMIN_INVITE:`.

#### `AUDIT-012` — Unauthenticated Enumeration of All Administrator/Super Admin Emails & Registered Accounts
- **Severity:** HIGH | **Category:** Security (Information Disclosure)
- **Files & Lines:** `AdministratorManagementService.java:123-124, 145-146, 155-161`, `AuthService.java:230-231, 242-243, 397-399, 419-427`
- **Evidence:** `POST /api/v1/admin-invitations/validate` (and `/accept`) returns `400 INVALID_VERIFICATION_CODE` for non-admin emails but `409 INVITATION_NOT_PENDING` for every existing active/suspended/removed/cancelled admin or Super Admin email. Additionally, `/admin-invitations/resend` and `/auth/resend-verification` return `429 VERIFICATION_RESEND_TOO_SOON` only for existing pending accounts, and 6 attempts on `/password-reset/verify`, `/password-reset/confirm`, or `/verify-email` return `429` only for registered emails (`400` otherwise).
- **Recommended Fix:** Return uniform `400 INVALID_VERIFICATION_CODE` for non-pending admin memberships; return silent `200` on resend cooldown; unify attempt budgets across existing and non-existing emails using a deterministic email hash key.

#### `AUDIT-013` — Incomplete PII Erasure Under Approved `ACCOUNT_PURGE` (Birthday Photos/PII & Prior `ACCOUNT_*` Approval Payloads Retained)
- **Severity:** HIGH | **Category:** Security (Privacy / Data Erasure)
- **Files & Lines:** `V55__create_child_contact_directory.sql:86-96`, `V57__populate_directory_and_sync_sources.sql:20-23`, `DirectoryAccountActions.java:84-98, 115`, `DirectoryApprovals.java:42`
- **Evidence:** (1) `V57` sets `account_type = NULL, account_id = NULL` on the `BIRTHDAY` branch of `directory_source_feed` and `V55:87` sets `birthday_requests.user_id ON DELETE SET NULL`, so `DirectoryAccountActions.purge()` misses user-owned birthday bookings, retaining children's photos, payment slips, and PII indefinitely. (2) `ACCOUNT_ARCHIVE`/`ACCOUNT_RESTORE`/`ACCOUNT_PURGE` store full account/child snapshots in `directory_approvals.payload` without `directory_approval_targets` rows, so `purge()` scrubs only the current approval ID while leaving historical `ACCOUNT_*` approval payloads intact permanently.
- **Recommended Fix:** Link `birthday_requests.user_id` into `directory_source_feed` and explicitly erase user-owned `birthday_requests` + `birthday_request_media` in `purge()`; scrub all historical `ACCOUNT_*` `directory_approvals.payload` rows referencing any purged account.

#### `AUDIT-014` — Unthrottled DB-Writing Ad Redirects, Global Fail-Closed Rate-Limit Lockout DoS, Unbounded 152 MB Multipart & 70 MB Birthday Upload Heap/EXIF Risk
- **Severity:** HIGH | **Category:** Security / Performance (DoS & Child Privacy)
- **Files & Lines:** `PublicRequestRateLimitFilter.java:24, 52-60, 71-114`, `AdvertisementService.java:16`, `BirthdayRequestsController.java:22-58, 61-62`, `application.yml:25-28`
- **Evidence:**
  1. `GET /api/v1/advertisements/{id}/redirect` writes to PostgreSQL (`UPDATE advertisements`, `UPSERT advertisement_daily_metrics`) on every unauthenticated GET with **no rate limit** (same for `/api/v1/site-media/*`, `/advertisements/*/assets/*`, `/special-events/*/cover`, `/site-content/*`, `/header-navigation`, `/health`, `/webhooks/whatsapp`, and YouTube admin sync/refresh endpoints).
  2. `PublicRequestRateLimitFilter` holds a global `synchronized (windows)` lock with an `O(N)` `removeIf` scan per request and **fails closed** when `windows.size() >= 10,000` (keying full `/128` IPv6 addresses), allowing 10,000 rotated IPs to lock out all new legitimate users with HTTP 429.
  3. `application.yml:27-28` sets a global 150 MB file / 152 MB request multipart cap on all endpoints including unauthenticated uploads. `POST /api/v1/birthday/requests` buffers all 7 uploaded files (up to **70 MB**) into JVM heap `byte[]` *before* checking the 35 MB cap, stores unbounded raw `BYTEA` in PostgreSQL with no retention cleanup, and preserves smartphone **EXIF/GPS location metadata** on children's photos.
- **Recommended Fix:** Add rate-limit policies for ad redirects and public media/content endpoints; replace the synchronized map with a bounded Caffeine/Redis evicting cache (aggregating IPv6 to `/64`); check cumulative `file.getSize()` before `getBytes()`, strip EXIF/GPS by re-encoding images, move birthday media out of `BYTEA` into managed storage with retention cleanup, and enforce tighter proxy upload limits on public forms.

#### `AUDIT-015` — Weak & Conflicting CSP Policies Combined with JWTs and Bulk PII Stored in Web Storage
- **Severity:** HIGH | **Category:** Security / DevOps
- **Files & Lines:** `aplus_kids_web/next.config.ts:10-20`, `deploy/nginx/default.conf:8, 11-15`, `deploy/nginx/tls.conf:11, 14-19`, `deploy/ovh/Caddyfile:10-17, 21-29`, `aplus_kids_web/src/utils/auth.ts:71-73, 147-153`, `AccountManagementWorkspace.tsx:24-25, 146-154, 234-236`
- **Evidence:**
  - `next.config.ts:18` ships `'unsafe-inline' 'unsafe-eval'`, wildcard `https:` in `img-src`/`media-src`/`connect-src`, and dev `localhost:8081` origins into production builds.
  - Nginx (`default.conf`, `tls.conf`) adds a *second* conflicting `Content-Security-Policy` header (without `proxy_hide_header`), also allowing `'unsafe-inline' 'unsafe-eval'` and `connect-src https:` while omitting `object-src 'none'`; its `Report-Only` header has no `report-uri`/`report-to`.
  - `deploy/ovh/Caddyfile` sets **no CSP header at all** (leaving `/api/*` with zero CSP) and omits `includeSubDomains` from HSTS.
  - `auth.ts:71-73` stores access JWTs in `localStorage`/`sessionStorage`, and `AccountManagementWorkspace.tsx:234-236` caches bulk parent emails, phones, admin rosters, and audit history in `sessionStorage` (`aplus-account-management-cache-v2`) without clearing it on `clearAuthStorage()` / logout.
- **Recommended Fix:** Move access JWTs to `HttpOnly; Secure; SameSite=Lax` cookies; remove or clear `aplus-account-management-cache-v2` on logout; serve one authoritative nonce-based CSP at the edge proxy without `'unsafe-inline'`/`'unsafe-eval'`/`localhost:8081`/wildcard `connect-src https:`, add `object-src 'none'` & `form-action 'self'`, hide duplicate upstream CSP headers in Nginx, and add `includeSubDomains` to Caddy HSTS.

#### `AUDIT-016` — CSV & SpreadsheetML Formula Injection Across Backend ZIP Export and Frontend Admin Exports
- **Severity:** HIGH | **Category:** Security (CSV/Formula Injection)
- **Files & Lines:**
  - Backend: `KidsChampAdminService.java:858-875, 1153`
  - Frontend: `KidsChampAdmin.tsx:2229-2240, 4695-4710, 6867`, `KidsChampWhatsAppMessaging.tsx:90-95`, `AccountManagementWorkspace.tsx:460`, `AdvertisementManagementWorkspace.tsx:611-618`
- **Evidence:**
  - Backend `KidsChampAdminService.csv()` uses `value.stripLeading().matches("^[=+@-].*")`. Without `Pattern.DOTALL`, `.` does not match `\n`/`\r`, so any public submission containing a leading `=`/`+`/`-`/`@` plus a newline bypasses sanitization into `submissions.csv`.
  - Frontend CSV/SpreadsheetML `.xls` exporters write user-controlled names/emails/phones directly with zero formula neutralization, and `escapeXml` (`KidsChampAdmin.tsx:2229`) omits `"` and `'`.
- **Recommended Fix:** Check the first character (raw and trimmed) directly for `=`, `+`, `-`, `@`, `|`, `\t`, `\r`, `\n` on both backend and frontend exports, strip CR/LF from single-line submission fields, and escape all 5 XML characters in `escapeXml`.

#### `AUDIT-017` — Full-Image Decompression Loop in `GET /batches/progress` Starves Shared 2-Permit Image Decoder Semaphore
- **Severity:** HIGH | **Category:** Performance / Availability
- **Files & Lines:** `KidsChampAdminController.java:41, 82`, `KidsChampAdminService.java:393, 639-641, 917-935`, `KidsChampStorage.java:26, 114-136, 148-158`
- **Evidence:** `zipProgress()` and `updateSettings()` call `eligibleZipPhotos(Integer.MAX_VALUE)` -> `storage.hasReadablePhoto()` -> `hasSafeDimensions()`, which acquires the static 2-permit `IMAGE_DECODERS` semaphore and fully decodes every queued approved photo into a `BufferedImage` (up to 64 MB RGBA each) on every admin poll—starving public uploads (`503 PHOTO_PROCESSING_BUSY` after 5s timeout).
- **Recommended Fix:** Use the existing DB count query (`countByReviewStatusAndBatchIsNullAndDeletedAtIsNullAndPhotoDeletedAtIsNullAndStoredFilenameIsNotNull`) or file-existence check for `zipProgress()`, reserving pixel decoding for upload time and ZIP assembly.

#### `AUDIT-018` — Single Misspelled Channel Lookup or Deleted Playlist Marks Shared YouTube API Key `REJECTED`, Halting Sync for All Channels
- **Severity:** HIGH | **Category:** Bug (Availability / Data Integrity)
- **Files & Lines:** `YouTubeDataClient.java:36, 40-43`, `YouTubeIntegrationService.java:49-50, 78-82`, `YouTubeSyncWorker.java:59, 68-76`
- **Evidence:** YouTube Data API v3 omits `"items"` on HTTP 200 for non-existent `@handle` lookups and returns 404 for deleted/private playlists, both throwing `YOUTUBE_REQUEST_REJECTED` (`retryable=false, quota=false`). `YouTubeIntegrationService.request()` (line 81) marks the shared `youtube_api_configurations` row `REJECTED` on *any* non-retryable failure, causing `YouTubeSyncWorker.scheduleDue()` (line 70) to skip every channel sharing that API key indefinitely.
- **Recommended Fix:** Mark `connection_status = 'REJECTED'` only on credential errors (`API_CONFIGURATION_REJECTED` / 401 / 403); treat HTTP 200 without `"items"` as empty results and skip/prune 404 playlists cleanly.

#### `AUDIT-019` — Directory Sync Trigger Never Updates `state` and Ignores `users.status`/`deleted_at`, Leaving Archived/Deleted Profiles `ACTIVE`
- **Severity:** HIGH | **Category:** Bug / Data Integrity
- **Files & Lines:** `V57__populate_directory_and_sync_sources.sql:8-18, 63-71, 96-97`, `DirectoryAccountActions.java:50-51`
- **Evidence:** `directory_sync_source()` computes `archived`, yet its `UPDATE directory_people` statement never updates `state`; `directory_user_contact_sync` only fires on `UPDATE OF phone_e164, email` (ignoring `status`/`deleted_at`), and `directory_source_feed` omits `u.deleted_at`/`u.status`.
- **Impact:** Archiving/soft-deleting users, children, or guests leaves their `directory_people` records `ACTIVE` permanently.
- **Recommended Fix:** Add a Flyway migration updating `directory_source_feed`, `directory_user_contact_sync`, and `directory_sync_source()` to transition `directory_people.state` between `'ACTIVE'` and `'ARCHIVED'`.

---

### Frontend Public Pages, Watch & Admin UI

#### `AUDIT-020` — Advertisements on `/watch` and `/market` Are Permanently Invisible (`opacity: 0`) While Firing Paid Impressions
- **Severity:** HIGH | **Category:** Bug / UI
- **Files & Lines:** `AdvertisementBox.tsx:100-103, 187-191`, `globals.css:114-131`, `CatalogWatch.tsx:58`, `Watch.tsx:116`, `MarketPage/BottomParts.tsx:74`
- **Evidence:** `AdvertisementBox` sets `data-scroll-reveal="pop"` (`opacity: 0; filter: blur(8px)` until `ScrollRevealObserver` adds `.is-visible`), but `ScrollRevealObserver` is only mounted on `Home.tsx` and `KidsZonePage.tsx`—not on `/watch` or `/market`.
- **Impact:** Ads load media, occupy layout space, and fire `POST /api/v1/advertisements/{id}/impression`, yet stay completely invisible to visitors.
- **Recommended Fix:** Mount `ScrollRevealObserver` globally in `PublicPresentation`/`RootLayout` or remove `data-scroll-reveal="pop"` from `AdvertisementBox.tsx`.

#### `AUDIT-021` — All 7 Google Drive Programme Videos on `/about-us` Are Hard-Blocked by CSP (`frame-src`)
- **Severity:** HIGH | **Category:** Bug / Security Config
- **Files & Lines:** `aplus_kids_web/next.config.ts:18`, `AboutUsPage.tsx:3129-3141, 3318-3327`, `aboutUsData.ts:272-275, 304-305, 473-475, 503-505, 533-534, 621-624, 652-653`
- **Evidence:** `AboutUsPage.tsx` embeds `https://drive.google.com/file/d/<id>/preview`, which is not in `next.config.ts:18` `frame-src` (nor Nginx `frame-src`). Also `toEmbedVideoUrl()` fails on `/shorts/` and multi-param YouTube URLs.
- **Recommended Fix:** Migrate those 7 videos to YouTube (or allow `https://drive.google.com` in `frame-src`) and reuse `youtubeId()` from `watchModel.ts`.

#### `AUDIT-022` — `countries.ts` Maps UK, France, Serbia, Congo, etc. to Deprecated Non-ISO Codes & Exposes Non-Countries
- **Severity:** HIGH | **Category:** Bug / Data Integrity
- **Files & Lines:** `aplus_kids_web/src/utils/countries.ts:17-35`, `RegisterPage.tsx:9, 234`, `KidsChamp.tsx:6, 112, 137`; backend `DirectoryEdits.java:40`
- **Evidence:** Generating all 676 `AA..ZZ` pairs via `Intl.DisplayNames` lets alphabetically later deprecated codes overwrite valid ISO 3166-1 alpha-2 codes (`United Kingdom -> UK`, `France -> FX`, `Serbia -> YU`, `Congo - Kinshasa -> ZR`, `Timor-Leste -> TP`) and includes non-countries (`Pseudo-Accents`, `Pseudo-Bidi`, `European Union`, `United Nations`). Backend `DirectoryEdits.java:40` validates strictly against `Locale.getISOCountries()`.
- **Recommended Fix:** Replace the `AA..ZZ` loop with an authoritative list of the 249 officially assigned ISO 3166-1 alpha-2 country codes.

#### `AUDIT-023` — Broken `/live` 404 Link in `WatchSchedule.tsx`, Disabled View Counts in `Watch.tsx`, Broken Vimeo/Uploaded Videos in `SpecialEventPopup.tsx`, and Trapping Birthday Modals
- **Severity:** HIGH | **Category:** Bug / Accessibility
- **Files & Lines:**
  - `WatchSchedule.tsx:16` (`<Link href="/live">` — no `/live` route exists → 404)
  - `Watch.tsx:81` (`useWatchViews([])` — passes empty array, permanently disabling site view counts and Popular sorting)
  - `SpecialEventPopup.tsx:20, 59-67, 129-136` & `SpecialEventsSection.tsx:21` (Vimeo URLs render black box; `/api/v1/site-media/*.mp4` misses `resolveApiBaseUrl()`; empty URL renders broken `"Watch temporary event video"` link)
  - `Birthday.tsx:394-413, 907-911, 1060-1122` (`sureModalOpen` & `summaryOpen` have no Cancel/Back/Close/Escape, trapping users; `requestKey.current` is never reset on edit/success causing 409 Conflicts; logged-in users aren't linked via auth header; `"Saving birthday request?"` typo; `target="_blank"` missing `rel="noopener noreferrer"`)
  - `ProfileDashboard.tsx:74-91, 209-268, 286-303, 422-430, 827-831` & `auth.ts:231-240` (unhandled promise rejections permanently lock Save/Remove/Claim buttons and Logout modal on network error)
- **Recommended Fix:** Fix `/live` link target; pass active YouTube IDs to `useWatchViews`; support Vimeo & `publicUrl()` in `SpecialEventPopup`; convert Birthday modals to `AccessibleDialog` and reset `requestKey` on edit/success; add `try/catch/finally` around every async action in `ProfileDashboard` and `auth.ts:logout()`.

#### `AUDIT-024` — Unlayered Global `:hover`/`:active` CSS Rules & Laptop Breakpoint Gap (`1024px–1279px`) Breaking Hero & Buttons
- **Severity:** HIGH | **Category:** UI / CSS (Tailwind v4)
- **Files & Lines:** `globals.css:51-71`, `HeroSection.tsx:12, 70-83`, `public-mobile.css:2, 48-61`, `TaskBar.tsx:269, 277`
- **Evidence:**
  1. Unlayered `:where(button, ...):hover` rules in `globals.css:51-71` override Tailwind v4 `@layer utilities` site-wide (`hover:shadow-*`, `hover:brightness-*`, `transition-*`), causing icon/close/toggle buttons to jump `-2px` with grey shadows.
  2. `TaskBar` switches to the 124px fixed desktop header at `laptop:` (`1024px`) while `HeroSection` waits until `desktop:` (`1280px`), hiding the secondary Hero CTA and causing the fixed header to overlap the Hero across `1024px–1279px`.
- **Recommended Fix:** Move global button defaults into `@layer base` (scoping hover lift to explicit button classes) and align `HeroSection`'s desktop breakpoint to `laptop:`.

#### `AUDIT-025` — Stale `localStorage` Drafts Clobber Multi-Admin CMS Edits; Broken Draft Previews; Disconnected Footer/Kids Zone CMS; SSE Remounts Active Kids Champ Workspaces
- **Severity:** HIGH | **Category:** Bug (Admin Panel)
- **Files & Lines:** `useAdminStorage.ts:15-23, 34-37, 50-73`, `PublishAllButton.tsx:10-35`, `KidsChampAdmin.tsx:6957, 6992, 7157, 7168, 7243`, `app/admin/footer/page.tsx:5`, `Footer.tsx:7-17`, `KidsZonePage.tsx:10-24`, `Shortcuts.tsx:14-16`
- **Evidence:**
  - `useAdminStorage` snapshots server data into `localStorage` on read-only mount and subsequently never re-fetches from the server while any local key exists; `PublishAllButton` publishes all 11 local keys without confirmation, double-click guard, or optimistic concurrency check.
  - `useAdminDisplayContent` ignores `_draftKey` (breaking `?adminPreview=1` and `?footerPreview=1` everywhere except `/about-us`); `Footer.tsx` and `KidsZonePage.tsx` never consume `aplus-published-footer-content` or `aplus-published-kids-zone-content`; `Shortcuts.tsx:15` hardcodes `label === "Birthdays" || label === "Kids Champ"`, silently dropping renamed/added shortcuts.
  - `KidsChampAdmin.tsx` embeds SSE `liveVersion` in React `key` props (`overview-${liveVersion}`, `submissions-${liveVersion}`, `messaging-${liveVersion}`), unmounting active tabs and wiping admin filters, bulk selections, unsaved drafts, and open modals on every incoming public submission.
- **Recommended Fix:** Write `localStorage` drafts only on explicit edits with server `updatedAt` conflict checks; pass `liveVersion` as a prop rather than React `key`; restore `?adminPreview=1` support; wire or retire Footer/Kids Zone CMS editors; remove the hardcoded shortcut label filter.

---

### DevOps, Reverse Proxy & Deployment Security

#### `AUDIT-026` — Reverse Proxy Security Gaps: Spoofable `X-Real-IP` on Nginx SSE Route, Missing Caddy SSE Limits & Overbroad `APLUS_TRUSTED_PROXIES`
- **Severity:** HIGH | **Category:** Security / DevOps
- **Files & Lines:** `deploy/nginx/default.conf:18-30`, `deploy/nginx/tls.conf:22-34`, `deploy/ovh/Caddyfile:21-26`, `deploy/compose.yml:12`, `PublicRequestRateLimitFilter.java:116-141`
- **Evidence:** Nginx `location = /api/v1/kids-champ/events` omits `proxy_set_header X-Real-IP $remote_addr;` while `APLUS_TRUSTED_PROXIES` trusts all of RFC1918 (`10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16`), enabling `X-Real-IP` spoofing from private/loopback hops. Production `Caddyfile` imposes zero SSE connection limits (unlike Nginx's `limit_conn`) and sets `flush_interval -1` globally on `/api/*`.
- **Recommended Fix:** Set `proxy_set_header X-Real-IP $remote_addr;` on Nginx SSE blocks; restrict `APLUS_TRUSTED_PROXIES` to the specific Docker bridge subnet; enforce SSE connection/rate limits in Caddy or route via Nginx.

#### `AUDIT-027` — Broken OVH Release/Migration Tooling (`V60` Gate, Missing `YOUTUBE_ENCRYPTION_KEY`, Empty Manifest Crash) & World-Readable (`0444`) Unencrypted Secret Backups
- **Severity:** HIGH | **Category:** Security / DevOps
- **Files & Lines:** `deploy/ovh/start-profiles-only.sh:28-29, 40`, `deploy/tools/prepare_release.py:229, 233-271`, `deploy/tools/validate_snapshot.py:61-62`, `deploy/ovh/install.sh:24-30, 48`, `deploy/ovh/recover-first-install.sh:75`, `deploy/ovh/publish.sh:23`, `deploy/ovh/backup.sh:11-18`, `aplus_kids_api/docker-entrypoint.sh:4-11`
- **Evidence:**
  - `start-profiles-only.sh:40` aborts on schema `V62` (hardcodes `<> '60'`).
  - `prepare_release.py` omits `youtube_encryption_key`, breaking decryption of saved YouTube API keys after migration; writes `"\n"` for empty media manifests (crashing `validate_snapshot.py:61` and `sha256sum --check` in `install.sh:48` & `recover-first-install.sh:75`).
  - `publish.sh:23` `sed` silently does nothing if `APLUS_BACKGROUND_WORK_ENABLED` is absent.
  - `install.sh:29` installs host secrets with mode `0444` (world-readable); `backup.sh:14-18` stops the live API for the entire dump+tar duration and copies plaintext `/etc/apluskids` secrets unencrypted into backups (excluded from `SHA256SUMS`); `docker-entrypoint.sh:4-11` exports all secrets into `/proc/1/environ` and uses `-f` instead of `-s` on `smtp_password`.
- **Recommended Fix:** Update `start-profiles-only.sh` after V61–V62 review; include `youtube_encryption_key` in release packaging; handle empty manifests gracefully and append missing keys in `publish.sh`; tighten host secrets to `0440` with dedicated service GIDs, encrypt backups, use online `pg_dump` without stopping `api`, and load secrets via Spring `configtree:/run/secrets/`.

---

## 4. MEDIUM Findings (`AUDIT-028` – `AUDIT-054`)

| ID | Category | Finding Summary | Exact Files & Lines |
|---|---|---|---|
| `AUDIT-028` | Security | **Public Access to Draft/Paused/Archived/Expired Ads & Inactive Event Covers:** Unauthenticated callers with a UUID can fetch unpublished assets, trigger redirects, and inflate metrics on non-active ads or inactive events. | `AdvertisementService.java:15-17`, `SpecialEventService.java:25` |
| `AUDIT-029` | Security | **Session Invalidation & Refresh Reuse Gaps:** `logout()` doesn't invalidate active 10-min access JWTs; `ProfileService.deleteAccount()` and `AccountManagementAdminController.updateAccount()`/`deleteAccount()` fail to set `credentialsChangedAt`/revoke refresh tokens; `RefreshTokenEntity.tokenFamilyId` is never propagated on rotation (no replay family revocation); `ActiveAdministratorFilter` has a 1-second `iat` grace window. | `AuthService.java:147-195`, `RefreshTokenEntity.java:25-26`, `ProfileService.java:212-223`, `AccountManagementAdminController.java:56-82`, `ActiveAdministratorFilter.java:71-74` |
| `AUDIT-030` | Security | **Insecure Cookie Default (`cookie-secure: false`) & Missing CSRF/Origin Check on Cookie-Only Auth Endpoints:** `POST /api/v1/auth/refresh` and `/logout` rely solely on `aplus_refresh` cookie with `.csrf().disable()` and no custom header/Origin validation (`auth.ts` sends simple POSTs with no headers). | `application.yml:68-69`, `SecurityConfiguration.java:133`, `AuthController.java:36-57`, `aplus_kids_web/src/utils/auth.ts:155-167, 231-240` |
| `AUDIT-031` | Security / Bug | **Password Resets Permitted for `DELETED`, `SUSPENDED`, `PENDING_VERIFICATION` & `bootstrapPending` Accounts:** Resets overwrite `passwordHash` and clear lockouts even on deleted/bootstrap-pending accounts (bypassing bootstrap password-change reuse checks). | `AuthService.java:197-226, 277-293`, `AdministratorManagementService.java:128-132` |
| `AUDIT-032` | Security / Integrity | **Concurrency / TOCTOU Races:** Simultaneous mutual suspension/demotion of the last 2 Super Admins leaves 0 active Super Admins; concurrent `DELETE /profile/children/{id}` replays a single-use OTP and bypasses the last-child invariant; concurrent deletion-code requests bypass the 1-minute cooldown. | `AdministratorManagementService.java:179-227, 268`, `ProfileService.java:136-177, 225-248`, `ProfileActionCodeRepository.java:8-10`, `AccountPermanentDeletionService.java:72-82` |
| `AUDIT-033` | Security / Bug | **Incomplete URL Validation in Ads & Overly Permissive External Host Regex in Special Events:** `AdvertisementService.url()` accepts `/\evil.com`, spaces, control chars, and >2048-char URLs (crashing `URI.create()` with 500 on click); `SpecialEventService.validVideoUrl()` permits arbitrary external hosts (`https://attacker/api/v1/site-media/<uuid>.mp4`). | `AdvertisementService.java:16, 30`, `AdvertisementEntity.java:17, 21`, `SpecialEventService.java:41` |
| `AUDIT-034` | Bug / Integrity | **Unvalidated Admin Account Edits & Unbounded Child Profiles:** `AccountManagementAdminController.updateAccount()` lacks `@Valid` and `InputNormalizer` (saving non-E.164 phones breaks phone login or throws 500 >20 chars); `ProfileService.addChild()` has no max child limit (unlike registration's `max = 10`). | `AccountManagementAdminController.java:56-66, 117`, `ProfileService.java:114-123` |
| `AUDIT-035` | Security / Storage | **Hardcoded API Origin in CMS Media URLs & Unbounded Orphaned `site-media` Disk Storage:** `MediaUploadField.tsx:21` saves `${resolveApiBaseUrl()}${body.url}` (baking `http://localhost:8081` into CMS JSON) and crashes on non-JSON 413/502 responses; `SiteMediaController` has no DB tracking, delete API, or `MediaCleanupService` cleanup for up to 150 MB uploads. | `SiteMediaController.java:22-41`, `MediaCleanupService.java:22-27`, `MediaUploadField.tsx:10, 19, 21` |
| `AUDIT-036` | Performance | **Backend N+1 Queries, Full-Table In-Memory Scans & $O(N^2)$ Loops:** `AccountManagementAdminController` (`users.findAll()`, `guests()`), `AdvertisementService.history()` (300 lazy `actor` N+1 queries) & `analytics()` (unfiltered by `id`), `AccountPermanentDeletionService` (300+ loop queries), `KidsChampAdminService.participants()`/`duplicateAnalysis()`/`processAutomaticZips()` (`users.findAll()` every 60s), and `optOutWhatsAppByPhone()` loading all submissions on every `"STOP"` webhook. | `AccountManagementAdminController.java:29-54`, `AdvertisementService.java:18, 20`, `AccountPermanentDeletionService.java:128-133, 164-177`, `KidsChampAdminService.java:63, 84, 118-171, 227-251, 367-378, 480-487, 550, 974, 1026-1031` |
| `AUDIT-037` | Bug | **`GlobalExceptionHandler` Converts Standard 4xx/404/405/413/409/Validation Errors to `500 INTERNAL_ERROR`:** Unmapped Spring MVC exceptions, `DataIntegrityViolationException`, `EmptyResultDataAccessException` (`BirthdayRequestsController.media()`), non-UUID `place` filter (`DirectoryFilters.java:37`), unvalidated Kids Champ lengths/ISO-2 codes, and raw `IllegalArgumentException`/`IllegalStateException` all return HTTP 500; non-503 `ResponseStatusException` hardcodes `SERVICE_UNAVAILABLE`. | `GlobalExceptionHandler.java:45-56`, `BirthdayRequestsController.java:62`, `DirectoryFilters.java:37`, `KidsChampService.java:83-114`, `KidsChampWhatsAppAdminService.java:50, 57-60`, `KidsChampBatchEntity.java:68` |
| `AUDIT-038` | Bug / Integrity | **Phone Normalization Mismatch (`07...` vs `+94...`) Breaks Guest Claiming & Directory Deduplication:** `KidsChampService.normalizeGuestPhone()` stores `077...` without `+94`, while registered/imported/birthday records use `+9477...` and `V57` copies `g.phone_e164` verbatim. | `KidsChampService.java:86, 159, 198-209`, `KidsChampRepositories.java:33-34`, `V57__populate_directory_and_sync_sources.sql:14-18` |
| `AUDIT-039` | Bug / Integrity | **`birthday_requests.phone_two` Wiped From `directory_methods` on Status Update:** `V57` trigger deletes and rebuilds `directory_methods` using only `phone_one`, erasing manually inserted `phone_two`. | `BirthdayRequestsController.java:43-45`, `V57__populate_directory_and_sync_sources.sql:20-23, 72-76, 103` |
| `AUDIT-040` | Security (Crypto) | **WhatsApp Encryption Falls Back to `JWT_SECRET` & Calls Blocking `SecureRandom.getInstanceStrong()`:** Key reuse couples session signing keys with DB ciphertext (rotating `JWT_SECRET` bricks WhatsApp credentials) and lacks key versioning/AAD. | `KidsChampWhatsAppAdminService.java:25-36, 148`, `application.yml:62, 81` |
| `AUDIT-041` | Security / Perf | **Unvalidated `graphApiVersion` Path Manipulation & Blocking External HTTP Inside `@Transactional`:** Unvalidated `graphApiVersion` is concatenated into `https://graph.facebook.com/` URLs; Meta/YouTube HTTP calls with 20–30s timeouts hold open HikariCP DB connections; `syncTemplates()` ignores Meta pagination beyond 100 templates. | `KidsChampWhatsAppAdminService.java:45, 54-77, 103-122, 147`, `YouTubeIntegrationService.java:32-42` |
| `AUDIT-042` | Bug | **YouTube Sync Job `attempts` Never Resets on Page Progress:** Daily quota pauses and transient errors accumulate permanently across pages, causing premature `FAILED` transitions and inflated backoff. | `YouTubeJobs.java:37-49`, `YouTubeSyncWorker.java:26-27, 67` |
| `AUDIT-043` | Bug / ToS | **YouTube 29/30-Day Retention Gaps:** Public `/api/v1/youtube/options` returns stale/blank-name channels past 29/30 days; deleted YouTube playlists remain visible 29 days; >24h quota pause skips remaining playlists (`metadata_checked_at > now() - interval '1 day'`). | `YouTubePublicController.java:17`, `YouTubeStore.java:55, 128-130`, `YouTubeCatalogWriter.java:25, 59-64, 75-81` |
| `AUDIT-044` | Security / Bug | **Unescaped SQL `LIKE` Wildcards in `submissionsPage()` & Missing `nosniff`/`no-store` on Admin Photo Endpoint:** `%`/`_`/`\` aren't escaped in `childName`/`trackingCode`/`hometown` searches; `KidsChampAdminController.photo()` omits `X-Content-Type-Options: nosniff` and `Cache-Control: no-store`. | `KidsChampAdminService.java:69-70`, `KidsChampAdminController.java:68-73` |
| `AUDIT-045` | Bug / Integrity | **WhatsApp Webhook State-Machine Regression & Partial Commit on HTTP 400 + Wrong UUID Cleanup in `permanentlyDeleteAccountData()`:** `failed()` can revert `DELIVERED`/`READ` recipients back to `FAILED`; swallowed exception in `@Transactional` webhook commits partial batch on 400; `permanentlyDeleteAccountData()` deletes `kids_champ_ignored_guest_matches` using `GuestContact` UUIDs instead of `GuestParticipant`/`ChildProfile` UUIDs. | `KidsChampWhatsAppWebhookController.java:35-54`, `KidsChampMessageRecipientEntity.java:40-55`, `KidsChampAdminService.java:122, 147-148, 716-723` |
| `AUDIT-046` | Bug / Security | **Background Workers Ignore `aplus.background-work.enabled=false`, `DirectoryJobWorker` Head-of-Line Starvation & Shared Public/Admin SSE Pool:** Several scheduled tasks ignore `background-work.enabled`/`!bootstrap`; `DirectoryJobWorker` selects `LIMIT 1` without `SKIP LOCKED`; public `/kids-champ/events` shares the 200-connection cap with admin SSE, enabling admin SSE starvation. | `KidsChampZipProcessingListener.java:14-32`, `KidsChampAdminService.java:1033-1040`, `WhatsAppCloudDelivery.java:10-26`, `DirectoryJobWorker.java:9-23`, `KidsChampLiveUpdates.java:12-32` |
| `AUDIT-047` | Bug / Leak | **Unhandled `InvalidPathException` Leaks Uploaded Files on Disk & Partial `InputStream.read()`:** `Paths.get(originalFilename)` throws unchecked `InvalidPathException` *after* writing files to disk in both `KidsChampStorage` and `AdvertisementStorage`, returning 500 and leaking files permanently; `AdvertisementStorage.java:6` uses `in.read(header)` instead of `readNBytes(16)`. | `KidsChampStorage.java:81-88, 249-253`, `AdvertisementStorage.java:6, 8` |
| `AUDIT-048` | UI / CSS | **Tailwind CSS v4 Utility Cascade Conflicts Breaking Error Borders, OTP Font Size, Selected Calendar Days, Active Filters & Red Destructive Buttons:** Base class strings containing `bg-white`, `border-slate-200`, `text-slate-600`, `text-sm`, `w-full`, `min-h-10`, `px-4` override appended state utilities (`border-red-500`, `bg-blue-50`, `bg-red-50`, `bg-slate-100`, `text-red-700`, `text-lg`, `w-auto`) due to Tailwind v4 compiled stylesheet declaration order. | `ProfileDashboard.tsx:178, 649-650, 706`, `KidsChampAdmin.tsx:864, 2300, 3755, 4961, 5631-5678, 6321`, `AccountManagementWorkspace.tsx:502, 560`, `HomeAdmin.tsx:460, 664`, `directory/RecordEditor.tsx:39`, `ChildrenContactsWorkspace.tsx:69`, `InfoPageAdmin.tsx:68, 83-85` |
| `AUDIT-049` | Bug (Admin) | **Kids Champ Rejection Reason Discarded; Broken `"New"` / Calendar `"reviewed"` Pagination; Missing Destructive Confirmations; Duplicate Record Creation on Upload Failure; `AdminShell` Infinite `"Checking"` State; Misleading `SUPER_ADMIN_REQUIRED` Toast & Draft-Wrapped Live `SpecialEventsAdmin`:** Multiple confirmed functional defects in the Admin UI. | `KidsChampAdmin.tsx:1932, 1946, 2010, 2039, 2049, 2206, 3550, 5981, 6567`, `KidsChampWhatsAppMessaging.tsx:77-88`, `youtube/ConfigurationPanels.tsx:9`, `youtube/VideosPanel.tsx:24`, `SpecialEventsAdmin.tsx:43`, `MinimalAdvertisementManagementWorkspace.tsx:39`, `AdminShell.tsx:24-47, 63-67`, `AdminNotice.tsx:57-59`, `HomeAdmin.tsx:60-63, 350-401, 547-584, 750-752` |
| `AUDIT-050` | Bug (Public) | **SSR Hydration Mismatches (`new Date()` in Render), `PublishedContentProvider` Full-Tree Remounts on Poll, `CatalogWatch` Tab/Reset/Pagination Bugs & `TVScheduleSection` Local-Timezone + 60s Scroll Snap-Back:** Time-based SSR mismatches; `key={JSON.stringify(snapshot)}` wipes active playback/state; tab filtering falls back to all videos; schedule ignores `Asia/Colombo` and resets horizontal scroll every minute. | `CatalogWatch.tsx:16, 40-49, 61-62`, `Watch.tsx:87-88`, `WatchSchedule.tsx:10-11`, `KidsChamp.tsx:189`, `RegisterPage.tsx:186`, `Birthday.tsx:274-317`, `PublishedContentProvider.tsx:31-57`, `TVScheduleSection.tsx:28-30, 54, 87-90` |
| `AUDIT-051` | Bug / UX | **Kids Champ Keystroke Tracking Storm & Refresh Overlay Spam; `ProfileDashboard` Fake Non-Persistent Toggles & Broken Pagination; `RegisterPage` Duplicate Combobox IDs; `LocationFields` Stuck Popover; `AdvertisementBox` Aborted-Fetch Flash:** Un-debounced tracking requests per keystroke after SSE update; anonymous `apiFetch` triggers refresh overlay; notification toggles don't persist; `LocationFields` popover has no blur/Escape dismissal. | `KidsChamp.tsx:57, 64, 76, 91, 107-110, 145`, `LocationFields.tsx:11-25`, `ProfileDashboard.tsx:57-72, 94-97, 462, 654-657, 773`, `RegisterPage.tsx:42-137`, `AdvertisementBox.tsx:66-78` |
| `AUDIT-052` | Bug / A11y | **`TaskBar` Stale Username, SSR Blackout, `/about-us` Active-Tab Bug & `/admin-invitation` Collision; `AboutUsPage` Reduced-Motion Bypass & Modal Touch Hijack; Missing Modal Focus Traps & Broken Anchors/Search Page:** `TaskBar` ignores `"aplus-auth-cleared"`, returns `null` during SSR, never highlights Info (`/info` redirects to `/about-us`), hides on `/admin-invitation`; `InfoMotion` ignores OS `prefers-reduced-motion`; modals across `SpecialEventPopup`, `TaskBar`, `ProfileDashboard`, `ProductDetails` lack focus traps/Escape; `/kids-zone#kids-champ` and `/watch#watch-trailers` anchors don't match DOM IDs; `/search` renders under fixed header; footer social icons are `href="#"`. | `TaskBar.tsx:108, 167-189, 261, 333-338, 408-577`, `navigationItems.ts:31-35`, `PublicPresentation.tsx:9`, `AppFooter.tsx:10`, `InfoMotion.tsx:8-24`, `public-mobile.css:155-164`, `AboutUsPage.tsx:457, 533-586, 4614-4664`, `SpecialEventPopup.tsx:23-32`, `ProductDetails.tsx:99-288`, `Products.tsx:179-245`, `Footer.tsx:10-11, 107-118`, `TrailersSection.tsx:56`, `src/app/search/page.tsx:1-8` |
| `AUDIT-053` | Performance / DevOps | **Heavy Unoptimized Multi-MB Assets on `/market` & Container Hardening Gaps:** `/market` eagerly downloads 4 hero PNGs (6.45 MB) + 9 product PNGs (14.6 MB) simultaneously; orphaned 10.8 MB/10.3 MB assets sit in `public/`; Nginx/Caddy containers run as root without healthchecks, `no-new-privileges`, or `cap_drop`; `compose.public.yml` runs Nginx alongside Caddy; `compose.tls.yml` merges port `8080` onto `8443`. | `MarketPage/HeroSection.tsx:40-52`, `MarketPage/Products.tsx:16-112`, `Birthday.tsx:686`, `deploy/compose.yml:24-92`, `deploy/compose.public.yml:3-22`, `deploy/compose.tls.yml:3-7` |
| `AUDIT-054` | Build / Quality | **Broken `npm run lint` (`18,016` Problems) & Real Lint/Hook Violations in `src/`:** `eslint.config.mjs` fails to ignore `.next-creative-check/`, `aplus_kids_web/aplus_kids_web/`, and `scripts/`, causing `npm run lint` to fail with 2,319 errors / 15,697 warnings. Inside `src/`, `TVSchedulePopup.tsx:90` fails `@next/next/no-html-link-for-pages`, and `AboutUsPage.tsx` has 3 `react-hooks/exhaustive-deps` warnings (`1595, 2068, 2244`) + 2 unused constants (`919, 4114`). | `aplus_kids_web/eslint.config.mjs`, `TVSchedulePopup.tsx:90`, `AboutUsPage.tsx:919, 1595, 2068, 2244, 4114` |

---

## 5. LOW Findings (`AUDIT-055` – `AUDIT-070`)

| ID | Category | Finding Summary | Exact Files & Lines |
|---|---|---|---|
| `AUDIT-055` | Bug | **Missing Null Guards & Status Check in Core Backend:** `AdministratorManagementService.changeRole()` doesn't reject `CANCELLED`/`REMOVED` memberships; `RegisterRequest` allows `"children": [null]` (NPE 500 at `AuthService.java:366`); `HeaderNavigationController`, `AdvertisementController.status()`, `AdvertisementService.apply()`, and `SpecialEventService.apply()` NPE on null bodies. | `AdministratorManagementService.java:179-185`, `RegisterRequest.java:15`, `HeaderNavigationController.java:24-26`, `AdvertisementController.java:6`, `SpecialEventService.java:28` |
| `AUDIT-056` | Bug / Security | **Core Backend Config & Cleanup Mismatches:** `VerificationEmailListener.java:38` hardcodes `"1 minute"` while `application.yml:66` sets `PT10M`; `SpecialEventService.guests()` doesn't cap list size or strip `\u001F`; `MediaCleanupService.purgeExpiredTokens()` doesn't prune `account_deletion_confirmations` or `security_attempt_budgets`; `AccountPermanentDeletionService.java:117` uses `String.equals()` instead of `MessageDigest.isEqual()`; `SecurityConfiguration` omits `iss` validation and `JwtAuthenticationConverter` for `@EnableMethodSecurity`. | `VerificationEmailListener.java:38`, `SpecialEventService.java:39-40`, `MediaCleanupService.java:70-77`, `AccountPermanentDeletionService.java:117`, `SecurityConfiguration.java:27, 43-45, 137` |
| `AUDIT-057` | Bug | **`DirectoryApprovals.repairProposal()` NPE on Null `original_district`:** `Map.of(...)` throws 500 NPE if a merged survivor has `NULL` `original_district`; `allMatching` loads 2 queries per target inside one transaction. | `DirectoryApprovals.java:72-76, 180-185` |
| `AUDIT-058` | Security | **Minor Admin IDOR on Saved Views:** `GET /api/v1/admin/directory/saved-views/{id}` omits `AND user_id = ?` (present on list and delete). | `DirectoryAdminController.java:35-37`, `DirectoryQueries.java:57` |
| `AUDIT-059` | Bug / Integrity | **Duplicate Pairs in `DirectoryQueries.candidates()` & Overseas `location_status = 'UNKNOWN'`:** Joining on `m.value` repeats pairs sharing 2+ phone numbers; `V59` marks non-`LK` records `UNKNOWN` (unlike `DirectoryEdits.normalize()`). | `DirectoryQueries.java:105-114`, `V59__resolve_unambiguous_localities_and_duplicate_search.sql:12-19` |
| `AUDIT-060` | Bug | **Soft-Deleted Records Exposed in Kids Champ & Leap-Year Feb 29 Birthday Rejected:** `KidsChampService.profilePage()` omits `DeletedAtIsNull`; `submit()` attaches to soft-deleted guest contacts; `findAllClaimable()` omits `guestContact.deletedAt is null`; `BirthdayRequestsController` rejects Feb 29 birthdays in non-leap years. | `KidsChampService.java:88-94, 144-149, 159`, `KidsChampRepositories.java:33-34, 74-75`, `BirthdayRequestsController.java:27-30` |
| `AUDIT-061` | Performance | **Secondary Database Index & Query Issues:** `YouTubeStore.videos()` `OR ... ILIKE` defeats `youtube_videos_search_idx`; `bulkOverride()` re-queries CMS JSON per video; `YouTubeJobs.count(String where)` is `public` with raw SQL fragment; `DirectoryAccountActions.eraseDirectory()` full-scans `directory_revisions` with `LIKE '%uuid%'`; missing indexes on `legacy_contact_import_rows(row_kind, sheet_name)` and `directory_location_aliases(place_id)`; `ImportedContactsAdminController` counts erased tombstones. | `YouTubeStore.java:71-88, 105`, `YouTubeJobs.java:66`, `DirectoryAccountActions.java:105`, `DirectoryQueries.java:54, 71`, `ImportedContactsAdminController.java:26-33, 52` |
| `AUDIT-062` | Bug / A11y | **`YouTubePlayer.tsx` State & Script Tag Leaks:** `ready`/`error` don't reset on `videoId` change; retries append duplicate `<script src=".../iframe_api">` tags; `aria-label` is on a roleless `<div>` instead of `iframe.title`. | `YouTubePlayer.tsx:16-30, 36-61` |
| `AUDIT-063` | UI / Bug | **Mobile Popup Overflows, Missing `sitePath()` Calls, Auth Top-Padding Collisions & Market Preview Copy Defects:** Unresponsive `p-12`/`text-[62px]` in `TVSchedulePopup`; `TrailerPopup` close button clipped on narrow screens; raw `/...` asset paths break subpath deployments; `ResetPasswordPage`/`VerifyEmailPage` lack `data-public-auth` & `pt-28`; Market wishlist has no `onClick` and mixes `$49`/`30-day` with `Rs. 1,200`/`7-day`. | `TVSchedulePopup.tsx:24, 43, 49, 91`, `TrailerPopup.tsx:23-47`, `MarketPage/*`, `KidsChamp.tsx:166-186`, `Birthday.tsx:205-686`, `ResetPasswordPage.tsx:45`, `VerifyEmailPage.tsx:7` |
| `AUDIT-064` | Bug / SEO | **Duplicated Document Titles, Sitemap Trailing-Slash Mismatch, Missing Root Error Boundaries & Undefined Font Vars:** Child pages produce `"Log In | A Plus Kids TV | A+ Kids TV"`; `sitemap.ts` omits trailing slashes while `next.config.ts` sets `trailingSlash: true`; no root `error.tsx`/`not-found.tsx`; `globals.css:17-18` references undefined `--font-geist-sans`/`--font-geist-mono`. | `src/app/layout.tsx:34`, `src/app/sitemap.ts:5`, `globals.css:17-18` |
| `AUDIT-065` | Bug (Memory) | **Blob Object URL Memory Leak on Submission Drawer Photo Preview:** `URL.createObjectURL(blob)` is never revoked on drawer close or photo switch. | `KidsChampAdmin.tsx:7177-7183, 7278` |
| `AUDIT-066` | UI | **Duplicate Overlapping Floating `"Message queue"` Buttons:** Rendered simultaneously by `BatchesWorkspace` (`z-[105]`) and `KidsChampAdmin` (`z-[90]`) at identical bottom-right coordinates. | `KidsChampAdmin.tsx:3926-3935, 7288-7298` |
| `AUDIT-067` | Security / DevOps | **Real Contact Identifiers Hardcoded in Source & `.env.example`:** Hardcoded Sri Lankan mobile number in `KidsChampAdmin.tsx:6852`; real domain and personal Gmail address in `deploy/.env.example:14, 26`. | `KidsChampAdmin.tsx:6852`, `deploy/.env.example:14, 26` |
| `AUDIT-068` | Bug / UI | **Hardcoded August 2026 Default Dates & 2024–2027 Year Dropdowns:** Stale filter defaults and year selector breaks in 2028. | `KidsChampAdmin.tsx:1910-1915, 2448-2451, 4295-4300, 5190-5193` |
| `AUDIT-069` | Bug / Perf | **Unthrottled Background Polling When Tab Hidden, Sticky Error Banner & Unsynced Settings Form:** `YouTubeAdmin` (10s) and `KidsChampWhatsAppMessaging` (3s) poll while `document.hidden`; `YouTubeAdmin.load()` never clears `error`; `SettingsPanel` never syncs on `initial` refresh. | `YouTubeAdmin.tsx:9, 14, 19-20`, `KidsChampWhatsAppMessaging.tsx:63-66` |
| `AUDIT-070` | Bug / Hygiene | **UI Typos, Non-Null Assertion Risk, Dead Legacy Components, Bundler Divergence & Missing `rel="noopener noreferrer"`:** `"Submit for approval"` on direct admin invite; `?` instead of `—`/`·` in directory UI; `HeaderNavigationAdmin.tsx:73` `!` assertion crash risk; unused components (`AdvertisementManagementWorkspace.tsx`, `ImportedContactsWorkspace.tsx`, `WhatsAppAdminSettingsPanel.tsx`, `InitialLoadingScreen.tsx`, `Navbar.tsx`, `fonts.ts`, `MarketPage/Categories.tsx`); `Dockerfile` builds with `--webpack` while `package.json` uses default Turbopack; 7 admin `target="_blank"` links omit `rel="noopener noreferrer"`. | `AccountManagementWorkspace.tsx:541`, `directory/RecordEditor.tsx:17`, `ChildrenContactsWorkspace.tsx:80`, `HeaderNavigationAdmin.tsx:73`, `aplus_kids_web/Dockerfile:9`, `aplus_kids_web/package.json:7`, `AdminShell.tsx:84`, `app/admin/page.tsx:63, 100`, `YouTubeAdmin.tsx:22` |

---

## 6. Recommended Remediation Priority Order

1. **Immediate (Emergency — Do Before Any Push/Deployment):**
   - `AUDIT-001` (Rotate all exposed DB, SMTP, JWT, and Meta WhatsApp credentials; scrub credentials, `data/`, `node_modules/`, `.next/`, `target/`, and nested duplicate trees from Git history).
   - `AUDIT-002`, `AUDIT-003`, `AUDIT-004` (Decode normalized request paths in `ActiveAdministratorFilter`, `PublicRequestRateLimitFilter`, and `DirectoryApprovalRouteGuard`; add role check to `AdministratorSessionController`; remove bypassed legacy destructive endpoints).
   - `AUDIT-005`, `AUDIT-006` (Validate URL schemes server- and client-side to close stored XSS; fix `LoginPage.tsx` backslash/control-char open redirect).
2. **Pre-Production Hardening (Security & Governance):**
   - `AUDIT-007` – `AUDIT-016` (Protect `kids_champ_audit_log` from wipe & admin leak; enforce `SUPER_ADMIN` on live ad edits; close dual-approval & invited-admin bypasses; eliminate admin email enumeration; fix birthday/approval PII erasure; rate-limit ad redirects & fix 70 MB birthday upload/EXIF stripping; tighten CSP & move JWTs to `HttpOnly` cookies; fix CSV/SpreadsheetML formula injection).
   - `AUDIT-026`, `AUDIT-027` (Fix Nginx SSE `X-Real-IP`, Caddy SSE limits, OVH V62/YouTube-key/empty-manifest scripts, and `0444`/unencrypted backup secrets).
3. **Production Stability & Core Functional Bugs:**
   - `AUDIT-017` – `AUDIT-025` (Fix Kids Champ decoder starvation; stop YouTube 404/handle misses from marking shared API keys `REJECTED`; fix directory sync trigger `state`; restore invisible `/watch` & `/market` ads; fix CSP-blocked `/about-us` videos; fix `countries.ts` ISO codes; fix `/live` 404, Watch view counts, Special Events video playback, Birthday modals, `ProfileDashboard` promise locks, `globals.css` cascade, laptop hero layout, `localStorage` CMS overwrites, and SSE tab remounting).
4. **Medium & Low Hardening, Performance & Polish:**
   - `AUDIT-028` – `AUDIT-070` (Session/CSRF/TOCTOU/query performance fixes, Tailwind v4 utility collisions, ESLint config cleanup, accessibility & dead code cleanup).
