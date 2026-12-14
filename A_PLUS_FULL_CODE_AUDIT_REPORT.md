# A+ Kids TV — Full Code Audit Report

**Audit date:** 2026-10-23  
**Scope:** Limited static audit of the current checkout; not an exhaustive proof of the full repository.

## A. Executive Summary

The repository contains a Next.js frontend and Spring Boot/PostgreSQL API. Authentication, administrator, Kids Champ, advertisements, special events, published content, and WhatsApp workflows are implemented with several sound controls. It is **not production-ready without remediation**: the highest verified risks are non-atomic refresh-token rotation and unlimited anonymous SSE connections.

No source/configuration was intentionally edited. However, an audit agent ran `npm run build`; it passed but wrote `.next` generated artifacts, contrary to the requested no-write constraint. Those artifacts were not restored or deleted. The only intentional file edit is this report.

## B. Repository & Architecture Overview

- Frontend: Next.js 16.2.6 App Router, React 19.2.4, TypeScript 5, Tailwind 4; root server layout plus client providers/components; static media under `public/`.
- Backend: Java 21, Spring Boot 4.1.0, MVC, Security JWT resource server, Validation, JPA/Hibernate, Flyway, PostgreSQL, Mail, BouncyCastle.
- Database: Flyway V1–V51; `ddl-auto: validate`; Open Session in View disabled.
- Deployment: Compose services for PostgreSQL/API/web/Nginx. API/web are non-root; health checks, resource limits, external secrets, persistent volumes, restart policies, private ingress, TLS and headers are present.
- Implemented: auth/email/password reset; profiles/children/notifications; administrator and account management; Kids Champ submission/tracking/history claim/review/ZIP/telecast/campaigns; WhatsApp config/templates/signed webhook; ads/assets/analytics; special events; published content; health.
- **NOT IMPLEMENTED:** PayHere/payments, orders/checkout, backend products/cart, Birthday submission backend, Cloudflare R2, and general program/schedule/search APIs. Market and several content features are static/frontend-only.

## C. Audit Coverage

Inspected repository structure, manifests, routes/metadata, representative React UI and media, Spring security/session/rate limits, Kids Champ public/service/storage/data paths, upload validation, SSE, deploy configuration, migration inventory, test configuration, Git tracking and ignore rules.

| Check | Result | Evidence/limitation |
|---|---|---|
| Scoped `rg` inventory | PASS | 326 files in web/src, api/src, deploy |
| Exact-byte duplicate scan | PASS | Zero exact duplicate groups |
| `tsc --noEmit --incremental false` | PASS | Completed successfully |
| ESLint `src` | PASS | Exit 0, no findings |
| `npm run build` | PASS | Next 16.2.6; compiled in 10.9s; 28/28 static pages generated; wrote `.next` artifacts |
| Backend build/tests | NOT RUN | Config can target caller-supplied PostgreSQL and runs Flyway; disposable DB/storage not proven |
| Browser/Lighthouse/axe/E2E/load/penetration | NOT RUN | No runtime scores or timings claimed |
| DB `EXPLAIN ANALYZE` / restore test | NOT RUN | No database queried; README backup instructions only |

Not deeply inspected: every large admin-service branch, every migration/index, all mail failures, all WhatsApp client behavior, complete reachability, bundle composition, or live Cloudflare/OVH state. Historical repository reports were not accepted as current evidence.

## D. Findings Summary

| ID | Severity | Issue | Location | Confidence | Status |
|---|---|---|---|---|---|
| AKTV-001 | P1 | Refresh rotation is non-atomic | `AuthService.java:147-183` | CONFIRMED | Open |
| AKTV-002 | P1 | Unlimited anonymous SSE clients | `KidsChampLiveUpdates.java:12-25` | CONFIRMED | Open |
| AKTV-003 | P2 | History N+1 and no pagination | `KidsChampService.java:138-140` | CONFIRMED | Open |
| AKTV-004 | P2 | Anonymous upload resource amplification | `KidsChampStorage.java:24-64` | CONFIRMED | Open |
| AKTV-005 | P2 | Duplicate indexable About route | `web/src/app/info/page.tsx:1-4` | CONFIRMED | Open |
| AKTV-006 | P2 | Generic public metadata | `web/src/app/layout.tsx:33-36` | CONFIRMED | Open |
| AKTV-007 | P2 | Inaccessible modal overlays | popup components | CONFIRMED | Open |
| AKTV-008 | P2 | Oversized public media | public media/components | CONFIRMED | Open |
| AKTV-009 | P2 | Global CMS over-fetch/payload | `web/src/app/layout.tsx:43-68` | CONFIRMED | Open |
| AKTV-010 | P3 | Ad images bypass optimization | `AdvertisementBox.tsx:163-170` | CONFIRMED | Open |
| AKTV-011 | P2 | Generated/dependency outputs tracked | repository-wide | CONFIRMED | Open |
| AKTV-012 | P2 | CSP permits unsafe script modes | Nginx configs | CONFIRMED | Open |

