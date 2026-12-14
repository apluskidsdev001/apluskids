# A+ Kids TV ? Final Project Preparation Report

Date: 2026-10-22. Scope: local implementation and private deployment preparation. **No Git commands, Git metadata changes, tracking changes, pushes, or public deployment were performed.** This report supersedes the retirement-blocked status in the earlier reconciliation report; the historical reports are preserved.

## 1. Original project structure

Root `aplus_kids_api` was canonical. `aplus_kids_web/aplus_kids_api` held the older API, unique media and additional regression tests. Actual frontend source was at `aplus_kids_web/aplus_kids_web`, with stale exported pages/assets in its parent. Two Git histories and pre-existing uncommitted work existed.

Before edits, a complete recoverable checkpoint was created and verified outside the workspace:

`C:\Users\NLE 03\.codex\checkpoints\apluskids-final-20261022-170234`

`workspace-before.zip`: 8,863,308,835 bytes; 69,953 files, each verified against `manifest.json`. The only excluded file was the ephemeral Next development lock. This includes both Git directories and private configuration; restrict access to the checkpoint. `checkpoint.json` records successful verification. Work was compared with this checkpoint, not Git HEAD.

## 2. Final project structure

```text
apluskids/
  .git/, .github/, .vscode/, .gitignore, .gitattributes  (preserved)
  aplus_kids_api/                  canonical backend, V1?V48, persistent data
  aplus_kids_web/                  actual Next.js src/public/config/lockfile
    .git/, .github/, .gitignore    preserved
    aplus_kids_api/                ONLY .gitignore and .gitattributes
    aplus_kids_web/                ONLY .github and .gitignore
  deploy/                         Compose, Nginx HTTP/TLS, PostgreSQL init
  docs/A_PLUS_FINAL_PROJECT_PREPARATION_REPORT.md
  README.md
```

There is one backend implementation and one frontend source tree. The two metadata-only legacy folders remain deliberately: removing their Git settings/workflow would conflict with the latest instruction to leave Git alone. `.next`, `node_modules`, and Maven `target` remain useful local build/development artifacts. No tracking operations were performed.

## 3. Removed folders and reasons

The nested API implementation/build/data/config files were moved to `checkpoint/retired-nested-api`, not destroyed. Its 499 archived files match their original hashes. Unique source, test and migration history remains recoverable there and in the full ZIP. Its Git-related files remain at their original paths.

Actual frontend entries moved one level upward; 258 source/config/asset files were verified before intentional configuration edits. Conflicting pre-existing outer entries were preserved under `checkpoint/displaced-frontend` first.

Obsolete outer exported route directories, `_next`, `_not-found`, copied media/font directories, root generated HTML/text/SVG files, `out`, and the old runtime log were archived in `checkpoint/retired-frontend-exports`. Source assets remain under `public`. The `artifacts` directory and existing project notes were retained because their replacement/rebuild provenance was not established. Git tracking cleanup and ignore changes are explicitly NOT DONE.

## 4. Preserved files and media

All 12 existing canonical runtime files are byte-identical. The unique 5,040-byte advertisement `7304432b-8a90-4015-a98a-175bee44909b.jpg` was copied without overwrite to `aplus_kids_api/data/advertisements`, verified byte-identical, and retained in the external retired API archive too. The restored backup contained no advertisement row referencing that filename; no database reference was rewritten.

All 131 original frontend public assets are byte-identical. About Us page/component/animation source was not redesigned. Existing local secret-bearing YAML, lockfile, backup dump and role dump remain preserved. The dump was read only for an isolated restore; the role dump was not executed. Integrity verification covered 35,116 Git-related files and reported no changed/missing files, excluding relocated dependency-package metadata.

Evidence: `validation/integrity.json`, `frontend-relocation.json`, `frontend-asset-smoke.json`, `manifest.json`.

## 5. Backend reconciliation status

