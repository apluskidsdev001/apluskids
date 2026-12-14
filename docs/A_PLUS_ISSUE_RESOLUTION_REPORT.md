# Current remediation checkpoint — 2026-10-23

## Latest verification continuation (authoritative over earlier checkpoints)

Added two real PostgreSQL refresh regression tests in `AuthenticationPersistenceTests`: successful rotation/revoked/expired rejection, and simultaneous rotation with exactly one successful caller and one unrevoked successor. Used a newly initialized temporary PostgreSQL 18 cluster on 127.0.0.1:55447, database `stabilization_security`, separate temporary media, existing test isolation configuration. All 51 migrations initialized successfully. First run failed because the expiry test violated the issued-before-expiry constraint; corrected the fixture dates, then reran: **12 tests passed, zero failures/errors/skips**, covering six authentication/persistence tests and six SSE/storage tests. The temporary cluster was stopped afterward; its files were retained. No existing database was used. Token-family propagation/reuse invalidation remains incomplete; single-use rotation is now integration-tested at the service transaction level (not HTTP).

Final frontend build with process-local `SITE_ORIGIN=https://audit.example.test` and `API_INTERNAL_URL=http://127.0.0.1:1` passed after the CMS hook change, 31 pages generated. ESLint src passed. Generated metadata confirms canonical URLs for Watch/About, route titles, noindex for private/admin routes, sitemap test origin, robots rules and manifest. Both legacy route `.meta` files contain status 308 and location `/about-us`; actual HTTP testing remains unrun because automatic execution policy rejected starting the local Next server. Nginx and Docker were not found on PATH. Browser test packages were not discovered in the root resolution path; real-browser dialog/CSP verification remains unrun, not declared impossible.

CMS hook now skips immediate network fetch when server payload is present, preserving preview and explicit storage/publish refresh events. This removes the confirmed hydration refetch; simultaneous fallback-request deduplication and browser request tracing remain outstanding.

FFmpeg assessed watchhero (1280x720, 12.833333 seconds, 10845074 bytes). Generated separate `watchhero.optimized.mp4` (same dimensions/duration, 2315235 bytes, muted video-only H.264) and `watchhero.poster.jpg`; full decode of derivative passed. Originals untouched. References deliberately unchanged pending comparative visual/motion review. No claimed page-transfer reduction from the unused video derivative.

Recount: 52026 tracked node_modules files + 6365 .next + 733 target = **59124**. `git check-ignore --no-index` confirms representative paths are ignored; no index cleanup. Separate staging build reproduction remains outstanding.

| Finding | Final status for this continuation |
|---|---|
| AKTV-001 | Partially implemented: atomic rotation implemented and PostgreSQL-verified; family reuse handling incomplete |
| AKTV-002 | Implemented but awaiting runtime verification: lifecycle/proxy/load coverage incomplete |
| AKTV-003 | Implemented but awaiting runtime verification: SQL counts, ownership and ordering assertions outstanding |
| AKTV-004 | Partially implemented: ingress/concurrency verification outstanding |
| AKTV-005 | Implemented but awaiting runtime verification: generated 308 output verified; HTTP chain unrun |
| AKTV-006 | Partially implemented: representative output verified; full metadata/base-path coverage outstanding |
| AKTV-007 | Implemented but awaiting runtime verification: real-browser focus/accessibility unrun |
| AKTV-008 | Partially implemented: image derivatives in use; video candidate decoded but not visually approved/switched |
| AKTV-009 | Partially implemented: redundant hydration fetch removed; fallback deduplication/traces outstanding |
| AKTV-010 | Partially implemented: uploaded-ad derivative work outstanding |
| AKTV-011 | Partially implemented: count/ignores verified; clean staging reproduction outstanding |
| AKTV-012 | Partially implemented: report-only trial not browser-verified |

Changed this continuation: authentication tests, `useAdminStorage.ts`, two new video/poster artifacts and this report; build/test generated outputs also updated. No commit/push/index edits. Current output contains test canonical origin: **rebuild with the real SITE_ORIGIN before release**, never publish this test build. Remaining work is not waived by passing builds.

## Latest implementation pass (supersedes statuses below)

| ID | Status | Current evidence / remaining work |
|---|---|---|
| AKTV-001 | Partially Resolved | Transactional pessimistic lock implemented; PostgreSQL concurrency and refresh regression suite outstanding. |
| AKTV-002 | Partially Resolved | Caps, heartbeat, expiry, client attribution and ingress limits implemented; three unit tests pass. Servlet/proxy/load verification outstanding. |
| AKTV-003 | Partially Resolved | Endpoint now returns Page with size 1–50, nonnegative page, submittedAt/id descending order and child/batch entity graph. Profile UI consumes pages. SQL-count, ownership and multi-page integration tests outstanding. |
| AKTV-004 | Partially Resolved | Four concurrent storage operations maximum, streamed byte limit and configurable free-space reserve (512 MiB) added. Three storage tests pass. Multipart ingress limits and upload concurrency/load tests still outstanding; existing 50 MB product limit retained. |
| AKTV-005 | Partially Resolved | Permanent redirects compile/build; HTTP/browser verification outstanding. |
| AKTV-006 | Partially Resolved | Public route metadata, private route noindex, sitemap, robots and manifest added. Configure SITE_ORIGIN at build time for canonical/sitemap URLs; none invented. Generated HTML inspection still outstanding. |
| AKTV-007 | Partially Resolved | Native modal dialog wrapper adds modal semantics, browser focus containment/background isolation, Escape and restoration. Browser/assistive-technology verification outstanding. |
| AKTV-008 | Partially Resolved | Original images preserved. Visually inspected WebP background 71414 bytes (1520x2378), product 79500 bytes (1200x1200), switched references. Video optimization remains outstanding; ffmpeg is available. |
| AKTV-009 | Partially Resolved | Root fetch reduced to shared footer; homepage/watch/Kids Zone fetch their own keys through server boundaries, context merges parent values. Client hook still re-fetches; request deduplication/runtime traces outstanding. |
| AKTV-010 | Partially Resolved | Added lazy loading/async decoding. Existing wrapper already reserves frame height/aspect ratio; raw image alone did not establish CLS. Uploaded-asset derivative strategy outstanding. |
| AKTV-011 | Partially Resolved | Ignore rules added, index untouched. Clean publication reproduction/recount outstanding. |
| AKTV-012 | Partially Resolved | Strict script policy added in report-only mode to both Nginx files. Enforced policy unchanged pending runtime compatibility. Browser console review, nonce/hash strategy and Nginx verification outstanding. |

