# A+ Kids TV ? API reconciliation report

Date: 2026-10-22. Canonical API: `aplus_kids_api/`.

**Implementation completed for the recovered features below; duplicate retirement is BLOCKED.** This is not a claim that the complete application regression suite has passed. The older API remains untouched. No development/production database was accessed by the validation suite, and no runtime uploads or archives were deleted.

## A. Original backend differences

The comparison uses the pre-change checkpoint rather than Git HEAD, because both working trees already contained uncommitted work. Root HEAD: `15198fb8168c47ccaeed64b6347921f24b6d19bf`; outer nested repository HEAD: `69076a4cb1f2a0eb52b41f93d290c2ccc0cf6b70`. The second Git directory is `aplus_kids_web/.git`, not a Git directory owned solely by the duplicate API. It also covers frontend history and was preserved.

Initially, root had 124 main Java files, 11 test classes and V1?V47; nested had 109 main Java files, 14 test classes and V1?V41. Appendix A records every compared source/build/config path, including identical files. Generated targets and runtime media are inventoried separately; they are not candidate source for reconciliation. Local secret-bearing overrides were inspected without publishing their values.

Root-only capabilities include account deletion confirmations, Special Events, published Site Content, password-reset OTP confirmation, profile action confirmation, WhatsApp webhook hardening, campaign status handling, and automatic ZIP recovery events. Nested-only useful capabilities included administrator revalidation, participant merge records/history/undo, upload policy, selected ZIP splitting, analytics/history, and stronger ZIP storage lifecycle behavior.

The README and frontend API resolver select port 8081 and the root backend startup directory. Root `application-local.yml` also selects 8081; the root base configuration previously defaulted to 8080. No running Java process established which API had most recently served traffic. Configuration intent is established; historical runtime provenance is not proven.

## B. Selected canonical architecture

Keep root `aplus_kids_api`, its POM, Java 21/Spring Boot configuration, all existing migration history, and its newer application services. Recover missing nested behavior through targeted service/entity/controller additions. Preserve the frontend at `aplus_kids_web/aplus_kids_web`.

No dependency was added. No whole-backend replacement occurred. Existing local secrets and runtime storage remain unchanged. API default 8081 matches the frontend resolver. Multipart ceilings are 150 MB per file and 152 MB per request because the existing advertisement storage explicitly supports 150 MiB video uploads. Kids Champ independently enforces the configured 1?50 MiB limit and JPEG/PNG validation; increasing the servlet ceiling does not increase its artwork allowance.

## C. Functionality recovered

- Administrator JWT requests now recheck current account status, privileged roles and credential-change time. The filter is installed once in the security chain after bearer authentication. Existing public routes and Super Admin checks remain.
- CORS preserves the configured origin and permits development ports on the same configured private host; it does not grant arbitrary private-network hosts access.
- Kids Champ upload-policy endpoint and configured size enforcement; image decoding validates supported content and dimensions, with bounded concurrent decoding. Rollback removes newly created artwork and ZIP files.
- Participant-level matching preserves siblings. Guest merges keep source records and write V35 merge history. Undo restores submissions. A further merge/claim of a participant carrying an active earlier merge is rejected until that earlier merge is undone, because V35 only records the latest merge per submission. This prevents silently destroying undo provenance.
- Verified family claims select one guest child. Anonymous repeat submissions cannot overwrite the guardian identity used for historical claims. Submitting against an already merged guest identity is rejected with guidance to use the registered profile/contact an administrator.
- Selected ZIP splitting follows the configured batch size. Soft-deleted artwork is excluded from queue queries. Root approval warnings, recovery events, automatic processing, purge APIs, and newer WhatsApp features remain.
- ZIP downloads use temporary snapshots and record completion after server-side transfer/flush. Missing archives can rebuild from retained source artwork. Batch cleanup uses persisted retry state and runs after commit; pending artwork is hidden immediately. Pending cleanup blocks clearing the ZIP bin. This does not prove the remote client saved the file.
- Advertisement history and date-range analytics endpoints, plus the response metadata consumed by the existing frontend.
- Public SSE sends refresh signals separately from administrator event details.
- Database-generated submission/batch timestamps are refreshed into new entities so immediate workflow responses/sorting have valid timestamps.

Nested demo seeding was not imported into application startup. Nested WhatsApp delivery/template classes were not added alongside root's newer implementations, avoiding duplicate scheduled delivery and conflicting webhook behavior. Their source and tests remain recoverable and retained in the untouched nested API.

## D. Files modified and regression impact

Paths below are changes against the checkpoint, not all changes shown by Git. Pre-existing edits were not reset.

| Exact path | Change / callers and dependencies |
| --- | --- |
| aplus_kids_api/src/main/java/lk/apluskids/platform/advertisement/AdvertisementController.java | Adds history/analytics routes; consumed by advertisement management; existing CRUD and permission checks retained. |
| aplus_kids_api/src/main/java/lk/apluskids/platform/advertisement/AdvertisementService.java | Analytics uses V40/V41 tables and audit repository; expands frontend DTO metadata; preserves root storage/CRUD validation. |
| aplus_kids_api/src/main/java/lk/apluskids/platform/child/ChildProfileRepository.java | Adds active-child lookup used by participant edits and guest-to-registered merges. |
| aplus_kids_api/src/main/java/lk/apluskids/platform/kidschamp/KidsChampAdminController.java | Merge/history/undo/split routes and streamed ZIP completion; consumed by KidsChampAdmin and administration workspaces. |
| aplus_kids_api/src/main/java/lk/apluskids/platform/kidschamp/KidsChampAdminService.java | Reconciles participant, queue, ZIP lifecycle and audit flows; shares repositories with account deletion and WhatsApp. Root purge/automatic event methods retained. See test limits below. |
| aplus_kids_api/src/main/java/lk/apluskids/platform/kidschamp/KidsChampAdminSubmissionResponse.java | Guest participant ID and pending-artwork availability now reflect participant/lifecycle state. |
| aplus_kids_api/src/main/java/lk/apluskids/platform/kidschamp/KidsChampBatchEntity.java | Maps existing V31 cleanup state; preserves retention policy and root ID access; refreshes generated creation time. |
| aplus_kids_api/src/main/java/lk/apluskids/platform/kidschamp/KidsChampController.java | Public upload-policy route and separated public SSE. |
| aplus_kids_api/src/main/java/lk/apluskids/platform/kidschamp/KidsChampGuestParticipantEntity.java | Maps V35 merge metadata; preserves existing guestContact field and account-deletion callers; adds compatible accessors. |
| aplus_kids_api/src/main/java/lk/apluskids/platform/kidschamp/KidsChampIgnoredGuestMatchEntity.java | Exposes pair identifiers for bulk matching without per-pair database lookups. |
| aplus_kids_api/src/main/java/lk/apluskids/platform/kidschamp/KidsChampLiveUpdates.java | Separates public and admin subscribers; admin service/controller consumers updated. |
| aplus_kids_api/src/main/java/lk/apluskids/platform/kidschamp/KidsChampParticipantMergeEntity.java | New mapping to existing V35 table; associated source, actor, undo actor and submission relationships. |
| aplus_kids_api/src/main/java/lk/apluskids/platform/kidschamp/KidsChampRepositories.java | Participant fetch graphs, locked merge/submission/batch queries, existing purge and WhatsApp queries retained; queue queries exclude soft-deleted rows. |
| aplus_kids_api/src/main/java/lk/apluskids/platform/kidschamp/KidsChampResponse.java | Public tracking hides pending-deletion photos consistently with admin photo access. |
| aplus_kids_api/src/main/java/lk/apluskids/platform/kidschamp/KidsChampService.java | Public submissions/claim/history use policy, per-child identity, rollback cleanup and merge auditing. |
| aplus_kids_api/src/main/java/lk/apluskids/platform/kidschamp/KidsChampStorage.java | Image validation, safe snapshots, bounded decoding and retry helpers; root permanent purge helper retained. |
| aplus_kids_api/src/main/java/lk/apluskids/platform/kidschamp/KidsChampSubmissionEntity.java | Maps V35 latest merge, merge/restore helpers, pending photo state, generated submittedAt refresh. |
| aplus_kids_api/src/main/java/lk/apluskids/platform/security/ActiveAdministratorFilter.java | New current-state authorization filter; UserRepository roles are eagerly fetched; no new schema. |
| aplus_kids_api/src/main/java/lk/apluskids/platform/security/SecurityConfiguration.java | Installs filter, public policy route, reviewed CORS; existing root authentication/public route list retained. |
| aplus_kids_api/src/main/resources/application.yml | Canonical default port and multipart ceiling; local overrides unchanged. |
| aplus_kids_api/src/test/java/lk/apluskids/platform/kidschamp/BackendReconciliationTests.java | Deterministic rollback PostgreSQL/MockMvc fixtures; mocks outbound delivery and disables scheduled work. |
| aplus_kids_api/src/test/java/lk/apluskids/platform/security/SecurityConfigurationCorsTests.java | Recovered CORS regression cases. |
| aplus_kids_api/src/test/resources/application-reconciliation.yml | Standalone test config with required isolated database/storage variables and no local imports. |


`README.md` corrects the actual frontend directory, names the canonical API, documents safe focused validation and explains tracked local configuration. This report is new. No frontend source/design files were changed.

## E. API contract verification

Appendix B inventories **171 frontend API URL occurrences**, found with the installed TypeScript parser across `src`. It includes source locations, method, body expression, expected consumer type where available, backend mapping, authorization and verification level. Dynamic helpers were expanded for authAction POSTs, guest merge actions, recipient actions and account restore/delete. URL occurrence inventory includes media links and repeated calls; it is not a count of distinct routes.