PASS for local retirement gates. Root functionality retained: authentication/authorization, ActiveAdministratorFilter, administrator accounts, submissions, guest merging/undo, participants, ZIP splitting/downloads/cleanup, WhatsApp campaign logic, advertisement history/analytics, upload policy, Special Events, published content, profile operations and notifications. Earlier static route/class decisions remain documented in the reconciliation report.

All nested-only test classes were carried into the root suite. Legacy fixture-dependent tests now create synthetic records on isolated databases; obsolete download-initiation assumptions were updated to explicit completion and post-commit cleanup. External email/Meta transports and scheduled workers are mocked for isolated regression tests; application security and Hibernate/Flyway validation remain active.

Additional tests found and resolved these real gaps:

- Settings now persist the canonical allowed-file-types string required by the existing database constraint.
- Manual ZIP selection skips unreadable/missing artwork and fills from later eligible records, without deleting unreadable uploads or losing their references.
- Single-ZIP recovery enforces configured size; split recovery retains the remainder. ZIP ordering uses submission ID for stable timestamp ties.
- Advertisement creation returns the database-generated timestamp. Permanent deletion uses the existing flushing/clearing native delete operation so database cascades and preserved audit references do not leave invalid managed relationships.

The imported unreadable-artwork assertion intentionally checks preserved source references, rather than adopting the older API's pre-commit deletion behavior. Existing root post-commit cleanup/retry semantics remain. Committed ZIP cleanup was separately exercised with an injected deletion failure and successful retry.

## 6. Flyway database initialization results

PASS. Spring Boot 4.1.0/Java 21 dependencies include `spring-boot-starter-flyway`, `flyway-database-postgresql` and the PostgreSQL JDBC driver. Compilation and actual PostgreSQL 18.6 migration tests establish compatibility in this environment. No dependency version change was needed.

All V1?V47 hashes are unchanged. New additive V48 adds `users.bootstrap_pending` (false by default) and the singleton bootstrap marker/lock table. Flyway enabled, checksum validation enabled, clean disabled, baseline disabled; Hibernate `ddl-auto=validate`.

Fresh `final_empty` initialized through V48. Deployment provisioning SQL was separately executed against the disposable cluster: `aplus_app` has no superuser/create-role/create-database privileges and owns new `aplus_kids`. Migration and schema validation through V48 passed using that role. Password authentication/container secret mounting are not proved by this test: the disposable loopback cluster uses trust authentication.

## 7. Existing database upgrade results

PASS. The unchanged external `aplus_kids.sql` was restored only into fresh `final_restored` on isolated port **55440**, never over a populated application database. It contains four users and twelve submissions. V48 upgrade, Hibernate validation and repeated startup passed. Sorted per-table row hashes/counts of all original columns were compared before and after; **only Flyway history changed**. The new bootstrap column defaults false; no existing identity, membership, role or password was changed.

Two negative startup probes used additional isolated clones:

- `final_missing`: renamed `special_events`; startup failed with `Schema validation: missing table [special_events]`. No automatic reconstruction occurred.
- `final_failed_migration`: added external test-only V999 calling a nonexistent function; Flyway stopped startup and rolled the failed migration back. No historical SQL was edited and the failing file is outside the repository.

These two Maven invocations intentionally exit nonzero; that is PASS for the expected safe-failure behavior, not a passing ordinary test suite.

## 8. Super Admin bootstrap implementation

`SuperAdminBootstrapRunner` runs only with explicit `bootstrap` profile and enabled flag, after context migration/validation. The mode uses an ephemeral loopback listener, disables scheduled workers/startup ZIP recovery, performs initialization, then closes the context. There is no bootstrap HTTP endpoint.

Transactional service locks singleton marker row `FOR UPDATE`, checks membership and role records, refuses an existing ordinary/conflicting identity, and preserves any existing Super Admin without resetting anything. Existing membership of any status conservatively prevents another Super Admin. The durable marker makes repeat initialization a no-op and rejects a different assigned email. It remains initialized if the initial user is later deleted.