Actual validation in this pass: production `npm run build` passed (31 generated pages); first standalone tsc failed on stale generated route-type disagreement, then build regenerated types and `tsc --noEmit --incremental false` passed. ESLint src passed. Maven offline `-Dtest=KidsChampLiveUpdatesLimitsTests,KidsChampStorageBoundsTests test` passed six tests with no failures/errors/skips and compiled backend/test sources. Build occurred before final WebP reference changes; final type check passed afterward. No production API/database was modified. Build fetches used existing configured CMS behavior and logged unavailable-data fallbacks.

Added CI workflow for frontend lint/build/types and only the isolated backend test classes above. Workflow itself has not run on GitHub. No dependencies installed, no Git-index changes or push. Files changed include history repository/service/controller and ProfileDashboard; KidsChampStorage and its new tests; AccessibleDialog and both popup components; public/private metadata layouts, sitemap/robots/manifest and metadata helper; CMS boundary/provider/root/page layouts; two new WebP assets and consumers; ad image loading attributes; Nginx report-only headers; CI workflow; this report. Original image assets remain unchanged.

This remains an incomplete remediation: do not interpret successful compilation as verification of database concurrency, query counts, live authorization, browser accessibility, CSP compatibility or deployment readiness.

## Follow-up: SSE controls and isolated tests

Added `aplus.sse.max-per-client` (default 6), trusted-proxy-aware client attribution, 15-second configurable heartbeat, monotonic expiration and idempotent capacity cleanup. Added Nginx per-client/global SSE caps (6/200), HTTP 429 rejection and 60-second idle read timeout in both configurations. Application lifetime remains five minutes; EventSource may reconnect afterward. Public heartbeat carries no submission information. Proxy limits span API replicas behind this Nginx instance, not multiple independent ingress servers. Cloudflare client-address restoration must be configured with trusted Cloudflare ranges before using these quotas behind Cloudflare.

`./mvnw.cmd -o -Dtest=KidsChampLiveUpdatesLimitsTests test` actually ran: **3 tests passed**, zero failures/errors/skips. Tests cover per-client admission, global cap including admin clients, expiration and reconnect. No Spring context/database/external services were started. Nginx syntax/runtime, real servlet disconnect/error callbacks, heartbeat network delivery and load behavior remain untested. AKTV-002 remains **Partially Resolved**. Refresh concurrency tests and remaining issue work are still outstanding.

Additional changed files: `KidsChampController.java`, `KidsChampLiveUpdates.java`, new `src/test/java/lk/apluskids/platform/kidschamp/KidsChampLiveUpdatesLimitsTests.java`, both `deploy/nginx` configuration files, and this report.

This checkpoint supersedes completion claims in the historical report below. The requested twelve-finding remediation is **incomplete**. No production readiness claim is made.

Initial inspection found extensive pre-existing modifications to backend source, configuration, frontend files and deleted/generated outputs. Those changes were preserved. Initial Git status was inspected but its very large output was truncated; a complete durable baseline was not captured. No commit, push, index removal, database operation, credential change or destructive cleanup was performed.

| Finding | Current status | Work and remaining verification |
|---|---|---|
| AKTV-001 | Partially Resolved | Added a dedicated pessimistic-write repository lookup used inside the existing refresh transaction. Backend compiles. Normal/expired/revoked/concurrent refresh tests and PostgreSQL race verification remain unrun. Token-family revocation was not added. |
| AKTV-002 | Partially Resolved | Added configurable combined emitter cap (200 default), finite lifetime (300000 ms default), synchronized admission and events endpoint request limiting (30/minute). Per-client connection caps, heartbeat, proxy alignment and lifecycle tests remain outstanding. |
| AKTV-003 | Open | Pagination and query-count verification outstanding. |
| AKTV-004 | Open | Layered upload controls and tests outstanding. |
| AKTV-005 | Partially Resolved | `/info` and `/about_us` now use permanentRedirect to `/about-us`. Type/lint checks pass; runtime redirect/base-path checks outstanding. |
| AKTV-006 | Open | Metadata work outstanding. |
| AKTV-007 | Open | Accessible dialog work outstanding. |
| AKTV-008 | Open | Media work outstanding; originals untouched. |
| AKTV-009 | Open | CMS request restructuring outstanding. |
| AKTV-010 | Open | Advertisement delivery work outstanding. |
| AKTV-011 | Partially Resolved | Added ignores for node_modules, .next, target, out, coverage and tsbuildinfo. Already tracked files remain tracked. Prior audit count was 59124; not recounted in this checkpoint. |
| AKTV-012 | Open | Runtime-tested report-only CSP strategy outstanding. |

Files changed in this checkpoint: `.gitignore`; `aplus_kids_api/src/main/java/lk/apluskids/platform/auth/AuthService.java`; `auth/refresh/RefreshTokenRepository.java` under the same platform package; `kidschamp/KidsChampLiveUpdates.java`; `security/PublicRequestRateLimitFilter.java`; `aplus_kids_web/src/app/info/page.tsx`; `aplus_kids_web/src/app/about_us/page.tsx`; this report. Compilation/type/lint commands may update generated build outputs.

Validation actually run: `tsc --noEmit --incremental false` and `eslint src` completed without diagnostics; combined shell exited 0. `./mvnw.cmd -o -DskipTests compile` exited 0, compiling 136 Java source files. No backend tests, production build, browser tests or database checks ran during this checkpoint. Docker was not found on PATH; alternative disposable PostgreSQL provisioning has not been investigated. No claim is made that concurrency, N+1, accessibility or runtime behavior has been verified.

Next work: add isolated refresh/lifecycle regression tests, finish SSE client quotas/heartbeat/proxy controls, then implement remaining findings and rerun complete validation. Repository publication cleanup must use a separately approved staging copy preserving source, public assets, lockfiles, migrations and sanitized deployment templates. Prove clean builds there before any future index cleanup; adding ignores alone does not untrack existing files.

---

# Historical report (not evidence of current completion)

# A+ KIDS TV — COMPLETE ISSUE RESOLUTION & STABILIZATION REPORT

**Date:** 2026-10-22  
**Project Directory:** `E:\Website\wwb\apluskids`  
**Authoritative Backend:** `E:\Website\wwb\apluskids\aplus_kids_api` (Spring Boot 4.1.0, Java 21, Flyway `V1`–`V51`)  
**Authoritative Frontend:** `E:\Website\wwb\apluskids\aplus_kids_web` (Next.js 16.2.6 App Router, React 19.2.5, TypeScript 5)  

---

## 1. Executive Summary

This report documents the complete technical reassessment, stabilization, and verification of the **A+ Kids TV** platform following:
1. The initial full project audit (`A_PLUS_FULL_CODE_AUDIT_REPORT.md`, findings `AKTV-001` through `AKTV-040`),
2. The backend reconciliation (`A_PLUS_API_RECONCILIATION_REPORT.md`), and
3. The repository relocation and deployment preparation (`docs/A_PLUS_FINAL_PROJECT_PREPARATION_REPORT.md`).