## E. Critical Findings (P0)

None confirmed in inspected code. This does not establish absence in uninspected/runtime paths.

## F. High Priority Findings (P1)

### AKTV-001 — Refresh-token rotation is not atomic

1. **Severity/confidence/subsystem:** P1; CONFIRMED code flaw; authentication/session integrity.
2. **Locations:** `aplus_kids_api/src/main/java/lk/apluskids/platform/auth/AuthService.java:147-183`; `auth/refresh/RefreshTokenRepository.java:7-9`; `auth/refresh/RefreshTokenEntity.java:8-67`.
3. **Problem/evidence:** `refresh()` uses an unlocked lookup, tests `revokedAt`, mutates the token, then inserts a successor. The repository has no pessimistic lock and the entity no `@Version`. Concurrent transactions can both read the same unrevoked row before commit.
4. **Impact:** replay can create multiple valid session branches, defeating reliable single-use rotation.
5. **Verification:** barrier-based PostgreSQL integration test issuing two simultaneous refresh requests; exactly one must succeed. Exploitation was not runtime-reproduced.
6. **Recommendation:** row lock or atomic conditional revoke; persist replacement lineage, detect reuse, and revoke the token family.
7. **Fix risk/effort:** Medium / Medium; session semantics and migrations need tests.

### AKTV-002 — Unlimited unauthenticated SSE connections

1. **Severity/confidence/subsystem:** P1; CONFIRMED unbounded design; Kids Champ availability.
2. **Locations:** `security/SecurityConfiguration.java:165-166`; `security/PublicRequestRateLimitFilter.java:71-92`; `kidschamp/KidsChampLiveUpdates.java:12-25,34-41`; `deploy/nginx/default.conf:23-24`; `tls.conf:27-28`.
3. **Problem/evidence:** public `/events` is outside rate policies. Every request adds `SseEmitter(0L)` to an in-memory list with no timeout/cap. Nginx allows a 3600-second read timeout.
4. **Impact:** many clients consume sockets/heap and enlarge broadcasts. Exact saturation depends on container/host; one thread per connection is not claimed.
5. **Verification:** staged concurrent connections while measuring sockets, heap, emitter count, and availability; not load-tested here.
6. **Recommendation:** finite lifetime, heartbeat, per-IP/global caps, rate limit, bounded registry, aligned proxy timeouts.
7. **Fix risk/effort:** Small–Medium / Medium; verify reconnect behavior.

## G. Medium & Low Priority Findings (P2/P3)

### AKTV-003 — Kids Champ history N+1 and missing pagination

- **Severity/confidence/subsystem:** P2; CONFIRMED query path; `GET /api/v1/kids-champ/my-submissions`.
- **Locations:** `KidsChampController.java:51-54`; `KidsChampService.java:138-140`; `KidsChampRepositories.java:71-75`; `KidsChampResponse.java:22-31`; `KidsChampSubmissionEntity.java:15-16,35`.
- **Evidence/problem:** unbounded entities are mapped while dereferencing lazy `childProfile` and `batch`; repository has no projection/fetch graph.
- **Impact:** base query plus relationship queries and response growth with history size.
- **Verification:** Hibernate statistics with multiple children/batches; exact count not measured.
- **Recommendation:** pageable DTO projection or scoped fetch graph with stable ordering.
- **Risk/effort:** Small / Small–Medium.

### AKTV-004 — Anonymous upload resource amplification

- **Severity/confidence/subsystem:** P2; CONFIRMED design; public uploads.
- **Locations:** `SecurityConfiguration.java:156`; `PublicRequestRateLimitFilter.java:86-88`; `KidsChampStorage.java:24-27,44-64,104-140`; `application.yml:25-28`; Nginx `default.conf:5`, `tls.conf:8`.
- **Evidence/problem:** anonymous clients may submit 30/min/IP, each up to 50 MB; content is copied before full decode. Pixel cap and two-decoder semaphore do not tightly bound ingress/disk, and in-memory limiting multiplies across replicas.
- **Impact:** allowed application-level writes approach 1.5 GB/min/IP plus decode pressure.
- **Verification:** mocked storage and bounded staging load only; not production.
- **Recommendation:** lower/configurable limits, proxy quotas/concurrency, disk monitoring/reservation, earlier streaming checks.
- **Risk/effort:** Medium / Medium.