The new pending user receives an Argon2 temporary-password hash and pending Super Admin membership, **without granting its role yet**. A hashed email verification token is emailed after commit. Invitation acceptance atomically verifies email, requires a strong different password, clears the pending flag, activates membership and grants the role. Normal verification cannot bypass this flow; login, refresh and administrator access reject pending bootstrap accounts. Marker persistence and normal-profile defaults disable repeat initialization.

Six tests pass: disabled behavior, absent secret, idempotency/conflicting email and email/password acceptance requirements, ordinary unverified identity rejection, preservation of existing Super Admin, and concurrent creation yielding exactly one invitation/account. No real administrator was created or changed by this task. The sample requested email exists only in configurable deployment examples.

## 9. Credential security measures

Passwords come from environment or an external mounted secret file. Strong 16?128-character bootstrap passwords require upper/lowercase, digit and symbol; plaintext is never stored in SQL/config/source, returned by the service or logged by the runner. Random synthetic test passwords are not printed. Existing Argon2 encoder is reused. Email codes are hashed in the database. Runner exceptions from mail/providers are sanitized without attaching potentially sensitive provider causes; after-commit mail failures use invitation resend recovery.

Docker contexts whitelist required source/build files; local YAML, uploads, dependency directories and Git are excluded. Runtime entrypoint reads mounted secrets without echoing them. Containers run API/frontend as non-root, and database/API have no published port. Compose secret file permissions and credential rotation must be rehearsed on the actual host. Existing historical credential exposure identified in prior audits is not remedied by this cleanup: no Git history or tracking operation was authorized.

## 10. Modified files

Intentional code/config changes, relative to the verified checkpoint (frontend paths mapped through the move):