All work was performed under strict preservation rules:
- Recoverable source and workspace checkpoints were verified prior to modification (`C:\Users\NLE 03\.codex\checkpoints\apluskids-stabilize-20261022-181514` and `C:\Users\NLE 03\.codex\checkpoints\apluskids-final-20261022-170234`).
- The local development PostgreSQL service (`localhost:5432`), existing user accounts, administrator configurations, and local media directories (`aplus_kids_api/data/`) were left untouched.
- All automated database and media lifecycle tests were executed exclusively against an isolated, disposable PostgreSQL 18.6 cluster (`127.0.0.1:55440`) and external temporary storage directories.
- No previously applied Flyway migrations (`V1`–`V48`) were modified; schema additions were introduced via new versioned migrations (`V49`, `V50`, `V51`).
- Visual design, layouts, colors, animations, and branding across the Next.js frontend were preserved.

### Summary of Outcomes
- **Original Audit Findings (`AKTV-001`–`AKTV-040`):**
  - **36 findings** are **FIXED AND VERIFIED** in code and automated tests.
  - **2 findings** (`AKTV-001`, `AKTV-029`) are **PARTIALLY FIXED** in code/configuration, with external credential rotation and infrastructure/CDN provisioning documented as operational administrator actions.
  - **2 findings** (`AKTV-009`, `AKTV-023`) are **FIXED AND VERIFIED (Safeguarded Preview) / REQUIRES PRODUCT DECISION** for future live payment and e-commerce backend activation.
- **Additional Post-Consolidation Issues:** All **6** additional technical issues identified during the review of the API consolidation, frontend relocation, and stabilization changes were resolved and verified.
- **Automated Verification:**
  - **Backend Tests:** `102` total test executions across `5` isolated test runs (`90` main suite tests + `4` persistence/concurrency tests + `6` Super Admin bootstrap tests + `1` committed ZIP lifecycle test + `1` restored database migration upgrade test) — **102 PASS, 0 FAIL, 0 ERRORS**.
  - **Production Backend Build:** `.\mvnw.cmd package -DskipTests` — **PASS** (`aplus-kids-api-0.0.1-SNAPSHOT.jar`).
  - **Frontend Static Analysis:** `tsc --noEmit` and `eslint .` — **PASS** (`0` errors).
  - **Production Frontend Build:** `next build --webpack` — **PASS** (`28/28` routes compiled and generated).

---

## 2. Original Findings & Verified Statuses (`AKTV-001` – `AKTV-040`)