### AKTV-005 — Duplicate indexable About route

- **Severity/confidence:** P2 / CONFIRMED. **Feature:** routing/SEO.
- **Locations/evidence:** `src/app/info/page.tsx:1-4` and `src/app/about-us/page.tsx:1-5` render the same component without canonical/noindex; `about_us/page.tsx:1-4` correctly redirects.
- **Impact:** duplicate content and split ranking signals.
- **Verification:** compare both response bodies/heads; both routes exist in build output.
- **Recommendation:** redirect `/info` or set explicit canonical. **Risk/effort:** Low / Small.

### AKTV-006 — Generic/incomplete public metadata

- **Severity/confidence:** P2 / CONFIRMED. **Feature:** SEO.
- **Locations/evidence:** `src/app/layout.tsx:33-36` supplies the same technical title/description to `/watch`, `/market`, `/kids-zone`, `/kids-champ`, `/birthdays`, `/about-us`, `/search`; no `robots.ts`, `sitemap.ts`, or manifest found.
- **Impact:** weak/distinguishable search and social presentation.
- **Verification:** inspect generated heads.
- **Recommendation:** route metadata, title template, metadataBase/canonical/OpenGraph/Twitter, sitemap/robots/manifest. **Risk/effort:** Low / Medium.

### AKTV-007 — Trailer and schedule overlays lack dialog accessibility

- **Severity/confidence:** P2 / CONFIRMED. **Feature:** accessibility.
- **Locations/evidence:** `TrailerPopup.tsx:20-60` and `TVSchedulePopup.tsx:21-102` use ordinary divs without dialog semantics, labelling, Escape handling, focus trap/restore, or inert background.
- **Impact:** keyboard/screen-reader disorientation; WCAG 2.1.1/2.4.3/4.1.2 risk.
- **Verification:** keyboard + axe + assistive technology; not run.
- **Recommendation:** reusable accessible Dialog. **Risk/effort:** Medium / Medium.

### AKTV-008 — Oversized media on key pages

- **Severity/confidence:** P2 / CONFIRMED sizes/references; runtime timing unverified. **Feature:** media performance.
- **Locations/evidence:** `kidschamp/kcback.png` 11,330,124 bytes, repeated at `KidsChamp.tsx:171`; `watchhero.mp4` 10,845,074 bytes at `Watch.tsx:778`; `Product11.png` 8,992,119 bytes at `Products.tsx:66`; `cake.mp4` 5,813,412 bytes; `hero_video.mp4` 3,721,455 bytes and fallback at `Watch.tsx:800`.
- **Impact:** high mobile transfer and likely slower visual readiness; no LCP score claimed.
- **Verification:** Network/Lighthouse throttling.
- **Recommendation:** responsive AVIF/WebP, smaller texture, poster/preload strategy, lower-bitrate/segmented video. **Risk/effort:** Low–Medium / Medium.

### AKTV-009 — Root layout fetches all CMS data for every route

- **Severity/confidence:** P2 / CONFIRMED. **Feature:** Next data/RSC payload.
- **Locations/evidence:** `src/app/layout.tsx:43-50,58-68`; `PublishedContentProvider.tsx:1-12`. Every route starts nine requests and serializes results into a client provider, including auth/admin; failures silently become empty content.
- **Impact:** unnecessary backend coupling/work/payload.
- **Verification:** server trace, RSC payload, API logs.
- **Recommendation:** consuming route groups, required keys only, server-side data where possible. **Risk/effort:** Medium / Medium–Large.

### AKTV-010 — Ad images bypass responsive optimization

- **Severity/confidence:** P3 / CONFIRMED. **Feature:** ads/performance.
- **Location/evidence:** `AdvertisementBox.tsx:163-170` uses raw `<picture>/<img>` without intrinsic dimensions/Next optimization.
- **Impact:** missed derivatives and residual CLS risk.
- **Verification:** browser CLS/network.
- **Recommendation:** reserve dimensions and use approved `next/image` loader or generated derivatives. **Risk/effort:** Low / Small–Medium.

### AKTV-011 — Generated/dependency outputs tracked in Git

- **Severity/confidence:** P2 / CONFIRMED. **Feature:** repository hygiene.
- **Locations/evidence:** `git ls-files` found 59,124 tracked files under `.next`, `node_modules`, `target`; root `.gitignore:1-19` lacks those exclusions.
- **Impact:** bloat, noisy diffs, stale artifacts, slow clone/scan, review risk.
- **Verification:** repeat filtered `git ls-files`.
- **Recommendation:** add ignores, then separately approve index cleanup and clean rebuild. **Risk/effort:** Medium / Medium. No removal was performed.