- `aplus_kids_api/src/test/resources/application-reconciliation.yml`
- `aplus_kids_api/src/test/java/lk/apluskids/platform/AplusKidsApiApplicationTests.java`
- `aplus_kids_api/src/test/java/lk/apluskids/platform/RestoredDatabaseValidationTests.java`
- `aplus_kids_api/src/test/java/lk/apluskids/platform/adminmanagement/AdministratorManagementRulesTests.java`
- `aplus_kids_api/src/test/java/lk/apluskids/platform/adminmanagement/SuperAdminBootstrapTests.java`
- `aplus_kids_api/src/test/java/lk/apluskids/platform/advertisement/AdvertisementManagementTests.java`
- `aplus_kids_api/src/test/java/lk/apluskids/platform/advertisement/AdvertisementServiceTests.java`
- `aplus_kids_api/src/test/java/lk/apluskids/platform/common/DatabaseHealthControllerTests.java`
- `aplus_kids_api/src/test/java/lk/apluskids/platform/kidschamp/BackendReconciliationTests.java`
- `aplus_kids_api/src/test/java/lk/apluskids/platform/kidschamp/CommittedZipLifecycleTests.java`
- `aplus_kids_api/src/test/java/lk/apluskids/platform/kidschamp/FinalTestIsolation.java`
- `aplus_kids_api/src/test/java/lk/apluskids/platform/kidschamp/KidsChampBulkWorkflowTests.java`
- `aplus_kids_api/src/test/java/lk/apluskids/platform/kidschamp/KidsChampDemoDataVerificationTests.java`
- `aplus_kids_api/src/test/java/lk/apluskids/platform/kidschamp/KidsChampParticipantManagementTests.java`
- `aplus_kids_api/src/test/java/lk/apluskids/platform/kidschamp/KidsChampParticipantPerformanceTests.java`
- `aplus_kids_api/src/test/java/lk/apluskids/platform/kidschamp/KidsChampWhatsAppIntegrationTests.java`
- `aplus_kids_api/src/test/java/lk/apluskids/platform/kidschamp/KidsChampZipLifecycleIntegrationTests.java`
- `aplus_kids_api/src/test/java/lk/apluskids/platform/kidschamp/KidsChampZipPageEndToEndTests.java`
- `aplus_kids_api/src/test/java/lk/apluskids/platform/kidschamp/KidsChampZipQueueIntegrationTests.java`
- `aplus_kids_api/src/test/java/lk/apluskids/platform/kidschamp/LegacyKidsChampFixtures.java`
- `aplus_kids_api/src/test/java/lk/apluskids/platform/notification/AdminInvitationEmailListenerTests.java`
- `aplus_kids_api/src/main/resources/application-bootstrap.yml`
- `aplus_kids_api/src/main/resources/application.yml`
- `aplus_kids_api/src/main/resources/db/migration/V48__one_time_super_admin_bootstrap.sql`
- `aplus_kids_api/src/main/java/lk/apluskids/platform/AplusKidsApiApplication.java`
- `aplus_kids_api/src/main/java/lk/apluskids/platform/SchedulingConfiguration.java`
- `aplus_kids_api/src/main/java/lk/apluskids/platform/adminmanagement/AdministratorManagementService.java`
- `aplus_kids_api/src/main/java/lk/apluskids/platform/adminmanagement/SuperAdminBootstrapRunner.java`
- `aplus_kids_api/src/main/java/lk/apluskids/platform/adminmanagement/SuperAdminBootstrapService.java`
- `aplus_kids_api/src/main/java/lk/apluskids/platform/advertisement/AdvertisementEntity.java`
- `aplus_kids_api/src/main/java/lk/apluskids/platform/advertisement/AdvertisementService.java`
- `aplus_kids_api/src/main/java/lk/apluskids/platform/auth/AuthService.java`
- `aplus_kids_api/src/main/java/lk/apluskids/platform/kidschamp/KidsChampAdminService.java`
- `aplus_kids_api/src/main/java/lk/apluskids/platform/kidschamp/KidsChampZipProcessingListener.java`
- `aplus_kids_api/src/main/java/lk/apluskids/platform/security/ActiveAdministratorFilter.java`
- `aplus_kids_api/src/main/java/lk/apluskids/platform/user/UserEntity.java`
- `aplus_kids_web/src/app/layout.tsx`
- `aplus_kids_web/src/utils/auth.ts`
- `aplus_kids_web/src/app/admin/layout.tsx`
- `deploy/.env.example`
- `deploy/compose.tls.yml`
- `deploy/compose.yml`
- `deploy/nginx/default.conf`
- `deploy/nginx/tls.conf`
- `deploy/postgres/10-application-role.sh`
- `aplus_kids_api/Dockerfile`
- `aplus_kids_api/.dockerignore`
- `aplus_kids_api/docker-entrypoint.sh`
- `aplus_kids_web/Dockerfile`
- `aplus_kids_web/.dockerignore`
- `aplus_kids_web/next.config.ts`
- `README.md`
- `docs/A_PLUS_FINAL_PROJECT_PREPARATION_REPORT.md`

Frontend movement additionally relocates the original source/public/config files without redesign. No changes were made to Git metadata/settings/workflows or historical migrations. Earlier audit reports remain historical records.

## 11. Dependency and regression impact

No package-lock or POM dependency upgrade. Roboto uses the already installed `@fontsource/roboto` files through `next/font/local` with the same four weights; this removes the production build's Google font-network dependency while retaining the typeface. Next.js standalone is default for server-side revalidation; explicit `NEXT_OUTPUT=export` preserves optional static builds. API routing supports same-origin deployment and an internal server URL.

Additive schema change and pending-account checks require coordinated application rollout. Do not deploy old backend binaries against a partially accepted bootstrap account. Existing API process was left running; new compiled code is not a claim that the live process has reloaded it. Performance tests cover query counts on synthetic fixtures, not production-scale load. Eligible-photo scans still decode artwork and require load assessment on large libraries.

## 12. Test results and exact commands

All validation logs/database files are external under `checkpoint/validation`. Tests never used localhost:5432 or the existing local YAML. Validation cluster: PostgreSQL 18.6, loopback `127.0.0.1:55440`; user postgres except the dedicated-role check. Outbound providers/schedulers are disabled only in test configuration.