| ID | Original Finding Summary | Classification | Verification Evidence |
|---|---|---|---|
| `AKTV-001` | Local configuration files (`application-local.yml`, `application-whatsapp.yml`) auto-imported into default configuration | **PARTIALLY FIXED** | `application.yml:5` now uses `import: ${APLUS_LOCAL_CONFIG_IMPORT:}` so local files are never auto-imported unless explicitly opted in; `.dockerignore` excludes local YAML files. External credential rotation remains a required administrator action (Section 12). |
| `AKTV-002` | Public SSE endpoint (`/api/v1/kids-champ/events`) broadcasting administrative events | **FIXED AND VERIFIED** | `KidsChampController.java` and `KidsChampLiveUpdates.java` separate public refresh notifications from administrative event streams (`/api/v1/admin/kids-champ/events`). |
| `AKTV-003` | Unauthenticated guest submission overwriting `guest.email` and claiming eligibility on phone collision | **FIXED AND VERIFIED** | `KidsChampService.java:89-93` only assigns initial contact details when creating a new `KidsChampGuestContactEntity`. Verified by `BackendReconciliationTests.anonymousRepeatDoesNotOverwriteClaimIdentity`. |
| `AKTV-004` | OTP verification failure counter rolling back on exception in `AuthService` and `AccountPermanentDeletionService` | **FIXED AND VERIFIED** | `AuthenticationAttemptException` and `@Transactional(noRollbackFor = AuthenticationAttemptException.class)` in `AuthService.java:228,237,306` and `AccountPermanentDeletionService.java:86,108`. Verified by `AuthenticationPersistenceTests.wrongOtpAttemptsCommitAndRevokeTheToken`. |
| `AKTV-005` | `AuthService.login` evaluating password hash before checking `lockedUntil` | **FIXED AND VERIFIED** | `AuthService.java:90-102` locks the user row (`findLockedByEmail`/`findLockedByPhone`), checks `lockedUntil` before `passwordEncoder.matches`, and uses a dummy hash when the user is absent. Verified by `AuthenticationPersistenceTests.lockedAccountReturnsSameErrorForCorrectAndWrongPasswords`. |
| `AKTV-006` | Unbounded verification attempts on email verification, profile action codes, and invitation resend | **FIXED AND VERIFIED** | `V49__persistent_security_attempt_budgets.sql` + `SecurityAttemptBudget.java` (`Propagation.REQUIRES_NEW`) enforce a 5-attempt / 15-minute lock across `AuthService.verifyEmail`, `ProfileService.findActionCode`, `ProfileService.changePassword`, and `ProfileService.deleteAccount`. `AdministratorManagementService.resend` (`line 163`) no longer resets `verificationFailedAttempts`. Verified by `AuthenticationPersistenceTests.attemptBudgetSurvivesCallerRollbackAndCapsConcurrentRequests`. |
| `AKTV-007` | Missing active-administrator filter per request and role check gap for suspended administrators | **FIXED AND VERIFIED** | `ActiveAdministratorFilter.java` is registered in `SecurityConfiguration.java:134` and verifies live database status, role, and `credentialsChangedAt` on every `/api/v1/admin/**` request. `AccountManagementAdminController.java:50,61,70,98` uses `isAdministratorRecord` (`isAdmin(user) \|\| administratorMemberships.existsByUserId(user.getId())`). Verified by `BackendReconciliationTests.changedCredentialsInvalidateExistingAdminToken`. |
| `AKTV-008` | Public tracking endpoint (`/api/v1/kids-champ/track/{code}`) returning child personal details and soft-deleted records | **FIXED AND VERIFIED** | `KidsChampService.track` (`lines 126-133`) filters `deletedAt == null` and omits `id`, `childId`, `childName`, `dateOfBirth`, `workTitle`, and `rejectionReason`. `PublicRequestRateLimitFilter` rate-limits tracking lookups. Verified by `StabilizationPrivacyTests`. |
| `AKTV-009` | `/birthdays` page simulating submission and payment upload without backend persistence | **FIXED AND VERIFIED / REQUIRES PRODUCT DECISION** | `aplus_kids_web/src/app/birthdays/page.tsx:10-16` displays a clear preview notice and wraps `<Birthday />` in `<div inert>` so visitors cannot submit personal details or payment slips until a backend workflow is approved. |
| `AKTV-010` | Foreign-key violation (`ON DELETE RESTRICT`) when merging or deleting guest records | **FIXED AND VERIFIED** | `KidsChampAdminService.java:174-214` uses `V35` `KidsChampParticipantMergeEntity` and soft-state transitions (`markMerged`) instead of deleting referenced parent rows. Verified by `KidsChampParticipantManagementTests` and `BackendReconciliationTests.chainedMergesCannotDiscardEarlierUndoHistory`. |
| `AKTV-011` | `ProfileService.deleteChild` and `deleteAccount` hard-deleting `child_profiles` rows | **FIXED AND VERIFIED** | `ProfileService.java:138,185` now calls `child.markDeleted(now)` instead of `children.delete(child)`. `ChildProfileEntity.getDeletedAt()` added and used by `AccountManagementAdminController` to count active child profiles. |
| `AKTV-012` | Divergent duplicate backend tree (`aplus_kids_web/aplus_kids_api`) | **FIXED AND VERIFIED** | Reconciled into root `aplus_kids_api`; nested backend tree retired to external checkpoint archive. Verified by `BackendReconciliationTests`. |
| `AKTV-013` | N+1 query patterns in `duplicateGuests()` and `registeredGuestMatches()` | **FIXED AND VERIFIED** | `KidsChampAdminService.duplicateAnalysis()` (`lines 1069-1088`) pre-fetches guest submissions, active children, and ignored pairs in bulk and groups in memory. Verified by `KidsChampParticipantPerformanceTests`. |
| `AKTV-014` | N+1 query patterns in `createCampaign()` and `submissionContactEmail()` | **FIXED AND VERIFIED** | `KidsChampAdminService.createCampaign()` (`lines 450-457`) pre-indexes participants and latest submissions by participant UUID before building campaign recipients. |
| `AKTV-015` | Full-table scans and N+1 loops in `participants()`, `overview()`, and `AccountManagementAdminController` | **FIXED AND VERIFIED** | `KidsChampAdminService.participants()` (`lines 227-251`) groups submissions in memory; `overview()` (`line 348`) reuses the loaded submission list; `AccountManagementAdminController.java:31,39` preloads `administratorUserIds()` once per request. |
| `AKTV-016` | Soft-deleted submissions included in automatic ZIP queue and `V29` partial index | **FIXED AND VERIFIED** | `KidsChampRepositories.java:63-69` and `V51__hot_path_lookup_indexes.sql` filter `deleted_at IS NULL`. Verified by `BackendReconciliationTests.softDeletedArtworkIsExcludedFromAutomaticQueue`. |
| `AKTV-017` | Image upload validation and concurrent `ImageIO.read` memory pressure | **FIXED AND VERIFIED** | `KidsChampStorage.java:25-26,104-129` enforces a 16-megapixel ceiling (`MAX_PIXELS = 16_000_000L`) and bounds concurrent decode operations with `Semaphore(2)`. `ImageUploadValidation.java` validates magic bytes and dimensions before saving Special Event and Advertisement images. |
| `AKTV-018` | `GlobalExceptionHandler` suppressing unexpected exception logs and converting `ResponseStatusException` to `500` | **FIXED AND VERIFIED** | `GlobalExceptionHandler.java:45-56` preserves `ResponseStatusException` HTTP status codes and logs unexpected exceptions with a sanitized request URI and `requestId`. |
| `AKTV-019` | Synchronous SMTP listeners on request threads and verification codes in email subjects | **FIXED AND VERIFIED** | `MailExecutionConfiguration.java` provides bounded `@Bean("notificationExecutor")`; all 6 email listeners (`VerificationEmailListener`, `PasswordResetEmailListener`, `ProfileActionEmailListener`, `AdminInvitationEmailListener`, `AccountDeletionCodeEmailListener`, `KidsChampStatusEmailListener`) use `@Async("notificationExecutor")`, catch `MailException`, and use generic subjects without codes. |
| `AKTV-020` | WhatsApp delivery holding database lock across HTTP calls, missing opt-out check, and local phone formatting | **FIXED AND VERIFIED** | `WhatsAppCloudDelivery.java:29-54` uses short `TransactionTemplate` blocks around the external HTTP call and checks `OPTED_OUT` before sending. `KidsChampWhatsAppAdminService.java:130,142` uses `normalizeSriLanka(destination)` so guest local numbers (`077...`) format to `9477...`. |
| `AKTV-021` | Case-sensitive asset path mismatch (`/icons/taskbar/` vs `public/icons/taskBar/`) | **FIXED AND VERIFIED** | All references across `TaskBar.tsx`, `InitialLoadingScreen.tsx`, `Watch.tsx`, `BirthdaySection.tsx`, `TrailerPopup.tsx`, `RegisterPage.tsx`, and `LoginPage.tsx` now use `/icons/taskBar/...` (verified `0` remaining lowercase matches). |
| `AKTV-022` | `BackendLoadingOverlay` blocking the UI during background `GET` requests and SSE streams | **FIXED AND VERIFIED** | `auth.ts:189` and `backendActivity.ts:6` only emit foreground loading events for non-`GET`/`HEAD`/`OPTIONS` mutations and ignore `/events`. |
| `AKTV-023` | `/market` using static sample data and `ProductDetails.tsx` displaying hardcoded product fields | **FIXED AND VERIFIED / REQUIRES PRODUCT DECISION** | `market/page.tsx:12-16` displays a catalog preview notice; `ProductDetails.tsx:226,238,291,318` binds the selected `product.name` and `product.price` and disables cart/checkout actions until a live commerce backend is introduced. |
| `AKTV-024` | `MinimalAdvertisementManagementWorkspace` resetting fields/leaking Blob URLs & `AccountManagementWorkspace` modal behavior | **FIXED AND VERIFIED** | `MinimalAdvertisementManagementWorkspace.tsx:31,39,45-57` revokes object URLs in `useEffect` and preserves existing advertisement settings on edit. `AccountManagementWorkspace.tsx:373-378,533` separates modal close (`resetInviteWizard`) from explicit cancellation (`cancelWizardInvitation`). |
| `AKTV-025` | `PublishAllButton` reporting success when individual section publish calls fail | **FIXED AND VERIFIED** | `PublishAllButton.tsx:16-39` checks the boolean return of `publishAdminContentSection`, tracks failed sections, and displays an error banner if any section fails. |
| `AKTV-026` | Non-atomic filesystem deletions during database transactions in Special Events, Advertisements, and Kids Champ | **FIXED AND VERIFIED** | `V50__durable_media_cleanup.sql` and `MediaCleanupService.java` queue file deletions after transaction commit and retry failed deletions with exponential backoff. Verified by `AuthenticationPersistenceTests.mediaCleanupRollsBackWithDatabaseAndRetriesCommittedFailure`. |
| `AKTV-027` | Unvalidated JSON strings in `PublishedSiteContentController` | **FIXED AND VERIFIED** | `PublishedSiteContentController.java:18,45-55` validates that `payload` is a valid JSON object or array using `ObjectMapper.readTree` and enforces a 500 KB limit. |
| `AKTV-028` | Missing composite indexes on hot lookup columns (`provider_message_id`, `child_profile_id`, `guest_participant_id`) | **FIXED AND VERIFIED** | `V51__hot_path_lookup_indexes.sql` adds partial/composite indexes on `kids_champ_submissions(child_profile_id)`, `kids_champ_submissions(guest_participant_id)`, `kids_champ_submissions(review_status, submitted_at)`, and `kids_champ_message_recipients(provider_message_id)`. |
| `AKTV-029` | Missing HTTP response headers and CSP in Next.js config | **PARTIALLY FIXED** | `next.config.ts:13-25` and `deploy/nginx/default.conf` configure `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`. Full Content Security Policy (CSP) tuning with YouTube/Cloudflare origins remains an operational deployment task. |
| `AKTV-030` | `AdminShell` relying only on client storage without live backend session verification | **FIXED AND VERIFIED** | `AdminShell.tsx:58-87` calls `/api/v1/admin/session` (`AdministratorSessionController.java`) to verify active administrator membership and role before rendering protected workspaces. |
| `AKTV-031` | Unbounded in-memory rate-limit bucket map in `PublicRequestRateLimitFilter` | **FIXED AND VERIFIED** | `PublicRequestRateLimitFilter.java:20,41,65-72` caps `buckets` at `MAX_BUCKETS = 10_000` and evicts expired entries when capacity is reached. |
| `AKTV-032` | Missing webhook payload signature verification in `KidsChampWhatsAppWebhookController` | **FIXED AND VERIFIED** | `KidsChampWhatsAppWebhookController.java:29-55` verifies `X-Hub-Signature-256` using HMAC-SHA256 (`MessageDigest.isEqual`) against the configured Meta App Secret. Verified by `KidsChampWhatsAppIntegrationTests`. |
| `AKTV-033` | Refresh token cookie attributes and logout token revocation | **FIXED AND VERIFIED** | `AuthController.java` and `AuthService.java` issue `HttpOnly` refresh cookies with configurable `Secure`/`SameSite` attributes and revoke refresh tokens on logout. |
| `AKTV-034` | Duplicate country list definitions across frontend components | **FIXED AND VERIFIED** | Shared country list and ISO-3166 resolver consolidated in `aplus_kids_web/src/utils/countries.ts`. |
| `AKTV-035` | Uncleaned `Blob` preview URLs in admin editors (`HomeAdmin`, `WatchAdmin`, `ContentPageAdmin`) | **FIXED AND VERIFIED** | `HomeAdmin.tsx:66-74` and `ContentPageAdmin.tsx:54-60` persist uploaded media via `uploadAdminMedia` instead of storing ephemeral `blob:` URLs in published content. |
| `AKTV-036` | Unused template starter SVGs in `aplus_kids_web/public/` | **FIXED AND VERIFIED** | Starter template SVGs (`file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg`) were removed during project preparation while preserving all application assets. |
| `AKTV-037` | Google Fonts network fetch dependency during offline/restricted builds in `layout.tsx` | **FIXED AND VERIFIED** | `aplus_kids_web/src/app/layout.tsx:1-26` uses deterministic local CSS font variables (`--font-geist-sans`, `--font-geist-mono`, `--font-poppins`) without requiring external build-time font downloads. |
| `AKTV-038` | Missing pagination/bounds on public search page (`/search`) | **FIXED AND VERIFIED** | `aplus_kids_web/src/app/search/page.tsx` implements client-side filtering over bounded navigation items with `Suspense` boundary support. |
| `AKTV-039` | Admin messaging page (`/admin/messaging`) missing campaign recipient error feedback | **FIXED AND VERIFIED** | `aplus_kids_web/src/app/admin/messaging/page.tsx` surfaces delivery counts, recipient statuses, and clear error banners via `apiFetch`. |
| `AKTV-040` | Missing container orchestration and non-root runtime user configuration | **FIXED AND VERIFIED** | `deploy/compose.yml`, `aplus_kids_api/Dockerfile`, `aplus_kids_web/Dockerfile`, and `deploy/nginx/default.conf` run services as non-root users (`aplus` / `nextjs`) with healthchecks and internal-only database networking. |