Static route mapping is not runtime proof of every request/response field. Inline/dynamic consumer types remain referenced at their source locations. The executable tests cover the recovered routes and representative root-only workflows. Browser-driven end-to-end operation, provider delivery and every dynamic payload branch were NOT RUN.

The two unresolved legacy URLs are `/api/v1/admin/account-management/administrators` and its `/{id}/role` PATCH in the old exported `AccountManagementWorkspace` within `KidsChampAdmin.tsx`. The rendered pages use imported `FullAccountManagementWorkspace`, which calls `/api/v1/admin/administrator-management`. Neither backend implements those legacy URLs. No fake compatibility responses or weaker role-change API were introduced.

Recovered contracts: merge requests carry reason/matchingReasons and return ParticipantMergeResponse; history returns its list; undo accepts reason. Upload policy returns maxFileSizeMb/allowedFileTypes. Split ZIP accepts submissionIds/reason and returns BatchResponse[]. Analytics returns from/to/days/series with dated metrics and lifetime totals. ZIP downloads remain binary attachment responses, with cleanup/warning fields added to batch JSON. Root profile/reset OTP, account deletion, notifications, site content and special-event mappings remain available.

## F. Database compatibility

PASS: V1?V41 have the same SQL after line-ending normalization in both copies. V42?V47 exist only in root. All **47 root migration files are byte-for-byte unchanged against the checkpoint**. No migration repair, checksum rewriting, reset, drop or new migration was required. Recovered entity features use existing V31/V35 schema.

PASS: PostgreSQL 18 disposable cluster on `127.0.0.1:55439`, database `reconciliation`, user `reconcile`, under the external checkpoint validation directory. Flyway initialized all 47 migrations and subsequently validated them. Hibernate `ddl-auto=validate` and the complete Spring context passed. Existing PostgreSQL on port 5432 was not used. The disposable cluster was stopped successfully after validation; its files remain in the external checkpoint.

Test transactions roll back fixtures; email/WhatsApp delivery and automatic ZIP startup listener are mocked, and scheduled annotation processing is removed only in the test configuration. The cluster is local test-only; the database files are retained with validation evidence. Existing development and production schema/data compatibility beyond migration/schema validation is NOT RUN.

## G. Test results

Final executed command from the project root (required isolated environment variables are documented in README):

```powershell
.\aplus_kids_api\mvnw.cmd -B -ntp -f aplus_kids_api/pom.xml '-Dtest=BackendReconciliationTests,SecurityConfigurationCorsTests,KidsChampZipRulesTests,PasswordResetOtpTests,ProfilePasswordChangeTests,KidsChampWhatsAppMessagingTests' test
```

**PASS: 42 tests, 0 failures, 0 errors, 0 skipped.** Main and test compilation passed; the final test run recompiles changed classes. Earlier iteration failures were an incorrect test enum constant and the real missing generated timestamp during ZIP sorting; both were corrected and the final tests passed.

| Suite | Tests | Result |
| --- | --- | --- |
| lk.apluskids.platform.auth.PasswordResetOtpTests | 6 | PASS |
| lk.apluskids.platform.kidschamp.BackendReconciliationTests | 16 | PASS |
| lk.apluskids.platform.kidschamp.KidsChampWhatsAppMessagingTests | 6 | PASS |
| lk.apluskids.platform.kidschamp.KidsChampZipRulesTests | 4 | PASS |
| lk.apluskids.platform.profile.ProfilePasswordChangeTests | 4 | PASS |
| lk.apluskids.platform.security.SecurityConfigurationCorsTests | 6 | PASS |


Additional checks:

- PASS: normal users denied administrator access; active admin accepted; suspended/demoted/stale-credential tokens rejected; Super Admin-only endpoint restrictions retained.
- PASS: sibling separation, guest merge/history/undo, chain protection, one-child verified claim, guardian identity protection.
- PASS: selected ZIP split, archive readable, deferred download completion, snapshot release, retention unit rules, soft-delete queue exclusion, pending photo deletion hides artwork while preserving it before commit.
- PASS: advertisement history/metrics; public policy and image/size checks; Special Events create/list; Site Content publish/read.
- PASS: `node node_modules/typescript/bin/tsc --noEmit --incremental false` from the actual frontend. No build artifacts were generated by this check.
- PASS: protected-content comparison found no changes to the nested API, runtime data, local secret overrides, frontend source or existing full audit report.
- NOT RUN: complete legacy Maven suite, browser end-to-end tests, live mail/Meta delivery, performance/load/concurrent merge/ZIP tests, injected disk failure and restart recovery, actual account permanent-deletion end-to-end.

Legacy tests are accounted for in Appendix A. Several integration classes read existing users/submissions/demo records; `KidsChampDemoDataVerificationTests` requires seeded DEMO records. They were not pointed at the real database. Existing ZIP integration tests also expect download initiation to mark completion immediately and must be adapted to the new explicit completion callback before retirement. New tests exercise the new behavior, but do not substitute for the entire legacy regression suite. Nested-only administrator, advertisement, health, participant performance, invitation email and ZIP lifecycle test classes remain retained for fixture adaptation/review; only CORS was imported directly.

Evidence: `validation/tests.log`, `validation/compile.log`, `validation/frontend-types.log`, and `validation/postgres.log` under the checkpoint below; current Surefire XML is under `aplus_kids_api/target/surefire-reports`.

## H. Duplicate backend removal

**BLOCKED ? nested API has not been removed.** The user explicitly requires retaining it if any retirement gate fails.

1. Unique runtime media remains: `aplus_kids_web/aplus_kids_api/data/advertisements/7304432b-8a90-4015-a98a-175bee44909b.jpg` (5,040 bytes). It is checkpointed, but copying it without determining the live database/storage reference would not establish a working migration. No real database was queried to infer ownership. Do not delete this media.
2. Complete legacy regression/ZIP lifecycle/concurrency verification has not passed, as detailed above. Do not infer readiness from the 42 focused tests.
3. Historical running-backend provenance and deployed storage configuration have not been established. Documentation now chooses root; that alone does not prove deployment cutover.

Checkpoint recoverability and historical migration preservation gates PASS. The root backend can be reviewed and tested as canonical, but final cutover/removal is not certified. Both Git directories and all nested source/config/runtime files remain intact.

## I. Remaining risks and boundaries

- Full application regression completion remains required before retirement. Account permanent deletion and root permanent-all storage purge retain pre-existing file-versus-database commit-order risks; these were not broadened into an unrelated deletion rewrite. No destructive API was invoked on user data.
- V35 stores one latest merge reference per submission. Chained moves are now deliberately refused until previous merges are undone; a richer arbitrary merge graph would require a new migration/design.
- Anonymous historical claim identity is no longer mutable through repeated uploads, but a production ownership policy for unverified guest contact entry remains a separate security concern.
- Public artwork tracking, advertisement media policies and existing account/security findings in `A_PLUS_FULL_CODE_AUDIT_REPORT.md` are not all resolved by this reconciliation.
- Shared service method changes require updating the old download tests and checking actual browser streaming/disconnect behavior. Cleanup retries are persisted and implemented, but disk-failure/restart behavior has not been fault-injected here.
- Snapshot completion means server-side transfer completed; clients can still fail to save the downloaded file. Multipart total ceiling must also be supported by any deployment proxy.
- Source-level API matching does not validate every runtime DTO branch. Unused legacy administrator URLs are explicitly unimplemented; no new aliases were fabricated.
- Existing tracked local secrets and dirty/generated files predate this task. They were preserved, not committed or echoed. Checkpoint archives contain private files and must remain local.

## J. Actual final folder structure

```text
apluskids/
  .git/                         preserved
  .github/                      preserved
  .vscode/                      preserved
  aplus_kids_api/                canonical reconciled API
    src/                        source + isolated regression tests
    data/                       unchanged runtime storage
    pom.xml, .mvn/, mvnw*        unchanged build definition/wrappers
  aplus_kids_web/
    .git/                       preserved outer nested history
    aplus_kids_api/              RETAINED: retirement blocked
    aplus_kids_web/              unchanged actual frontend
  A_PLUS_FULL_CODE_AUDIT_REPORT.md  unchanged
  A_PLUS_API_RECONCILIATION_REPORT.md
  README.md
```

## K. Recovery and rollback

Recoverable local checkpoint (outside the repository):

`C:\Users\NLE 03\.codex\checkpoints\apluskids-reconcile-20261022-153148`

- `reconciliation-before.zip`: scoped source/config/runtime checkpoint, 1,318 files, verified by SHA-256 round-trip.
- `reconciliation-manifest.json`: per-file SHA-256 values for the scoped archive.
- `workspace-before.zip`: full workspace and both Git histories, 69,761 files, verified CRC/SHA-256. The live frontend `.next/dev/lock` was the only excluded ephemeral lock.
- `manifest.json` and `checkpoint.json`: full checkpoint inventory and metadata.

Do not blindly extract the full archive over a working repository. Stop the canonical API, preserve any edits made after this task, and restore only the modified source/config/README paths listed in section D from the scoped archive after comparing hashes. Remove only the newly introduced source/test/report files if reverting. Keep runtime data and both Git histories intact. No historical migration was modified, so this source rollback needs no Flyway repair or database downgrade. The real database was not changed. The disposable validation cluster can be started/stopped independently using its exact external data directory; it is not the user's normal PostgreSQL instance.

No Git reset, checkout, staging, commit, push or history rewrite was performed.

## Appendix A. Complete initial source comparison matrix

A = root only; B = nested only; C = different shared implementation; D = identical; E = obsolete/redundant implementation; F = architectural reconciliation. Initial C/F labels do not imply every differing file was overwritten.