| Check | Result |
|---|---|
| Canonical full regression suite | PASS ? 88 tests, zero failures/errors/skips |
| Bootstrap security suite | PASS ? 6 tests |
| Committed ZIP lifecycle/failure/retry | PASS ? 1 test |
| Restored upgrade + repeated schema startup | PASS ? 1 validation test per invocation |
| Empty schema using dedicated application role | PASS ? 1 validation test |
| Missing-table startup rejection | PASS ? expected failed context |
| Failed migration startup rejection | PASS ? expected failed context/transaction rollback |
| V1?V47, Git, media and asset integrity | PASS ? hash comparisons |
| TypeScript + ESLint | PASS ? exit 0 |
| Next.js production build (webpack) | PASS |
| HTTP page smoke | PASS ? 25 generated page routes returned 200 |
| Static asset HTTP bytes | PASS ? 8 representative assets matched originals |
| Compose base + TLS YAML parsing/isolation assertions | PASS ? static parsing only |
| Docker Compose runtime/config command/image builds/Nginx syntax/TLS handshakes | NOT RUN ? Docker unavailable |
| Interactive browser/visual animation acceptance, all authenticated UI workflows | NOT RUN |
| Real SMTP/Meta delivery, production load, concurrent merge stress, real process-crash recovery | NOT RUN |
| Live uploaded-artwork HTTP acceptance against the new API | NOT RUN ? existing API not restarted |

Core regression commands from project root (PowerShell); database names refer **only** to the isolated test cluster:

```powershell
$env:RECONCILIATION_DB_USER='postgres'
$env:RECONCILIATION_STORAGE='C:/Users/NLE 03/.codex/checkpoints/apluskids-final-20261022-170234/validation/empty-storage'
$env:RECONCILIATION_DB_URL='jdbc:postgresql://127.0.0.1:55440/final_empty'
.\aplus_kids_api\mvnw.cmd -B -ntp -f aplus_kids_api/pom.xml '-Dtest=*,!SuperAdminBootstrapTests,!CommittedZipLifecycleTests' test

$env:RECONCILIATION_DB_URL='jdbc:postgresql://127.0.0.1:55440/final_bootstrap'
$env:RECONCILIATION_STORAGE='C:/Users/NLE 03/.codex/checkpoints/apluskids-final-20261022-170234/validation/bootstrap-storage'
.\aplus_kids_api\mvnw.cmd -B -ntp -f aplus_kids_api/pom.xml '-Dtest=SuperAdminBootstrapTests' test

$env:RECONCILIATION_DB_URL='jdbc:postgresql://127.0.0.1:55440/final_lifecycle'
$env:RECONCILIATION_STORAGE='C:/Users/NLE 03/.codex/checkpoints/apluskids-final-20261022-170234/validation/lifecycle-storage'
.\aplus_kids_api\mvnw.cmd -B -ntp -f aplus_kids_api/pom.xml '-Dtest=CommittedZipLifecycleTests' test
```

For restored and missing-table checks, same command pattern with `-Dtest=RestoredDatabaseValidationTests`, URL ending `/final_restored` or `/final_missing`, and corresponding external storage. The dedicated-role check used `/aplus_kids` and `RECONCILIATION_DB_USER=aplus_app`. The failed-migration probe used `/final_failed_migration` plus:

```powershell
'-Dspring.flyway.locations=classpath:db/migration,filesystem:C:/Users/NLE 03/.codex/checkpoints/apluskids-final-20261022-170234/validation/failure-migrations'
```

Restore command used only the fresh disposable database:

```powershell
& 'C:\Program Files\PostgreSQL\18\bin\psql.exe' -X -h 127.0.0.1 -p 55440 -U postgres -d final_restored -v ON_ERROR_STOP=1 -f 'E:\Website\wwb\POSTGRES_SAFE_BACKUP\aplus_kids.sql'
```