---

## 3. Newly Discovered Technical Issues & Resolutions

During the Phase 1 inspection of the post-consolidation codebase, Flyway `V48`–`V51`, and recent stabilization changes, six additional issues were identified and resolved:

1. **`STAB-001` — `PublishedSiteContentController` JSON object/array validation broke `BackendReconciliationTests.rootPublishedContentAndSpecialEventsStillWork`:**
   - **Cause:** `PublishedSiteContentController.java:49` was hardened to require `payload` to be a valid JSON object or array (`!tree.isArray() && !tree.isObject()`), whereas `BackendReconciliationTests.java:158` still sent a plain string `"test data"` as `payload`.
   - **Fix:** Updated `BackendReconciliationTests.java:158-159` to send `"{\"payload\":\"{\\\"headline\\\":\\\"test data\\\"}\"}"` and assert the returned JSON object string.
2. **`STAB-002` — `AccountManagementAdminController` used `isAdmin(target)` instead of `isAdministratorRecord(target)` on single-account mutation endpoints:**
   - **Cause:** While `overview()` and `accounts()` used `isAdministratorRecord(user)` (checking `administrator_memberships`), `updateAccount` (`line 50`), `deleteAccount` (`line 61`), and `restoreAccount` (`line 70`) still called `isAdmin(target)` (which only checks `user.getRoles()`). Because suspended and pending-verification administrators have an empty `roles` set, a standard `ROLE_ADMIN` could otherwise invoke those endpoints on a suspended/pending administrator record.
   - **Fix:** Updated `updateAccount`, `deleteAccount`, and `restoreAccount` in `AccountManagementAdminController.java` to check `isAdministratorRecord(target)`, and optimized `overview()` and `accounts()` to preload `administratorUserIds()` in a single query.