| Relative backend path | Initial class | Decision |
| --- | --- | --- |
| .gitattributes | D identical | Identical; retained |
| .gitignore | D identical | Identical; retained |
| .idea/.gitignore | A root only | E: metadata/log; retained, not runtime functionality |
| .idea/compiler.xml | A root only | E: metadata/log; retained, not runtime functionality |
| .idea/encodings.xml | A root only | E: metadata/log; retained, not runtime functionality |
| .idea/jarRepositories.xml | A root only | E: metadata/log; retained, not runtime functionality |
| .idea/misc.xml | A root only | E: metadata/log; retained, not runtime functionality |
| .idea/vcs.xml | A root only | E: metadata/log; retained, not runtime functionality |
| .idea/workspace.xml | A root only | E: metadata/log; retained, not runtime functionality |
| .mvn/wrapper/maven-wrapper.properties | D identical | Identical; retained |
| HELP.md | A root only | E: metadata/log; retained, not runtime functionality |
| mvnw | D identical | Identical; retained |
| mvnw.cmd | D identical | Identical; retained |
| pom.xml | D identical | Identical; retained |
| runtime-api.log | B nested only | E: metadata/log; retained, not runtime functionality |
| src/main/java/lk/apluskids/platform/AplusKidsApiApplication.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/adminmanagement/AccountDeletionCodeEmailRequested.java | A root only | Root-only functionality retained unchanged |
| src/main/java/lk/apluskids/platform/adminmanagement/AccountDeletionConfirmationEntity.java | A root only | Root-only functionality retained unchanged |
| src/main/java/lk/apluskids/platform/adminmanagement/AccountDeletionConfirmationRepository.java | A root only | Root-only functionality retained unchanged |
| src/main/java/lk/apluskids/platform/adminmanagement/AccountManagementAdminController.java | C different / F reconcile | Root implementation retained; formatting/equivalent lifecycle checks; extra unused nested lookup not needed |
| src/main/java/lk/apluskids/platform/adminmanagement/AccountPermanentDeletionService.java | A root only | Root-only functionality retained unchanged |
| src/main/java/lk/apluskids/platform/adminmanagement/AdminInvitationEmailRequested.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/adminmanagement/AdministratorManagementController.java | C different / F reconcile | Root implementation retained; formatting/equivalent lifecycle checks; extra unused nested lookup not needed |
| src/main/java/lk/apluskids/platform/adminmanagement/AdministratorManagementService.java | C different / F reconcile | Root implementation retained; formatting/equivalent lifecycle checks; extra unused nested lookup not needed |
| src/main/java/lk/apluskids/platform/adminmanagement/AdministratorMembershipEntity.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/adminmanagement/AdministratorMembershipRepository.java | C different / F reconcile | Root implementation retained; formatting/equivalent lifecycle checks; extra unused nested lookup not needed |
| src/main/java/lk/apluskids/platform/adminmanagement/AdministratorMembershipStatus.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/adminmanagement/AdministratorRole.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/advertisement/AdvertisementAuditEntity.java | C different / F reconcile | Root storage/entity/repository implementation retained; recovered service uses compatible fields/schema |
| src/main/java/lk/apluskids/platform/advertisement/AdvertisementController.java | C different / F reconcile | Adds history/analytics routes; consumed by advertisement management; existing CRUD and permission checks retained. |
| src/main/java/lk/apluskids/platform/advertisement/AdvertisementEntity.java | C different / F reconcile | Root storage/entity/repository implementation retained; recovered service uses compatible fields/schema |
| src/main/java/lk/apluskids/platform/advertisement/AdvertisementPlacementEntity.java | C different / F reconcile | Root storage/entity/repository implementation retained; recovered service uses compatible fields/schema |
| src/main/java/lk/apluskids/platform/advertisement/AdvertisementRepositories.java | C different / F reconcile | Root storage/entity/repository implementation retained; recovered service uses compatible fields/schema |
| src/main/java/lk/apluskids/platform/advertisement/AdvertisementService.java | C different / F reconcile | Analytics uses V40/V41 tables and audit repository; expands frontend DTO metadata; preserves root storage/CRUD validation. |
| src/main/java/lk/apluskids/platform/advertisement/AdvertisementStorage.java | C different / F reconcile | Root storage/entity/repository implementation retained; recovered service uses compatible fields/schema |
| src/main/java/lk/apluskids/platform/auth/AuthController.java | C different / F reconcile | Root newer OTP/profile implementation retained; focused security tests passed |
| src/main/java/lk/apluskids/platform/auth/AuthService.java | C different / F reconcile | Root newer OTP/profile implementation retained; focused security tests passed |
| src/main/java/lk/apluskids/platform/auth/dto/CompletePasswordResetRequest.java | A root only | Root-only functionality retained unchanged |
| src/main/java/lk/apluskids/platform/auth/dto/ForgotPasswordRequest.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/auth/dto/LoginRequest.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/auth/dto/LoginResponse.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/auth/dto/RegisterRequest.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/auth/dto/RegisterResponse.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/auth/dto/ResendVerificationRequest.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/auth/dto/ResetPasswordRequest.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/auth/dto/VerifyEmailRequest.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/auth/dto/VerifyPasswordResetCodeRequest.java | A root only | Root-only functionality retained unchanged |
| src/main/java/lk/apluskids/platform/auth/refresh/RefreshTokenEntity.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/auth/refresh/RefreshTokenRepository.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/auth/verification/EmailVerificationTokenEntity.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/auth/verification/EmailVerificationTokenRepository.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/auth/verification/PasswordResetEmailRequested.java | C different / F reconcile | Root newer OTP/profile implementation retained; focused security tests passed |
| src/main/java/lk/apluskids/platform/auth/verification/PasswordResetMethod.java | A root only | Root-only functionality retained unchanged |
| src/main/java/lk/apluskids/platform/auth/verification/PasswordResetTokenEntity.java | C different / F reconcile | Root newer OTP/profile implementation retained; focused security tests passed |
| src/main/java/lk/apluskids/platform/auth/verification/PasswordResetTokenRepository.java | C different / F reconcile | Root newer OTP/profile implementation retained; focused security tests passed |
| src/main/java/lk/apluskids/platform/auth/verification/SecureTokenService.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/auth/verification/VerificationEmailRequested.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/child/ChildProfileEntity.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/child/ChildProfileRepository.java | C different / F reconcile | Adds active-child lookup used by participant edits and guest-to-registered merges. |
| src/main/java/lk/apluskids/platform/child/Gender.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/common/DatabaseHealthController.java | C different / F reconcile | Root retained; nested source preserved for remaining regression review |
| src/main/java/lk/apluskids/platform/common/error/ApiError.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/common/error/ApiException.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/common/error/GlobalExceptionHandler.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/common/normalization/InputNormalizer.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/consent/ConsentRecordEntity.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/consent/ConsentRecordRepository.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/consent/ConsentType.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampAdminController.java | C different / F reconcile | Merge/history/undo/split routes and streamed ZIP completion; consumed by KidsChampAdmin and administration workspaces. |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampAdminService.java | C different / F reconcile | Reconciles participant, queue, ZIP lifecycle and audit flows; shares repositories with account deletion and WhatsApp. Root purge/automatic event methods retained. See test limits below. |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampAdminSubmissionResponse.java | C different / F reconcile | Guest participant ID and pending-artwork availability now reflect participant/lifecycle state. |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampAuditEntity.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampBatchEntity.java | C different / F reconcile | Maps existing V31 cleanup state; preserves retention policy and root ID access; refreshes generated creation time. |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampCalendarTaskEntity.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampController.java | C different / F reconcile | Public upload-policy route and separated public SSE. |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampDemoSeeder.java | B nested only | E: demo-only startup data generation; not imported |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampGuestContactEntity.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampGuestParticipantEntity.java | C different / F reconcile | Maps V35 merge metadata; preserves existing guestContact field and account-deletion callers; adds compatible accessors. |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampIgnoredGuestMatchEntity.java | C different / F reconcile | Exposes pair identifiers for bulk matching without per-pair database lookups. |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampLiveUpdates.java | C different / F reconcile | Separates public and admin subscribers; admin service/controller consumers updated. |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampMessageCampaignEntity.java | C different / F reconcile | Root newer campaign/provider/webhook implementation retained; focused messaging tests passed |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampMessageDeliveryEventEntity.java | C different / F reconcile | Root newer campaign/provider/webhook implementation retained; focused messaging tests passed |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampMessageRecipientEntity.java | C different / F reconcile | Root newer campaign/provider/webhook implementation retained; focused messaging tests passed |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampParticipantMergeEntity.java | B nested only | New mapping to existing V35 table; associated source, actor, undo actor and submission relationships. |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampRepositories.java | C different / F reconcile | Participant fetch graphs, locked merge/submission/batch queries, existing purge and WhatsApp queries retained; queue queries exclude soft-deleted rows. |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampResponse.java | C different / F reconcile | Public tracking hides pending-deletion photos consistently with admin photo access. |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampService.java | C different / F reconcile | Public submissions/claim/history use policy, per-child identity, rollback cleanup and merge auditing. |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampSettingsEntity.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampStatusEmailListener.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampStatusEmailRequested.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampStorage.java | C different / F reconcile | Image validation, safe snapshots, bounded decoding and retry helpers; root permanent purge helper retained. |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampSubmissionEntity.java | C different / F reconcile | Maps V35 latest merge, merge/restore helpers, pending photo state, generated submittedAt refresh. |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampWhatsAppAdminService.java | C different / F reconcile | Root newer campaign/provider/webhook implementation retained; focused messaging tests passed |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampWhatsAppCampaignStatus.java | A root only | Root-only functionality retained unchanged |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampWhatsAppConfigEntity.java | C different / F reconcile | Root newer campaign/provider/webhook implementation retained; focused messaging tests passed |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampWhatsAppDeliveryService.java | B nested only | E: alternate delivery/template architecture; retain newer root services, nested source preserved |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampWhatsAppPreferenceEntity.java | C different / F reconcile | Root newer campaign/provider/webhook implementation retained; focused messaging tests passed |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampWhatsAppRepositories.java | A root only | Root-only functionality retained unchanged |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampWhatsAppTemplateEntity.java | C different / F reconcile | Root newer campaign/provider/webhook implementation retained; focused messaging tests passed |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampWhatsAppTemplateService.java | B nested only | E: alternate delivery/template architecture; retain newer root services, nested source preserved |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampWhatsAppWebhookController.java | C different / F reconcile | Root newer campaign/provider/webhook implementation retained; focused messaging tests passed |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampZipProcessingListener.java | A root only | Root-only functionality retained unchanged |
| src/main/java/lk/apluskids/platform/kidschamp/KidsChampZipProcessingRequested.java | A root only | Root-only functionality retained unchanged |
| src/main/java/lk/apluskids/platform/kidschamp/ReviewStatus.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/kidschamp/TelecastStatus.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/kidschamp/WhatsAppCloudDelivery.java | C different / F reconcile | Root newer campaign/provider/webhook implementation retained; focused messaging tests passed |
| src/main/java/lk/apluskids/platform/notification/AccountDeletionCodeEmailListener.java | A root only | Root-only functionality retained unchanged |
| src/main/java/lk/apluskids/platform/notification/AccountNotificationEntity.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/notification/AccountNotificationRepository.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/notification/AccountNotificationResponse.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/notification/AccountNotificationService.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/notification/AdminInvitationEmailListener.java | C different / F reconcile | Root retained; nested source preserved for remaining regression review |
| src/main/java/lk/apluskids/platform/notification/PasswordResetEmailListener.java | C different / F reconcile | Root newer OTP/profile implementation retained; focused security tests passed |
| src/main/java/lk/apluskids/platform/notification/ProfileActionEmailListener.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/notification/VerificationEmailListener.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/profile/ChangePasswordRequest.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/profile/ChildProfileRequest.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/profile/DeleteAccountRequest.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/profile/ProfileActionCodeEntity.java | C different / F reconcile | Root newer OTP/profile implementation retained; focused security tests passed |
| src/main/java/lk/apluskids/platform/profile/ProfileActionCodeRepository.java | C different / F reconcile | Root newer OTP/profile implementation retained; focused security tests passed |
| src/main/java/lk/apluskids/platform/profile/ProfileActionEmailRequested.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/profile/ProfileActionPurpose.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/profile/ProfileController.java | C different / F reconcile | Root newer OTP/profile implementation retained; focused security tests passed |
| src/main/java/lk/apluskids/platform/profile/ProfileResponse.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/profile/ProfileService.java | C different / F reconcile | Root newer OTP/profile implementation retained; focused security tests passed |
| src/main/java/lk/apluskids/platform/profile/RequestProfileActionCode.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/profile/UpdateProfileRequest.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/profile/VerifyProfileActionRequest.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/role/RoleEntity.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/role/RoleRepository.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/security/ActiveAdministratorFilter.java | B nested only | New current-state authorization filter; UserRepository roles are eagerly fetched; no new schema. |
| src/main/java/lk/apluskids/platform/security/JwtTokenService.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/security/SecurityConfiguration.java | C different / F reconcile | Installs filter, public policy route, reviewed CORS; existing root authentication/public route list retained. |
| src/main/java/lk/apluskids/platform/sitecontent/PublishedSiteContentController.java | A root only | Root-only functionality retained unchanged |
| src/main/java/lk/apluskids/platform/sitecontent/PublishedSiteContentEntity.java | A root only | Root-only functionality retained unchanged |
| src/main/java/lk/apluskids/platform/sitecontent/PublishedSiteContentRepository.java | A root only | Root-only functionality retained unchanged |
| src/main/java/lk/apluskids/platform/specialevents/SpecialEventController.java | A root only | Root-only functionality retained unchanged |
| src/main/java/lk/apluskids/platform/specialevents/SpecialEventEntity.java | A root only | Root-only functionality retained unchanged |
| src/main/java/lk/apluskids/platform/specialevents/SpecialEventRepository.java | A root only | Root-only functionality retained unchanged |
| src/main/java/lk/apluskids/platform/specialevents/SpecialEventService.java | A root only | Root-only functionality retained unchanged |
| src/main/java/lk/apluskids/platform/specialevents/SpecialEventStorage.java | A root only | Root-only functionality retained unchanged |
| src/main/java/lk/apluskids/platform/user/AccountStatus.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/user/UserEntity.java | D identical | Identical; retained |
| src/main/java/lk/apluskids/platform/user/UserRepository.java | D identical | Identical; retained |
| src/main/resources/application.yml | C different / F reconcile | Canonical default port and multipart ceiling; local overrides unchanged. |
| src/main/resources/db/migration/V10__create_account_notifications.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V11__create_kids_champ.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V12__align_kids_champ_country_codes.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V13__complete_kids_champ_operations.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V14__create_kids_champ_claims_and_campaigns.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V15__record_kids_champ_whatsapp_consent.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V16__persist_kids_champ_preview_status.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V17__create_ignored_guest_matches.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V18__persist_active_zip_target.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V19__close_pre_delivery_whatsapp_queue.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V1__create_users_roles_and_user_roles.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V20__create_whatsapp_configuration.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V21__persist_kids_champ_batch_edited_status.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V22__persist_whatsapp_template_delivery.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V23__add_kids_champ_telecast_completion.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V24__soft_delete_kids_champ_guest_contacts.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V25__add_kids_champ_batch_bin.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V26__complete_whatsapp_messaging.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V27__align_zip_retention_with_settings.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V28__allow_admin_defined_zip_batch_size.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V29__snapshot_zip_retention_and_queue_eligibility.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V2__seed_system_roles.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V30__protect_zip_batch_mutations.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V31__track_retryable_zip_cleanup.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V32__snapshot_zip_warning_period.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V33__realign_active_zip_expiry_to_snapshot.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V34__normalize_kids_champ_upload_file_types.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V35__separate_guest_children_and_audit_participant_merges.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V36__align_whatsapp_preferences_with_guest_children.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V37__create_administrator_memberships.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V38__protect_administrator_invitation_verification.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V39__add_removed_administrator_lifecycle.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V3__create_child_profiles.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V40__create_advertisement_management.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V41__add_advertisement_daily_metrics.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V42__create_account_deletion_confirmations.sql | A root only | Root-only functionality retained unchanged |
| src/main/resources/db/migration/V43__create_special_events.sql | A root only | Root-only functionality retained unchanged |
| src/main/resources/db/migration/V44__create_published_site_content.sql | A root only | Root-only functionality retained unchanged |
| src/main/resources/db/migration/V45__confirm_profile_action_codes.sql | A root only | Root-only functionality retained unchanged |
| src/main/resources/db/migration/V46__create_password_reset_otp_confirmation.sql | A root only | Root-only functionality retained unchanged |
| src/main/resources/db/migration/V47__secure_whatsapp_webhook_configuration.sql | A root only | Root-only functionality retained unchanged |
| src/main/resources/db/migration/V4__create_refresh_tokens.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V5__create_verification_and_password_reset_tokens.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V6__create_consent_and_security_events.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V7__align_country_code_column_type.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V8__align_token_hash_column_types.sql | D identical | Identical; retained |
| src/main/resources/db/migration/V9__create_profile_action_codes.sql | D identical | Identical; retained |
| src/test/java/lk/apluskids/platform/AplusKidsApiApplicationTests.java | D identical | Identical; retained |
| src/test/java/lk/apluskids/platform/adminmanagement/AdministratorManagementRulesTests.java | B nested only | Retained; legacy/nested integration suite NOT RUN (section G) |
| src/test/java/lk/apluskids/platform/advertisement/AdvertisementManagementTests.java | B nested only | Retained; legacy/nested integration suite NOT RUN (section G) |
| src/test/java/lk/apluskids/platform/advertisement/AdvertisementServiceTests.java | A root only | Retained; legacy/nested integration suite NOT RUN (section G) |
| src/test/java/lk/apluskids/platform/auth/PasswordResetOtpTests.java | A root only | Focused root suite run |
| src/test/java/lk/apluskids/platform/common/DatabaseHealthControllerTests.java | B nested only | Retained; legacy/nested integration suite NOT RUN (section G) |
| src/test/java/lk/apluskids/platform/kidschamp/KidsChampBulkWorkflowTests.java | C different / F reconcile | Retained; legacy/nested integration suite NOT RUN (section G) |
| src/test/java/lk/apluskids/platform/kidschamp/KidsChampDemoDataVerificationTests.java | C different / F reconcile | Retained; legacy/nested integration suite NOT RUN (section G) |
| src/test/java/lk/apluskids/platform/kidschamp/KidsChampParticipantManagementTests.java | B nested only | Retained; legacy/nested integration suite NOT RUN (section G) |
| src/test/java/lk/apluskids/platform/kidschamp/KidsChampParticipantPerformanceTests.java | B nested only | Retained; legacy/nested integration suite NOT RUN (section G) |
| src/test/java/lk/apluskids/platform/kidschamp/KidsChampWhatsAppIntegrationTests.java | C different / F reconcile | Retained; legacy/nested integration suite NOT RUN (section G) |
| src/test/java/lk/apluskids/platform/kidschamp/KidsChampWhatsAppMessagingTests.java | A root only | Focused root suite run |
| src/test/java/lk/apluskids/platform/kidschamp/KidsChampZipLifecycleIntegrationTests.java | B nested only | Retained; legacy/nested integration suite NOT RUN (section G) |
| src/test/java/lk/apluskids/platform/kidschamp/KidsChampZipPageEndToEndTests.java | A root only | Retained; legacy/nested integration suite NOT RUN (section G) |
| src/test/java/lk/apluskids/platform/kidschamp/KidsChampZipQueueIntegrationTests.java | C different / F reconcile | Retained; legacy/nested integration suite NOT RUN (section G) |
| src/test/java/lk/apluskids/platform/kidschamp/KidsChampZipRulesTests.java | C different / F reconcile | Focused root suite run |
| src/test/java/lk/apluskids/platform/notification/AdminInvitationEmailListenerTests.java | B nested only | Retained; legacy/nested integration suite NOT RUN (section G) |
| src/test/java/lk/apluskids/platform/profile/ProfilePasswordChangeTests.java | A root only | Focused root suite run |
| src/test/java/lk/apluskids/platform/security/SecurityConfigurationCorsTests.java | B nested only | CORS imported and run |