### AKTV-012 — CSP permits unsafe script modes

- **Severity/confidence:** P2 / CONFIRMED policy weakness; exploit not shown. **Feature:** Nginx/browser security.
- **Locations/evidence:** `deploy/nginx/default.conf:7-11`; `tls.conf:10-15`; `script-src` allows both `'unsafe-inline'` and `'unsafe-eval'`.
- **Impact:** materially weaker XSS defense-in-depth.
- **Verification:** staging CSP reporting and nonce/hash trial.
- **Recommendation:** remove unsafe-eval, migrate inline script to nonces/hashes, narrow origins, deploy report-only first. **Risk/effort:** Medium–High / Medium.

## H. Duplicate & Unnecessary Code Inventory

- Exact duplicate groups: 0 in 326 scoped files.
- Semantic duplicate: `/info` versus `/about-us`; `/about_us` is an intentional redirect.
- Confirmed dead-code candidates: 0. No exhaustive reachability analysis.
- Confirmed unnecessary dependencies: 0. No dependency/bundle contribution scan.
- Generated/dependency candidates: 59,124 tracked files; do not remove without separate approval.

## I. N+1 & Database Performance Report

One confirmed code path: AKTV-003. Exact SQL counts require Hibernate statistics. Several admin repositories do use entity graphs, projections, pagination, locks, and `SKIP LOCKED`; other unbounded admin lists warrant profiling but are not claimed as confirmed defects. No production queries or `EXPLAIN ANALYZE` ran.

## J. Security & Privacy Report

Priority risks: AKTV-001/002/004/012. Verified positives: ownership-qualified child lookup; public tracking strips identity/free text; active account/credential/admin membership rechecked per authenticated API call; random normalized upload names and decoded 16MP images; signed WhatsApp webhook; Compose external secrets; secure-cookie production default. No public Kids Champ source-photo endpoint was found; admin photo access is role protected. PayHere and R2 are not implemented.

## K. Frontend & Animation Performance Report

Type checking, lint, and build passed. Main risks are AKTV-005–010. No Lighthouse, Web Vitals, bundle analyzer, accessibility automation, device test, or animation-frame profile ran; no scores/timings are invented.

## L. Deployment & Infrastructure Report

Verified positives: non-root API/web, limits, health checks, external secrets, persistent volumes, restart policies, private bindings, TLS 1.2/1.3, HSTS on TLS, overwritten proxy headers. Open items: CSP (AKTV-012), SSE proxy/application alignment, no `.github/workflows` CI directory, and no tested restore. Live Cloudflare/OVH DNS, WAF, firewall, certificates, monitoring, rollback, and backups were not accessed.

## M. Recommended Fix Order

1. **Phase 1:** atomic refresh rotation; SSE limits; upload quotas; staged CSP hardening.
2. **Phase 2:** paginated Kids Champ projection/fetch plan; PostgreSQL concurrency/query-count tests.
3. **Phase 3:** split CMS fetches; redirect duplicate route; separately approved Git cleanup.
4. **Phase 4:** optimize media/ads; accessible dialogs; route metadata.
5. **Phase 5:** CI gates; browser/accessibility/performance/load tests; restore/rollback and live infrastructure validation.

Dependencies: backend findings need disposable PostgreSQL tests; SSE limits must match reconnection/Nginx; CSP needs report-only validation; Git cleanup follows ignore rules and reproducible clean builds.

## N. Unverified Risks

Concurrent refresh outcome; SSE saturation; exact N+1 counts/plans; production data/index/pool/storage behavior; accessibility/hydration/Web Vitals/animation; dependency CVEs/licenses; live Cloudflare/OVH controls; restore/rollback; complete dead/near-duplicate code; uninspected admin, migration, advertisement, event, mail, and WhatsApp branches.

## O. Final Summary

- Total findings: **12**; confirmed **12**; likely **0**; needs verification **0** (runtime limitations are attached to confirmed source defects and Section N).
- P0 **0**; P1 **2**; P2 **9**; P3 **1**.
- Exact duplicate candidates **0**; semantic duplicate-route candidates **1**; confirmed dead-code candidates **0**; unnecessary-dependency candidates **0**; confirmed N+1 code paths **1**.

Top priorities: atomic refresh rotation; SSE caps/timeouts; upload quotas; history pagination/query plan; CSP hardening; route-scoped CMS fetching; media optimization; accessible dialogs; metadata/canonical/discovery files; separately approved cleanup of 59,124 tracked generated files with CI clean-build gates.