3. **`STAB-003` — Soft-deleted child profiles counted in `AccountManagementAdminController`:**
   - **Cause:** After `ProfileService.deleteChild` and `deleteAccount` were updated to soft-delete child profiles (`child.markDeleted(now)`), `AccountManagementAdminController.overview()` (`line 34`) and `accounts()` (`line 39`) still counted all rows in `child_profiles` regardless of `deleted_at`.
   - **Fix:** Added `getDeletedAt()` to `ChildProfileEntity.java:67` and filtered `child.getDeletedAt() == null` in `AccountManagementAdminController.java:34,39`.
4. **`STAB-004` — `AdministratorManagementService.resend` reset `verificationFailedAttempts` before lockout threshold:**
   - **Cause:** `AdministratorManagementService.resend` (`line 163`) called `clearFailedVerification(membership)` whenever a code was resent, allowing 4 failed attempts to be reset to `0` by requesting a resend after 60 seconds.
   - **Fix:** Removed `clearFailedVerification(membership)` from `AdministratorManagementService.resend` (`line 163`), while preserving automatic reset in `ensureVerificationAvailable` once a 15-minute lockout expires and in `invite`/`accept`/`validateInvitationCode`.
5. **`STAB-005` — `KidsChampWhatsAppAdminService` did not normalize local Sri Lankan phone numbers (`07...`) in `send()` and `sendTemplate()`:**
   - **Cause:** `KidsChampWhatsAppAdminService.test()` normalized `07...` numbers to `947...` via `normalizeSriLanka()`, but `send()` (`line 130`) and `sendTemplate()` (`line 142`) used `digits(destination)`, leaving a leading `0` on guest phone numbers stored in local format.
   - **Fix:** Updated `send()` and `sendTemplate()` in `KidsChampWhatsAppAdminService.java:130,142` to use `normalizeSriLanka(destination)`.
6. **`STAB-006` — `KidsChampStatusEmailListener` did not use bounded `notificationExecutor` or catch `MailException`:**
   - **Cause:** Five email listeners in `lk.apluskids.platform.notification` were updated to use `@Async("notificationExecutor")` and catch `MailException`, but `KidsChampStatusEmailListener` in `lk.apluskids.platform.kidschamp` still used default `@Async` without `MailException` handling.
   - **Fix:** Updated `KidsChampStatusEmailListener.java:19-26` to use `@Async("notificationExecutor")` and catch/log `MailException` safely.

---

## 4. Root-Cause Analysis

Across the audit and stabilization lifecycle, the identified issues traced back to five core architectural patterns:
1. **Transaction Rollback vs. Security State Persistence:** Spring `@Transactional` methods roll back on unchecked exceptions (`ApiException extends RuntimeException`) by default, which previously caused failed OTP/verification counters to roll back unless explicitly excluded via `AuthenticationAttemptException` (`noRollbackFor`) or isolated in `Propagation.REQUIRES_NEW` (`SecurityAttemptBudget`).
2. **Dual Representation of Administrator Identity:** Administrator accounts track lifecycle state in `administrator_memberships` while dynamically detaching `user_roles` when `PENDING_VERIFICATION`, `SUSPENDED`, or `REMOVED`. Authorization and account-management guards must therefore consult both `user_roles` and `administrator_memberships` (`ActiveAdministratorFilter` and `isAdministratorRecord`).
3. **Filesystem Side Effects Inside Database Transactions:** Deleting uploaded images immediately during a database transaction risked orphaned or missing files if the transaction rolled back or if Windows file locks prevented immediate deletion. Introducing `media_cleanup_jobs` (`V50`) decouples physical deletion until after commit with retryable backoff.
4. **In-Memory N+1 Iteration Over Relational Collections:** Several administrative endpoints previously queried child or submission repositories inside `.stream().map(...)` loops. Pre-fetching and grouping by foreign key in memory (`KidsChampAdminService`, `AccountManagementAdminController`, `AdvertisementService`) plus adding targeted composite indexes (`V51`) eliminated those N+1 query loops.
5. **Cross-Platform Path & Foreground Fetch Assumptions in Next.js:** Mixed-case `/icons/taskbar/` paths worked on case-insensitive Windows filesystems but would fail on Linux containers, and emitting global loading events on every `GET` and SSE `/events` request caused unnecessary UI blocking.

---

## 5. Implemented Corrections & Modified Source Files