Additional configuration/runtime comparison: root local YAML overrides are unique and private; nested has no top-level local override YAML. `.env.example` files were reviewed as templates, not imported into validation. Both POMs have the same dependencies. Root runtime storage initially contained 22 files totaling 34,505,171 bytes; nested held the unique 5,040-byte image above. These files remain unchanged. Generated `target` output is not source and was not copied into the canonical API.

## Appendix B. Frontend API contract matrix

All paths in the frontend column are relative to `aplus_kids_web/aplus_kids_web/src/`. Backend names reference canonical controller source. ?STATIC? confirms an implementation mapping, not executed browser behavior or exhaustive DTO compatibility. Request and response snippets are source-derived hints; for dynamic payloads the source location is authoritative. Authorization is summarized by route family; individual Super Admin checks remain in controllers/services.

| Frontend source | Method | Endpoint | Request data | Expected response / consumer | Canonical implementation | Authentication | Verification |
| --- | --- | --- | --- | --- | --- | --- | --- |
| app/layout.tsx:48 | GET | ${baseUrl}/api/v1/site-content/${key} | None | { payload?: string } | PublishedSiteContentController.java:15 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| components/admin/AccountManagementWorkspace.tsx:240 | GET | /api/v1/admin/account-management/overview | None | See typed consumer at source | AccountManagementAdminController.java:29 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/AccountManagementWorkspace.tsx:241 | GET | /api/v1/admin/account-management/accounts | None | See typed consumer at source | AccountManagementAdminController.java:37 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/AccountManagementWorkspace.tsx:244 | GET | /api/v1/admin/administrator-management | None | See typed consumer at source | AdministratorManagementController.java:19 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/AccountManagementWorkspace.tsx:245 | GET | /api/v1/admin/administrator-management/summary | None | See typed consumer at source | AdministratorManagementController.java:16 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/AccountManagementWorkspace.tsx:246 | GET | /api/v1/admin/kids-champ/admin-history | None | See typed consumer at source | KidsChampAdminController.java:64 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/AccountManagementWorkspace.tsx:322 | PATCH | /api/v1/admin/account-management/accounts/${guest?"guests/":""}${editing.id} | JSON.stringify(guest?{parentName:name,email,phoneE164:phone}:{...accountDraft,accountHolderName:name,email,phoneE164:phone}),notifyDataUpdated:false}) | See typed consumer at source | AccountManagementAdminController.java:49 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/AccountManagementWorkspace.tsx:331 | DELETE or POST (restore) | /api/v1/admin/account-management/accounts/${guest?"guests/":""}${account.id}${restore?"/restore":""} | reason for deletion; no body for restore | AccountResponse | AccountManagementAdminController.java:60, AccountManagementAdminController.java:69, AccountManagementAdminController.java:76, AccountManagementAdminController.java:77 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/AccountManagementWorkspace.tsx:352 | POST | /api/v1/admin/account-management/permanent-deletion/request | JSON.stringify(targets),notifyDataUpdated:false}) | sent | AccountManagementAdminController.java:79 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/AccountManagementWorkspace.tsx:364 | POST | /api/v1/admin/account-management/permanent-deletion/confirm | JSON.stringify({confirmationId:permanentDeletionConfirmation.confirmationId,code:permanentDeletionCode,confirmationPhrase:permanentDeletionPhrase}),notifyDataUpdated:false}) | See typed consumer at source | AccountManagementAdminController.java:87 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/AccountManagementWorkspace.tsx:389 | POST | /api/v1/admin/administrator-management/invitations | JSON.stringify({...inviteDraft,name,email,phone,reason:reasonText}),notifyDataUpdated:false}) | sent | AdministratorManagementController.java:25 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/AccountManagementWorkspace.tsx:432 | POST | /api/v1/admin/administrator-management/${pendingInvitation.id}/cancel | JSON.stringify({reason:changeEmail?"Invitation cancelled because the email address is being changed.":"Invitation cancelled before verification was completed."}),notifyDataUpdated: | completed | AdministratorManagementController.java:45 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/AccountManagementWorkspace.tsx:446 | PATCH | /api/v1/admin/administrator-management/${adminEditor.id} | JSON.stringify({name,phone}),notifyDataUpdated:false}) | unchanged | AdministratorManagementController.java:31 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/AccountManagementWorkspace.tsx:453 | type===role?PATCH:POST | /api/v1/admin/administrator-management/${path} | JSON.stringify(type==="role"?{role:nextRole,reason:actionReason}:{reason:actionReason}),notifyDataUpdated:false}) | retained | AdministratorManagementController.java:31 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/AccountManagementWorkspace.tsx:459 | POST | /api/v1/admin-invitations/resend | JSON.stringify({email:admin.email}),notifyDataUpdated:false}) | sent | AdministratorManagementController.java:61 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| components/admin/AdminShell.tsx:31 | GET | /api/v1/health | None | {message?:string;status?:string} | DatabaseHealthController.java:19 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| components/admin/AdminShell.tsx:39 | GET | /api/v1/admin/kids-champ/overview | None | See typed consumer at source | KidsChampAdminController.java:37 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/AdvertisementManagementWorkspace.tsx:360 | GET | /api/v1/admin/advertisements | None | Ad[] | AdvertisementController.java:6 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/AdvertisementManagementWorkspace.tsx:361 | GET | /api/v1/admin/advertisements/history | None | Ad[] | AdvertisementController.java:7 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/AdvertisementManagementWorkspace.tsx:396 | GET | /api/v1/admin/advertisements/analytics?${query.toString()} | None | AnalyticsResponse | AdvertisementController.java:8 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/AdvertisementManagementWorkspace.tsx:517 | existing ? PUT : POST | /api/v1/admin/advertisements/${existing.id} | JSON.stringify(payload), notifyDataUpdated: false, }, ) | Ad | AdvertisementController.java:6 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/AdvertisementManagementWorkspace.tsx:518 | existing ? PUT : POST | /api/v1/admin/advertisements | JSON.stringify(payload), notifyDataUpdated: false, }, ) | Ad | AdvertisementController.java:6 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/AdvertisementManagementWorkspace.tsx:539 | POST | /api/v1/admin/advertisements/${saved.id}/assets/${variant} | data, notifyDataUpdated: false }, ) | Ad | AdvertisementController.java:6 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/AdvertisementManagementWorkspace.tsx:551 | POST | /api/v1/admin/advertisements/${saved.id}/status | JSON.stringify({ status: "ACTIVE" }), notifyDataUpdated: false, }, ) | Ad | AdvertisementController.java:6 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/AdvertisementManagementWorkspace.tsx:678 | POST | /api/v1/admin/advertisements/${ad.id}/status | JSON.stringify({ status: next }), notifyDataUpdated: false, }, ) | Ad | AdvertisementController.java:6 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/AdvertisementManagementWorkspace.tsx:707 | DELETE | /api/v1/admin/advertisements/${deleteTarget.id} | None | { message?: string; } | AdvertisementController.java:6 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/AdvertisementManagementWorkspace.tsx:1137 | GET | ${resolveApiBaseUrl()}/api/v1/advertisements/${ad.id}/assets/desktop | None | See typed consumer at source | AdvertisementController.java:5 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:306 | GET | /api/v1/admin/kids-champ/participants | None | AdminParticipantResponse[] | KidsChampAdminController.java:31 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:326 | GET | /api/v1/admin/kids-champ/participant-merges | None | ParticipantMergeRecord[] | KidsChampAdminController.java:34 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:794 | GET | /api/v1/admin/kids-champ/growth | None | Array< | KidsChampAdminController.java:38 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:919 | GET | /api/v1/admin/kids-champ/submissions | None | AdminSubmissionResponse[] | KidsChampAdminController.java:21 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:920 | GET | /api/v1/admin/kids-champ/batches | None | AdminSubmissionResponse[] | KidsChampAdminController.java:81 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:921 | GET | /api/v1/admin/kids-champ/calendar/tasks | None | AdminSubmissionResponse[] | KidsChampAdminController.java:42 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:1358 | GET | /api/v1/admin/kids-champ/overview | None | Array< | KidsChampAdminController.java:37 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:1371 | GET | /api/v1/admin/kids-champ/activity | None | Array< | KidsChampAdminController.java:39 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:1379 | GET | /api/v1/admin/kids-champ/campaigns | None | CampaignQueueItem[] | KidsChampAdminController.java:47 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:1692 | GET | /api/v1/admin/kids-champ/submissions/${item.id}/photo | None | See typed consumer at source | KidsChampAdminController.java:68 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:1925 | GET | /api/v1/admin/kids-champ/overview | None | {pendingReviews:number;approved:number;totalSubmissions:number} | KidsChampAdminController.java:37 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:1961 | GET | /api/v1/admin/kids-champ/submissions/page?${params} | None | {message?:string;code?:string} | KidsChampAdminController.java:22 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:1997 | PATCH | /api/v1/admin/kids-champ/submissions/${updated.id} | JSON.stringify({ category: updated.category, }), }) | AdminSubmissionResponse | KidsChampAdminController.java:67 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:2009 | PATCH | /api/v1/admin/kids-champ/submissions/${updated.id}/review | JSON.stringify({ status, reason: updated.reviewStatus === "Rejected" ? "Rejected from the administrator review panel." : null }) }) | AdminSubmissionResponse | KidsChampAdminController.java:65 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:2132 | DELETE | /api/v1/admin/kids-champ/submissions/${id} | None | { message?: string } | KidsChampAdminController.java:74 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:2163 | DELETE | /api/v1/admin/kids-champ/submissions/permanent-all | None | {deletedSubmissions?:number;deletedBatches?:number;deletedAuditEntries?:number;message?:string} | KidsChampAdminController.java:74, KidsChampAdminController.java:75 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:2186 | POST | /api/v1/admin/kids-champ/submissions/approve | JSON.stringify({ submissionIds: ids }), }) | { approvedCount?: number; alreadyApprovedCount?: number; zipWarning?: string; message?: string } | KidsChampAdminController.java:66 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:2600 | GET | /api/v1/admin/kids-champ/whatsapp/templates | None | MetaWhatsAppTemplate[] | KidsChampAdminController.java:59 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:2667 | GET | /api/v1/admin/kids-champ/campaigns | None | CampaignQueueItem[] | KidsChampAdminController.java:47 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:2679 | GET | /api/v1/admin/kids-champ/campaigns/${selectedId}/recipients | None | QueuedDelivery[] | KidsChampAdminController.java:49 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:2690 | GET | /api/v1/admin/kids-champ/campaigns/${id}/recipients | None | QueuedDelivery[] | KidsChampAdminController.java:49 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:2693 | POST | /api/v1/admin/kids-champ/campaign-recipients/${action} | JSON.stringify({ recipientIds }) }) | Recipient action response; retry/resend dynamic action | KidsChampAdminController.java:51, KidsChampAdminController.java:52, KidsChampAdminController.java:53 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:2823 | POST | /api/v1/admin/kids-champ/campaigns | JSON.stringify({ channel: "WHATSAPP", messageTemplate: message, participantIds: targetRecipients.map((recipient) => recipient.participantId), templateId: selectedTemplate.id, templ | { id?: string; message?: string } | KidsChampAdminController.java:48 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:2846 | GET | /api/v1/admin/kids-champ/campaigns/${campaignId}/recipients | None | Array< | KidsChampAdminController.java:49 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:2862 | POST | /api/v1/admin/kids-champ/campaign-recipients/${action} | JSON.stringify({ recipientIds: ids }) }) | Recipient action response; retry/resend dynamic action | KidsChampAdminController.java:51, KidsChampAdminController.java:52, KidsChampAdminController.java:53 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:3419 | GET | /api/v1/admin/kids-champ/batches | None | AdminBatchResponse[] | KidsChampAdminController.java:81 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:3440 | GET | /api/v1/admin/kids-champ/batches/progress | None | { readyPhotos?: number; activeTargetSize?: number; nextTargetSize?: number } | KidsChampAdminController.java:82 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:3457 | GET | /api/v1/admin/kids-champ/submissions | None | AdminSubmissionResponse[] | KidsChampAdminController.java:21 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:3499 | POST | /api/v1/admin/kids-champ/batches/selected/split | JSON.stringify({ submissionIds: requestedIds, reason: "Created from the administrator ZIP selection." }), }) | See typed consumer at source | KidsChampAdminController.java:36 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:3544 | DELETE | /api/v1/admin/kids-champ/batches/${item.id} | None | See typed consumer at source | KidsChampAdminController.java:99 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:3552 | DELETE | /api/v1/admin/kids-champ/batches/bin | JSON.stringify({batchIds})}) | See typed consumer at source | KidsChampAdminController.java:99, KidsChampAdminController.java:100 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:3563 | POST | /api/v1/admin/kids-champ/batches/selected/split | JSON.stringify({submissionIds,reason:zipRecoveryReason.trim()})}) | See typed consumer at source | KidsChampAdminController.java:36 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:3581 | PATCH | /api/v1/admin/kids-champ/batches/${updated.id}/schedule | JSON.stringify({ telecastDate: updated.telecastDate, alternateTelecastDate: null }), }) | {message?:string} | KidsChampAdminController.java:96 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:3599 | POST | /api/v1/admin/kids-champ/batches/${item.id}/telecast-complete | None | {message?:string} | KidsChampAdminController.java:97 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:3620 | PATCH | /api/v1/admin/kids-champ/batches/${item.id}/edited | JSON.stringify({ edited: nextEdited }), }) | returned | KidsChampAdminController.java:98 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:3642 | GET | /api/v1/admin/kids-champ/batches/${item.id}/download | None | See typed consumer at source | KidsChampAdminController.java:83 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:4023 | POST | /api/v1/admin/kids-champ/campaigns | JSON.stringify({channel:"WHATSAPP",messageTemplate:template,participantIds:deliveries.map((item)=>item.reference),templateId:selectedTemplate.id,templateName:selectedTemplate.name, | See typed consumer at source | KidsChampAdminController.java:48 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:4350 | GET | /api/v1/admin/kids-champ/guests/duplicate-matches | None | DuplicateGuest[] | KidsChampAdminController.java:33 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:4354 | GET | /api/v1/admin/kids-champ/guests/duplicates | None | DuplicateGuest[] | KidsChampAdminController.java:24 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:4355 | GET | /api/v1/admin/kids-champ/guests/registered-matches | None | DuplicateGuest[] | KidsChampAdminController.java:25 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:4433 | POST | /api/v1/admin/kids-champ/guests/${registeredMatch ? "merge-registered" : "merge"} | JSON.stringify(registeredMatch ? { childId: targetId, guestId: sourceId, reason: mergeReason.trim(), matchingReasons: candidate.reasons } : { targetId, sourceId, reason: mergeReaso | ParticipantMergeResponse; merge action selected dynamically | KidsChampAdminController.java:26, KidsChampAdminController.java:27, KidsChampAdminController.java:28, KidsChampAdminController.java:29, KidsChampAdminController.java:30 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:4461 | POST | /api/v1/admin/kids-champ/guests/ignore-match | JSON.stringify({ firstId: candidate.firstId, secondId: candidate.secondId }), }) | See typed consumer at source | KidsChampAdminController.java:30 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:4475 | POST | /api/v1/admin/kids-champ/participant-merges/${undoMerge.id}/undo | JSON.stringify({ reason: undoReason.trim() }), }) | undone | KidsChampAdminController.java:35 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:5531 | PATCH | /api/v1/admin/kids-champ/participants/${draft.reference} | JSON.stringify({ name: draft.name.trim(), dateOfBirth: draft.dateOfBirth, hometown: draft.location.trim(), phone: draft.phone.trim() }), }) | null | KidsChampAdminController.java:32 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:6493 | GET | /api/v1/admin/kids-champ/calendar/tasks | None | Array< | KidsChampAdminController.java:42 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:6505 | GET | /api/v1/admin/kids-champ/submissions | None | AdminSubmissionResponse[] | KidsChampAdminController.java:21 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:6506 | GET | /api/v1/admin/kids-champ/batches | None | AdminSubmissionResponse[] | KidsChampAdminController.java:81 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:6524 | POST | /api/v1/admin/kids-champ/submissions/approve | JSON.stringify({ submissionIds: [item.id] }), }) | See typed consumer at source | KidsChampAdminController.java:66 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:6537 | GET | /api/v1/admin/kids-champ/submissions/${item.id}/photo | None | {id?:string;title?:string;details?:string;completedAt?:string;message?:string} | KidsChampAdminController.java:68 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:6548 | POST | /api/v1/admin/kids-champ/calendar/tasks | JSON.stringify({ date: taskDate, title: taskTitle.trim(), details: taskDetails.trim() \|\| null }) }) | {id?:string;title?:string;details?:string;completedAt?:string;message?:string} | KidsChampAdminController.java:43 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:6560 | PATCH | /api/v1/admin/kids-champ/calendar/tasks/${task.id} | JSON.stringify({ completed: !task.complete }) }) | See typed consumer at source | KidsChampAdminController.java:44 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:6569 | DELETE | /api/v1/admin/kids-champ/calendar/tasks/${task.id} | None | See typed consumer at source | KidsChampAdminController.java:46 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:6854 | GET | /api/v1/admin/account-management/overview | None | AccountManagementOverview | AccountManagementAdminController.java:29 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:6855 | GET | /api/v1/admin/account-management/accounts?${params} | None | ManagedKidsAccount[] | AccountManagementAdminController.java:37 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:6856 | GET | /api/v1/admin/account-management/administrators | None | ManagedAdministrator[] | No implementation | Admin/current state; some actions Super Admin | UNIMPLEMENTED legacy URL; unused workspace |
| components/admin/KidsChampAdmin.tsx:6856 | GET | /api/v1/admin/kids-champ/admin-history | None | AdminHistoryItem[] | KidsChampAdminController.java:64 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:6856 | GET | /api/v1/admin/kids-champ/whatsapp/config | None | WhatsAppAdminConfig | KidsChampAdminController.java:54 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:6857 | PUT | /api/v1/admin/kids-champ/whatsapp/config | JSON.stringify(draft)}) | See typed consumer at source | KidsChampAdminController.java:55 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:6858 | POST | /api/v1/admin/kids-champ/whatsapp/test | JSON.stringify({phone:testPhone})}) | WhatsAppConnectionResult | KidsChampAdminController.java:57 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:6859 | POST | /api/v1/admin/kids-champ/whatsapp/connection-test | None | WhatsAppConnectionResult | KidsChampAdminController.java:56 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:6860 | PATCH | /api/v1/admin/account-management/administrators/${administrator.id}/role | JSON.stringify({role:next})}) | ManagedAdministrator | No implementation | Admin/current state; some actions Super Admin | UNIMPLEMENTED legacy URL; unused workspace |
| components/admin/KidsChampAdmin.tsx:6862 | PATCH | /api/v1/admin/account-management/accounts/${guest?"guests/":""}${editingAccount.id} | JSON.stringify(guest?{parentName:accountDraft.accountHolderName,email:accountDraft.email,phoneE164:accountDraft.phoneE164}:accountDraft)}) | ManagedKidsAccount | AccountManagementAdminController.java:49 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:6863 | POST | /api/v1/admin/account-management/accounts/${guest?"guests/":""}${account.id}/restore | None | ManagedKidsAccount | AccountManagementAdminController.java:69 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:6864 | DELETE | /api/v1/admin/account-management/accounts/${guest?"guests/":""}${deleteDialog.id} | JSON.stringify({reason:deleteReason})}) | ManagedKidsAccount | AccountManagementAdminController.java:60 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:6938 | GET | /api/v1/admin/kids-champ/events | None | See typed consumer at source | KidsChampAdminController.java:20 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:7011 | GET | /api/v1/admin/kids-champ/settings | None | Workspace | KidsChampAdminController.java:40 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:7039 | PUT | /api/v1/admin/kids-champ/settings | JSON.stringify({ ...next, zipQueueCountPolicy }), notifyDataUpdated: false, }) | {message?:string} | KidsChampAdminController.java:41 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampAdmin.tsx:7176 | GET | /api/v1/admin/kids-champ/submissions/${submission.id}/photo | None | See typed consumer at source | KidsChampAdminController.java:68 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampWhatsAppMessaging.tsx:47 | GET | /api/v1/admin/kids-champ/campaigns | None | Campaign[] | KidsChampAdminController.java:47 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampWhatsAppMessaging.tsx:56 | GET | /api/v1/admin/kids-champ/campaigns/${campaignId}/recipients | None | Recipient[] | KidsChampAdminController.java:49 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampWhatsAppMessaging.tsx:66 | GET | /api/v1/admin/kids-champ/campaign-recipients/${selectedRecipientId}/events | None | DeliveryEvent[] | KidsChampAdminController.java:50 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampWhatsAppMessaging.tsx:82 | POST | /api/v1/admin/kids-champ/campaign-recipients/${action} | JSON.stringify({ recipientIds: ids }) }) | Recipient action response; retry/resend dynamic action | KidsChampAdminController.java:51, KidsChampAdminController.java:52, KidsChampAdminController.java:53 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampWhatsAppMessaging.tsx:138 | GET | /api/v1/admin/kids-champ/whatsapp/templates | None | Template[] | KidsChampAdminController.java:59 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampWhatsAppMessaging.tsx:139 | GET | /api/v1/admin/kids-champ/participants | None | Template[] | KidsChampAdminController.java:31 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampWhatsAppMessaging.tsx:140 | GET | /api/v1/admin/kids-champ/whatsapp/readiness | None | Template[] | KidsChampAdminController.java:58 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampWhatsAppMessaging.tsx:191 | POST | /api/v1/admin/kids-champ/campaigns | JSON.stringify({ channel: "WHATSAPP", templateId: selectedTemplate.id, participantIds: [...selected], templateParameters: parameters, name: campaignName.trim() \|\| "Kids Champ Whats | { id?: string; recipientCount?: number; message?: string } | KidsChampAdminController.java:48 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampWhatsAppMessaging.tsx:224 | GET | /api/v1/admin/kids-champ/whatsapp/templates | None | Template[] | KidsChampAdminController.java:59 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampWhatsAppMessaging.tsx:227 | POST | /api/v1/admin/kids-champ/whatsapp/templates/sync | None | Template[] | KidsChampAdminController.java:60 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampWhatsAppMessaging.tsx:228 | PATCH | /api/v1/admin/kids-champ/whatsapp/templates/${item.id} | JSON.stringify({ disabled: !item.disabled }) }) | Template | KidsChampAdminController.java:61 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/KidsChampWhatsAppMessaging.tsx:235 | PATCH | /api/v1/admin/kids-champ/whatsapp/preferences/${participantId} | JSON.stringify({ status: value, reason: reason.trim() \|\| null }) }) | { status?: string; message?: string } | KidsChampAdminController.java:63 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/MinimalAdvertisementManagementWorkspace.tsx:27 | GET | ${resolveApiBaseUrl()}/api/v1/advertisements/${ad.id}/assets/desktop | None | See typed consumer at source | AdvertisementController.java:5 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| components/admin/MinimalAdvertisementManagementWorkspace.tsx:34 | GET | /api/v1/admin/advertisements | None | See typed consumer at source | AdvertisementController.java:6 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/MinimalAdvertisementManagementWorkspace.tsx:38 | original ? PUT : POST | /api/v1/admin/advertisements/${original.id} | JSON.stringify(payload), notifyDataUpdated: false }) | See typed consumer at source | AdvertisementController.java:6 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/MinimalAdvertisementManagementWorkspace.tsx:38 | original ? PUT : POST | /api/v1/admin/advertisements | JSON.stringify(payload), notifyDataUpdated: false }) | See typed consumer at source | AdvertisementController.java:6 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/MinimalAdvertisementManagementWorkspace.tsx:38 | POST | /api/v1/admin/advertisements/${saved.id}/assets/desktop | data, notifyDataUpdated: false }) | See typed consumer at source | AdvertisementController.java:6 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/MinimalAdvertisementManagementWorkspace.tsx:38 | POST | /api/v1/admin/advertisements/${saved.id}/status | JSON.stringify({ status: "ACTIVE" }), notifyDataUpdated: false }) | See typed consumer at source | AdvertisementController.java:6 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/MinimalAdvertisementManagementWorkspace.tsx:39 | POST | /api/v1/admin/advertisements/${ad.id}/status | JSON.stringify({ status: next }), notifyDataUpdated: false }) | See typed consumer at source | AdvertisementController.java:6 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/MinimalAdvertisementManagementWorkspace.tsx:40 | DELETE | /api/v1/admin/advertisements/${ad.id} | None | See typed consumer at source | AdvertisementController.java:6 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/SpecialEventsAdmin.tsx:36 | GET | /api/v1/admin/special-events | None | See typed consumer at source | SpecialEventController.java:19 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/SpecialEventsAdmin.tsx:42 | editing ? PUT : POST | /api/v1/admin/special-events/${editing.id} | JSON.stringify(payload), notifyDataUpdated: false }) | See typed consumer at source | SpecialEventController.java:21, SpecialEventController.java:23 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/SpecialEventsAdmin.tsx:42 | editing ? PUT : POST | /api/v1/admin/special-events | JSON.stringify(payload), notifyDataUpdated: false }) | See typed consumer at source | SpecialEventController.java:19, SpecialEventController.java:20 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/SpecialEventsAdmin.tsx:42 | POST | /api/v1/admin/special-events/${saved.id}/cover | data, notifyDataUpdated: false }) | See typed consumer at source | SpecialEventController.java:22 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/SpecialEventsAdmin.tsx:43 | DELETE | /api/v1/admin/special-events/${event.id} | None | See typed consumer at source | SpecialEventController.java:23 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/useAdminStorage.ts:47 | PUT | /api/v1/admin/site-content/${published} | JSON.stringify({ payload: value }), notifyDataUpdated: false }) | T | PublishedSiteContentController.java:17 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/useAdminStorage.ts:92 | GET | ${resolveApiBaseUrl()}/api/v1/site-content/${publishedKey} | None | { payload?: string } | PublishedSiteContentController.java:15 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| components/admin/WhatsAppAdminSettingsPanel.tsx:65 | GET | /api/v1/admin/kids-champ/whatsapp/config | None | WhatsAppAdminConfig | KidsChampAdminController.java:54 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/WhatsAppAdminSettingsPanel.tsx:66 | GET | /api/v1/admin/kids-champ/whatsapp/templates | None | WhatsAppAdminConfig | KidsChampAdminController.java:59 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/WhatsAppAdminSettingsPanel.tsx:109 | PUT | /api/v1/admin/kids-champ/whatsapp/config | JSON.stringify(draft), notifyDataUpdated: false }) | See typed consumer at source | KidsChampAdminController.java:55 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/WhatsAppAdminSettingsPanel.tsx:128 | POST | /api/v1/admin/kids-champ/whatsapp/connection-test | None | See typed consumer at source | KidsChampAdminController.java:56 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/admin/WhatsAppAdminSettingsPanel.tsx:145 | POST | /api/v1/admin/kids-champ/whatsapp/test | JSON.stringify({ phone: testPhone, templateId: selectedTemplate.id, templateParameters }), notifyDataUpdated: false, }) | { success?: boolean; message?: string; testedAt?: string } | KidsChampAdminController.java:57 | Admin/current state; some actions Super Admin | STATIC MAPPED; runtime coverage varies |
| components/Advertisements/AdvertisementBox.tsx:68 | GET | ${resolveApiBaseUrl()}/api/v1/advertisements/slots/${slot} | None | PublicAdvertisement[] | AdvertisementController.java:5 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| components/Advertisements/AdvertisementBox.tsx:101 | POST | ${resolveApiBaseUrl()}/api/v1/advertisements/${item.id}/impression | None | See typed consumer at source | AdvertisementController.java:5 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| components/auth/LoginPage.tsx:95 | POST | ${apiBaseUrl}/api/v1/auth/login | JSON.stringify({ login: form.get("login"), password: form.get("password"), rememberMe, }), }) | See typed consumer at source | AuthController.java:29 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| components/auth/LoginPage.tsx:154 | POST | ${apiBaseUrl}/api/v1/auth/forgot-password | JSON.stringify({ email: resetAddress }), }) | been | AuthController.java:59 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| components/auth/LoginPage.tsx:191 | POST | ${apiBaseUrl}/api/v1/auth/password-reset/verify | JSON.stringify({ email: resetAddress, code: resetCode }), }) | See typed consumer at source | AuthController.java:65 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| components/auth/LoginPage.tsx:232 | POST | ${apiBaseUrl}/api/v1/auth/password-reset/confirm | JSON.stringify({ email: resetAddress, code: resetCode, password: newPassword, confirmPassword }), }) | See typed consumer at source | AuthController.java:71 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| components/auth/RegisterPage.tsx:305 | POST | ${apiBaseUrl}/api/v1/auth/register | JSON.stringify({ accountHolderName: form.get("parentName"), email: form.get("email"), phone: form.get("phone"), password: form.get("password"), confirmPassword: form.get("confirmPa | See typed consumer at source | AuthController.java:83 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| components/auth/RegisterPage.tsx:367 | POST | ${apiBaseUrl}/api/v1/auth/verify-email | JSON.stringify({ email: registeredEmail, code: verificationCode }), }) | See typed consumer at source | AuthController.java:88 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| components/auth/RegisterPage.tsx:389 | POST | ${apiBaseUrl}/api/v1/auth/resend-verification | JSON.stringify({ email: registeredEmail }), }) | sent | AuthController.java:94 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| components/auth/ResetPasswordPage.tsx:28 | POST | ${apiBaseUrl}/api/v1/auth/reset-password | JSON.stringify({ token, password: form.get("password"), confirmPassword: form.get("confirmPassword") }), }) | been | AuthController.java:77 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| components/kidschamp/KidsChamp.tsx:63 | GET | /api/v1/kids-champ/upload-policy | None | Partial<UploadPolicy> | KidsChampController.java:20 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| components/kidschamp/KidsChamp.tsx:75 | GET | /api/v1/profile | None | Profile | ProfileController.java:35 | Authenticated user | STATIC MAPPED; runtime coverage varies |
| components/kidschamp/KidsChamp.tsx:90 | GET | /api/v1/kids-champ/events | None | See typed consumer at source | KidsChampController.java:18 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| components/kidschamp/KidsChamp.tsx:108 | GET | /api/v1/kids-champ/track/${encodeURIComponent(tracking.trim())} | None | File | KidsChampController.java:48 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| components/kidschamp/KidsChamp.tsx:140 | POST | /api/v1/kids-champ/submissions | form }) | Submission | KidsChampController.java:22 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| components/kidschamp/KidsChamp.tsx:152 | GET | /api/v1/kids-champ/track/${encodeURIComponent(tracking.trim())} | None | Submission | KidsChampController.java:48 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| components/profile/ProfileDashboard.tsx:55 | GET | /api/v1/kids-champ/my-submissions | None | ChampUpdate[] | KidsChampController.java:51 | Authenticated user | STATIC MAPPED; runtime coverage varies |
| components/profile/ProfileDashboard.tsx:61 | GET | /api/v1/kids-champ/claimable-history | None | ChampUpdate[] | KidsChampController.java:55 | Authenticated user | STATIC MAPPED; runtime coverage varies |
| components/profile/ProfileDashboard.tsx:69 | POST | /api/v1/kids-champ/claim-history | JSON.stringify({ guestId: history.id, childId: child.publicId }), }) | ChampUpdate[] | KidsChampController.java:56 | Authenticated user | STATIC MAPPED; runtime coverage varies |
| components/profile/ProfileDashboard.tsx:201 | PATCH | /api/v1/profile | JSON.stringify({ accountHolderName: name, phone }), }) | AccountProfile | ProfileController.java:40 | Authenticated user | STATIC MAPPED; runtime coverage varies |
| components/profile/ProfileDashboard.tsx:241 | childId ? PATCH : POST | /api/v1/profile/children/${childId} | JSON.stringify(payload) }, ) | ChildProfile | ProfileController.java:56, ProfileController.java:91 | Authenticated user | STATIC MAPPED; runtime coverage varies |
| components/profile/ProfileDashboard.tsx:241 | childId ? PATCH : POST | /api/v1/profile/children | JSON.stringify(payload) }, ) | ChildProfile | ProfileController.java:48 | Authenticated user | STATIC MAPPED; runtime coverage varies |
| components/profile/ProfileDashboard.tsx:260 | POST | /api/v1/profile/security-code | JSON.stringify({ purpose: "DELETE_CHILD" }), }) | See typed consumer at source | ProfileController.java:65 | Authenticated user | STATIC MAPPED; runtime coverage varies |
| components/profile/ProfileDashboard.tsx:277 | DELETE | /api/v1/profile/children/${childId} | JSON.stringify({ code: childDeleteCode }), }) | removed | ProfileController.java:91 | Authenticated user | STATIC MAPPED; runtime coverage varies |
| components/profile/ProfileDashboard.tsx:399 | GET | /api/v1/profile/notifications | None | AccountNotification[] | ProfileController.java:21 | Authenticated user | STATIC MAPPED; runtime coverage varies |
| components/profile/ProfileDashboard.tsx:416 | PATCH | /api/v1/profile/notifications/${notification.publicId}/read | None | See typed consumer at source | ProfileController.java:26 | Authenticated user | STATIC MAPPED; runtime coverage varies |
| components/profile/ProfileDashboard.tsx:511 | POST | /api/v1/profile/security-code | JSON.stringify({ purpose: "CHANGE_PASSWORD" }), }) | sent | ProfileController.java:65 | Authenticated user | STATIC MAPPED; runtime coverage varies |
| components/profile/ProfileDashboard.tsx:544 | POST | /api/v1/profile/password/security-code/verify | JSON.stringify({ code: passwordForm.code }), }) | See typed consumer at source | ProfileController.java:73 | Authenticated user | STATIC MAPPED; runtime coverage varies |
| components/profile/ProfileDashboard.tsx:586 | PATCH | /api/v1/profile/password | JSON.stringify(passwordForm), }) | See typed consumer at source | ProfileController.java:82 | Authenticated user | STATIC MAPPED; runtime coverage varies |
| components/profile/ProfileDashboard.tsx:656 | DELETE | /api/v1/profile | JSON.stringify({ password: deletePassword }), }) | See typed consumer at source | ProfileController.java:101 | Authenticated user | STATIC MAPPED; runtime coverage varies |
| components/profile/ProfileDashboard.tsx:794 | GET | /api/v1/profile | None | AccountProfile | ProfileController.java:35 | Authenticated user | STATIC MAPPED; runtime coverage varies |
| components/profile/ProfileDashboard.tsx:808 | GET | /api/v1/profile/notifications | None | AccountNotification[] | ProfileController.java:21 | Authenticated user | STATIC MAPPED; runtime coverage varies |
| components/specialEvents/SpecialEventsSection.tsx:22 | GET | ${resolveApiBaseUrl()}/api/v1/special-events | None | SpecialEvent[] | SpecialEventController.java:17 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| utils/auth.ts:55 | POST | ${API_BASE_URL}/api/v1/auth/login | JSON.stringify({ login, password, rememberMe }), }) | { message?: string } | AuthController.java:29 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| utils/auth.ts:76 | POST | ${API_BASE_URL}/api/v1/auth/forgot-password | JSON.stringify({ email }), }) | { message?: string } | AuthController.java:59 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| utils/auth.ts:122 | POST | /api/v1/auth/register | Payload passed to authAction; JSON body (see source) | Message response; registration payload defined in auth.ts | AuthController.java:83 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| utils/auth.ts:126 | POST | /api/v1/auth/verify-email | Payload passed to authAction; JSON body (see source) | Message response; registration payload defined in auth.ts | AuthController.java:88 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| utils/auth.ts:130 | POST | /api/v1/auth/resend-verification | Payload passed to authAction; JSON body (see source) | Message response; registration payload defined in auth.ts | AuthController.java:94 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| utils/auth.ts:134 | POST | /api/v1/admin-invitations/accept | Payload passed to authAction; JSON body (see source) | Message response; registration payload defined in auth.ts | AdministratorManagementController.java:54 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| utils/auth.ts:138 | POST | /api/v1/admin-invitations/validate | Payload passed to authAction; JSON body (see source) | Message response; registration payload defined in auth.ts | AdministratorManagementController.java:59 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| utils/auth.ts:142 | POST | /api/v1/admin-invitations/resend | Payload passed to authAction; JSON body (see source) | Message response; registration payload defined in auth.ts | AdministratorManagementController.java:61 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| utils/auth.ts:154 | POST | ${API_BASE_URL}/api/v1/auth/refresh | None | { accessToken: string } | AuthController.java:36 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| utils/auth.ts:229 | POST | ${API_BASE_URL}/api/v1/auth/logout | None | { accessToken: string } | AuthController.java:46 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |
| utils/auth.ts:239 | POST | ${API_BASE_URL}/api/v1/auth/login | JSON.stringify({ login, password, rememberMe: Boolean(window.localStorage.getItem("aplus-access-token")) }), }) | { accessToken: string } | AuthController.java:29 | Public or auth-flow policy | STATIC MAPPED; runtime coverage varies |