Frontend commands from `aplus_kids_web`:

```powershell
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js .
$env:API_INTERNAL_URL='http://127.0.0.1:1'
$env:NEXT_PUBLIC_API_SAME_ORIGIN='true'
node node_modules/next/dist/bin/next build --webpack
node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3001
```

The final command was a temporary local smoke server, stopped after requests. Page HTTP 200 is shell availability, not authenticated business-flow proof. Exact page/asset results are in JSON logs. Initial legacy/nested failures were investigated and fixed as described above; final log summaries supersede failed intermediate attempts. Negative startup logs intentionally retain failures.

## 13. Remaining blockers

No blocker remains to retiring the duplicate implementation; original files remain externally recoverable. Exact deletion of metadata-only legacy folders, tracking cleanup and workflow edits are blocked by the user's explicit Git constraint, and were not attempted.

Public launch remains blocked on Docker/Compose image and volume rehearsal, Nginx/TLS/certificate renewal and Cloudflare configuration, actual provider delivery, browser acceptance, backup/restore rehearsal with media and application-role ownership, secret rotation/permissions, and prior audit issues outside this task. Birthday/mock-data/privacy issues and existing account/permanent-all deletion commit-order risks from earlier audits were not expanded into an unrelated rewrite. This work must not be represented as a complete security audit remediation.

## 14. New local development commands

Backend: `cd aplus_kids_api; .\mvnw.cmd spring-boot:run` in PowerShell (separate commands may be used). Frontend: `cd aplus_kids_web`, then `npm run dev`. Root README contains environment/SMTP/initialization instructions. The frontend was restarted from its flattened location on loopback port 3000. Existing root backend and normal PostgreSQL service were not restarted or reconfigured.

## 15. VPS deployment configuration

`deploy/compose.yml` defines PostgreSQL, API, standalone Next.js, Nginx and explicit opt-in bootstrap. Database/application roles are provisioned only on an empty volume; health checks gate startup. Persistent PostgreSQL 18 storage mounts `/var/lib/postgresql`; all uploads/ZIPs use a separate media volume. Database/API have no host port. Nginx is loopback-only. API has outbound network access for SMTP/Meta. Bootstrap is not part of normal redeployment.

`compose.tls.yml` mounts external certificates and enables loopback-only HTTPS rehearsal. No public ingress, certificate issuance, firewall, DNS or Cloudflare operation occurred. README documents intended trusted ingress and Full (strict) Cloudflare configuration, without exposing the origin. Settings examples contain no passwords; secrets stay outside the project. Static YAML parsing passed; container execution is NOT RUN.

## 16. Rollback and recovery instructions

Preserve the full checkpoint, archive directories and both existing PostgreSQL backups. Restore the ZIP into a **separate directory** first; verify against its manifest. Do not overwrite new user data, active processes, or current Git metadata. Stop only affected development servers before relocating source. The retired API can be inspected/recovered from its external archive; do not run both APIs against one writable database to roll back.

No database downgrade or automatic restore was performed. Back up database and media together before applying V48 to a real installation. If migration/startup fails, keep the database, inspect logs, and use a reviewed forward fix or restore into a fresh recovery environment. Never clean, reset, baseline or repair blindly. Do not edit V1?V47 or delete the bootstrap marker to retry onboarding. For committed invitation/mail failures, use resend. README provides backup/deployment commands and limits.

The disposable validation cluster is retained externally and stopped at completion; it can be restarted explicitly for future tests. Its trust authentication is test-only and must never be exposed or used for deployment.

## 17. Final production-readiness assessment

**Ready for further production hardening and deployment rehearsal, not approved for public production launch.** One canonical backend and one frontend source tree are established; secure opt-in bootstrap and automatic Flyway initialization/upgrade are implemented and locally validated. Existing data, uploads, source assets and Git histories/settings are preserved. Normal local backend/database remained untouched. Remaining unverified deployment/provider/visual/security items are explicitly listed above.