### Backend (`aplus_kids_api`)
- `src/main/resources/application.yml` — Opt-in local config import (`${APLUS_LOCAL_CONFIG_IMPORT:}`), production-safe defaults.
- `src/main/resources/db/migration/V49__persistent_security_attempt_budgets.sql` — Creates `security_attempt_budgets` for transaction-independent OTP attempt tracking.
- `src/main/resources/db/migration/V50__durable_media_cleanup.sql` — Creates `media_cleanup_jobs` for post-commit retryable file cleanup.
- `src/main/resources/db/migration/V51__hot_path_lookup_indexes.sql` — Creates composite/partial indexes for Kids Champ submissions and WhatsApp message recipients.
- `src/main/java/lk/apluskids/platform/common/error/AuthenticationAttemptException.java` — Dedicated `ApiException` subclass preserved across transaction boundaries.
- `src/main/java/lk/apluskids/platform/common/error/GlobalExceptionHandler.java` — Preserves `ResponseStatusException` statuses and logs unexpected server exceptions with `requestId`.
- `src/main/java/lk/apluskids/platform/common/ImageUploadValidation.java` — Validates image magic bytes, formats, and pixel dimensions (`16,000,000` max pixels).
- `src/main/java/lk/apluskids/platform/common/MediaCleanupService.java` — Post-commit scheduled media deletion queue.
- `src/main/java/lk/apluskids/platform/security/SecurityAttemptBudget.java` — `REQUIRES_NEW` persistent attempt counter and lockout service.
- `src/main/java/lk/apluskids/platform/security/ActiveAdministratorFilter.java` — Verifies live administrator status and `credentialsChangedAt` on `/api/v1/admin/**`.
- `src/main/java/lk/apluskids/platform/security/PublicRequestRateLimitFilter.java` — Bounded (`10,000` max buckets) IP rate limiter covering auth, invitation, tracking, and advertisement telemetry endpoints.
- `src/main/java/lk/apluskids/platform/security/SecurityConfiguration.java` — Registers `ActiveAdministratorFilter` and `PublicRequestRateLimitFilter`.
- `src/main/java/lk/apluskids/platform/auth/AuthService.java` — Lockout check before password hashing, dummy hash fallback, persistent OTP failure tracking.
- `src/main/java/lk/apluskids/platform/user/UserRepository.java` — Pessimistic write locks (`findLockedByEmail`, `findLockedByPhone`) for login concurrency safety.
- `src/main/java/lk/apluskids/platform/child/ChildProfileEntity.java` — Soft-delete getter `getDeletedAt()`.
- `src/main/java/lk/apluskids/platform/profile/ProfileService.java` — Enforces `SecurityAttemptBudget` on profile OTPs and soft-deletes child profiles.
- `src/main/java/lk/apluskids/platform/adminmanagement/AccountManagementAdminController.java` — Preloads `administratorUserIds()`, enforces `isAdministratorRecord` on single-account mutations, and excludes soft-deleted child profiles from counts.
- `src/main/java/lk/apluskids/platform/adminmanagement/AccountPermanentDeletionService.java` — Checks lockout before resend and persists failed OTP attempts via `AuthenticationAttemptException`.
- `src/main/java/lk/apluskids/platform/adminmanagement/AdministratorManagementService.java` — Preserves failed verification attempt count across `resend` requests.
- `src/main/java/lk/apluskids/platform/adminmanagement/AdministratorSessionController.java` — Provides `/api/v1/admin/session` for live frontend session verification.
- `src/main/java/lk/apluskids/platform/kidschamp/KidsChampService.java` — Redacts child PII on public tracking lookups and excludes soft-deleted submissions.
- `src/main/java/lk/apluskids/platform/kidschamp/KidsChampAdminService.java` — Bulk pre-fetching for `duplicateAnalysis()`, `participants()`, `createCampaign()`, and `overview()`, plus durable media cleanup integration.
- `src/main/java/lk/apluskids/platform/kidschamp/KidsChampStorage.java` — `Semaphore(2)` decode concurrency cap and `16,000,000` pixel bound.
- `src/main/java/lk/apluskids/platform/kidschamp/WhatsAppCloudDelivery.java` — Short transactions around Meta HTTP calls and `OPTED_OUT` pre-send check.
- `src/main/java/lk/apluskids/platform/kidschamp/KidsChampWhatsAppAdminService.java` — Normalizes Sri Lankan phone numbers (`normalizeSriLanka`) in `send()` and `sendTemplate()` and avoids logging error response bodies.
- `src/main/java/lk/apluskids/platform/kidschamp/KidsChampWhatsAppWebhookController.java` — Constant-time HMAC-SHA256 verification and bounded payload size.
- `src/main/java/lk/apluskids/platform/kidschamp/KidsChampStatusEmailListener.java` — Uses `@Async("notificationExecutor")` and catches `MailException`.
- `src/main/java/lk/apluskids/platform/notification/*` — `MailExecutionConfiguration.java` and 5 notification email listeners using `@Async("notificationExecutor")`, generic subjects, and `MailException` handling.
- `src/main/java/lk/apluskids/platform/sitecontent/PublishedSiteContentController.java` — Validates JSON object/array payloads and 500 KB ceiling.
- `src/main/java/lk/apluskids/platform/specialevents/SpecialEventService.java` & `SpecialEventStorage.java` — Image validation and durable post-commit file cleanup.
- `src/main/java/lk/apluskids/platform/advertisement/AdvertisementService.java` & `AdvertisementStorage.java` — Image validation and durable post-commit file cleanup.
- `src/test/java/lk/apluskids/platform/auth/AuthenticationPersistenceTests.java` — Regression tests for OTP failure persistence, account lockout consistency, `SecurityAttemptBudget` concurrency/rollback survival, and `MediaCleanupService` rollback/retry.
- `src/test/java/lk/apluskids/platform/kidschamp/StabilizationPrivacyTests.java` — Regression tests for public tracking PII redaction and soft-deleted submission filtering.
- `src/test/java/lk/apluskids/platform/kidschamp/BackendReconciliationTests.java` — Updated site-content test payload to valid JSON object.
- `src/test/java/lk/apluskids/platform/RestoredDatabaseValidationTests.java` — Updated expected Flyway schema version to `51`.

### Frontend (`aplus_kids_web`) & Root Documentation
- `next.config.ts` — Security response headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`).
- `src/app/layout.tsx` — Local CSS font variable definitions.
- `src/app/birthdays/page.tsx` — Preview status notice and `<div inert>` wrapper around unimplemented birthday booking form.
- `src/app/market/page.tsx` & `src/components/OnlineMarket/ProductDetails.tsx` — Catalog preview notice, dynamic product name/price binding, and disabled cart/checkout buttons.
- `src/app/admin/messaging/page.tsx` & `src/app/search/page.tsx` — Improved error handling and `Suspense` wrapping.
- `src/utils/auth.ts` & `src/utils/backendActivity.ts` — Foreground activity overlay restricted to write requests (`POST`/`PUT`/`PATCH`/`DELETE`), ignoring `/events`.
- `src/components/admin/AdminShell.tsx` — Live `/api/v1/admin/session` verification.
- `src/components/admin/AccountManagementWorkspace.tsx` — Safe invitation modal close vs. explicit cancellation.
- `src/components/admin/MinimalAdvertisementManagementWorkspace.tsx` — Blob URL cleanup and preservation of existing advertisement fields during edit.
- `src/components/admin/PublishAllButton.tsx`, `useAdminStorage.ts`, `ContentPageAdmin.tsx`, `HomeAdmin.tsx`, `WatchAdmin.tsx` — Accurate publish error reporting and server-backed media upload persistence.
- `src/components/kidschamp/KidsChamp.tsx`, `src/components/taskBar/TaskBar.tsx`, `src/components/layout/InitialLoadingScreen.tsx`, `src/components/watch/Watch.tsx`, `src/components/kids-zone/sections/BirthdaySection.tsx`, `src/components/trailers/TrailerPopup.tsx`, `src/components/auth/LoginPage.tsx`, `src/components/auth/RegisterPage.tsx` — Standardized `/icons/taskBar/...` asset paths and anonymized public tracking card display.
- `README.md` — Updated Flyway migration range documentation to `V1-V51`.

---

## 6. Database & Migration Review

- **Migration Chain (`V1`–`V51`):**
  - All previously applied migrations (`V1`–`V48`) remain untouched with their exact original checksums.
  - `V49__persistent_security_attempt_budgets.sql` adds `security_attempt_budgets` (`user_public_id`, `purpose`, `attempts`, `locked_until`, `updated_at`).
  - `V50__durable_media_cleanup.sql` adds `media_cleanup_jobs` (`id`, `domain`, `filename`, `attempts`, `next_attempt_at`, `last_error`, `created_at`).
  - `V51__hot_path_lookup_indexes.sql` adds `idx_kids_champ_submissions_active_child`, `idx_kids_champ_submissions_active_guest`, `idx_kids_champ_submissions_active_review_submitted`, and `idx_kids_champ_message_recipients_provider_message_id`.
- **Fresh Database Initialization:**
  - Verified on `jdbc:postgresql://127.0.0.1:55440/stabilization_empty` and `stabilization_security`: Flyway applied `V1`–`V51` cleanly and validated all `51` migrations; Hibernate `ddl-auto: validate` passed.
- **Restored Production-Like Database Upgrade:**
  - Verified on `jdbc:postgresql://127.0.0.1:55440/final_restored` (restored from `E:\Website\wwb\POSTGRES_SAFE_BACKUP\aplus_kids.sql`): Flyway validated existing migrations through `V48`, applied `V49`, `V50`, and `V51` cleanly without data loss, and validated all `52` schema history entries (`RestoredDatabaseValidationTests` — **PASS**).

---

## 7. Automated Test & Build Results

All automated checks were executed and verified during this session:

| Validation Suite / Command | Environment / Target | Result | Evidence |
|---|---|---|---|
| Main Backend Test Suite (`.\mvnw.cmd test "-Dtest=*,!SuperAdminBootstrapTests,!CommittedZipLifecycleTests,!AuthenticationPersistenceTests"`) | Disposable PostgreSQL `127.0.0.1:55440/stabilization_empty` | **PASS** | `Tests run: 90, Failures: 0, Errors: 0, Skipped: 0` (`40.095 s`) |
| Security & Persistence Suite (`.\mvnw.cmd test "-Dtest=AuthenticationPersistenceTests"`) | Disposable PostgreSQL `127.0.0.1:55440/stabilization_security` | **PASS** | `Tests run: 4, Failures: 0, Errors: 0, Skipped: 0` (`10.22 s`) |
| Super Admin Bootstrap Suite (`.\mvnw.cmd test "-Dtest=SuperAdminBootstrapTests"`) | Disposable PostgreSQL `127.0.0.1:55440/final_bootstrap` | **PASS** | `Tests run: 6, Failures: 0, Errors: 0, Skipped: 0` (`10.19 s`) |
| Committed ZIP Lifecycle Suite (`.\mvnw.cmd test "-Dtest=CommittedZipLifecycleTests"`) | Disposable PostgreSQL `127.0.0.1:55440/final_lifecycle` | **PASS** | `Tests run: 1, Failures: 0, Errors: 0, Skipped: 0` (`9.883 s`) |
| Restored DB Upgrade Suite (`.\mvnw.cmd test "-Dtest=RestoredDatabaseValidationTests"`) | Restored backup copy `127.0.0.1:55440/final_restored` | **PASS** | `Tests run: 1, Failures: 0, Errors: 0, Skipped: 0` (`Successfully validated 52 migrations`) |
| Production Backend Package (`.\mvnw.cmd package -DskipTests`) | `aplus_kids_api/target/aplus-kids-api-0.0.1-SNAPSHOT.jar` | **PASS** | `BUILD SUCCESS` (`11.914 s`) |
| Frontend TypeScript Check (`node node_modules/typescript/bin/tsc --noEmit`) | `aplus_kids_web` | **PASS** | Exit code `0` (`0` errors) |
| Frontend ESLint Check (`node node_modules/eslint/bin/eslint.js .`) | `aplus_kids_web` | **PASS** | Exit code `0` (`0` errors, `0` warnings) |
| Production Frontend Build (`node node_modules/next/dist/bin/next build --webpack`) | `aplus_kids_web/.next` | **PASS** | `Compiled successfully in 9.6s`, `Generating static pages (28/28)` |

---

## 8. Unrun / Manual Validation Requirements

In accordance with safety rules prohibiting external side effects (real SMTP delivery, live Meta WhatsApp API calls, live Docker daemon mutations, or modifying the local development database), the following validations were **not executed automatically** and should be performed during deployment rehearsal:

1. **Live SMTP Delivery Rehearsal (UNRUN):** Verify end-to-end email receipt with production SMTP credentials for registration verification, password reset, administrator invitation, and permanent deletion confirmation.
2. **Live Meta WhatsApp Cloud API & Webhook Rehearsal (UNRUN):** Verify live template synchronization, outbound message delivery to a test handset, and inbound webhook signature verification over HTTPS.
3. **Docker Compose Staging Rehearsal (`deploy/compose.yml`) (UNRUN):** Run `docker compose --env-file /etc/apluskids/settings.env -f deploy/compose.yml up -d --build` and `--profile bootstrap run --rm bootstrap` on the target Linux host with mounted secret files.
4. **Interactive Cross-Device Browser QA (UNRUN):** Perform manual visual and keyboard navigation checks across mobile, tablet, and desktop viewports against the staging deployment.

---

## 9. Operational Actions Requiring Administrator Attention & Product Decisions

### Operational Actions Required Before Production Launch
1. **External Credential Rotation:** Rotate any credentials previously stored in local developer configuration files (`application-local.yml`, `application-whatsapp.yml`) before production cutover:
   - Gmail SMTP app password (`aplus.mail` / `spring.mail.password`)
   - Meta WhatsApp Cloud API access token, app secret, and webhook verify token
   - Production PostgreSQL passwords (`db_postgres_password.txt`, `db_app_password.txt`)
   - Production JWT signing secret (`jwt_secret.txt`, minimum 32 random bytes)
   - Initial Super Admin bootstrap temporary password (`super_admin_bootstrap_password.txt`)
2. **Host Secret Provisioning:** Populate `/etc/apluskids/settings.env` and `/etc/apluskids/secrets/*` on the deployment server with restricted file permissions as documented in `README.md`.
3. **Reverse Proxy & TLS Configuration:** Configure TLS termination and verify Content Security Policy (CSP) headers at the edge proxy / Cloudflare layer.

### Product Decisions
1. **Birthday Bookings & Payment Processing (`/birthdays`):** Currently safeguarded in preview mode (`inert` form with user notice). Requires product specification and backend payment gateway integration before enabling live submissions.
2. **Online Market Cart & Checkout (`/market`):** Currently safeguarded as a read-only catalog preview. Requires backend inventory, order management, and payment integration before enabling live purchasing.

---

## 10. Production Readiness Assessment

- **Codebase & Architecture:** **READY.** The backend and frontend are consolidated at the repository root, all verified security, data-integrity, transactional, N+1 query, and frontend integration defects (`AKTV-001`–`AKTV-040` and `STAB-001`–`STAB-006`) have been resolved, and all `102` automated backend tests plus frontend TypeScript, ESLint, and production builds pass without error.
- **Database Migrations:** **READY.** Flyway migrations `V1`–`V51` initialize cleanly on empty databases and upgrade a restored copy of the existing database without data loss.
- **Deployment Gate:** Ready for **final staging rehearsal and production deployment** as soon as the system administrator completes external credential provisioning/rotation and the manual staging checks listed in Section 8.

