# Children and contacts directory

Implemented 14 November 2026. Local entry point: `/admin/account-management?directory=1`.

## Using the directory

Account Management → **Children & contacts** has Records, Duplicates, Map & charts, Approvals, and Location review. It starts with imported records; change Record source to include registered children, guest participants or persisted Birthday requests.

- Search, source, status, sheet, import year, current age, recorded age, birth year/range, birthday window, country, province, district, hometown, location quality, activity type/date/count filters run on PostgreSQL. Lists, selections, duplicate groups and analytics share these filters. Saved views can be loaded, removed, or shared through an administrator-only link containing an opaque view ID.
- Open a record to edit it and see original source values, linked activity and the change history. Imported working corrections preserve the workbook baseline. Corrections to linked registered/guest profiles require approval. Changing a directory contact method does not change login credentials or mark it verified.
- Select a page, individual records, or all matching records across pages. Requests freeze IDs and versions; selections expire after one hour and pending approvals after seven days. The queue shows progress, conflicts and outcomes. Archive and restore are reversible directory actions. Account removal/deletion is a separate action for linked accounts.
- A different verified Super Admin or designated data approver must approve changes requiring review. A Super Admin can designate existing active administrators in Approvals. Permanent account deletion additionally requires a different Super Admin, the existing email confirmation code and the confirmation phrase. Old immediate account-deletion and programme merge routes cannot bypass this policy. No real removal or merge was executed during rollout.
- Shared-value groups cover phone, email, name, full birthday, birthday day/month, year, recorded age, address, hometown, district, province and country. Identity candidates require stronger combined evidence. Compare 2–10 records, choose the survivor/field values, explain the decision and submit for approval. All contact methods and source links are retained. Approved undo is available when later changes do not prevent a safe reversal. Login accounts and consent are not transferred.
- Province/district maps show directory records with a ranked table, shares and click-to-filter. Charts cover current age, birthdays, sources, hometowns, location coverage and real activity. Unknown and outside-Sri-Lanka counts remain visible. These are stored audience records, not unique visitors or automatically deduplicated people.
- Birthday submissions now persist receipt IDs, booking dates, consent and private images. They appear as actual linked activity. Administrators can open the request and download its images from the record's Activity tab.

## Location coverage and date rules

The pinned [DCS administrative workbook](https://www.statistics.gov.lk/qlink/AdminDivCode) supplies 9 provinces, 25 districts, 340 DS divisions and 14,008 GN divisions. Composite keys preserve parent context. The seed SHA-256 is `c4d40c4478b306eebaba4aba3a0bf9be30d5f589d4d05440040be14524f363e0`.

Exact district names derive provinces. A unique catalogue hometown can resolve within an explicitly supplied province. Place pickers show the district/province and distinguish GN/DS areas. Staff can propose localities and spelling aliases with supporting evidence; an independent approver accepts them. A postal-place crosswalk and comprehensive verified multilingual aliases are not included yet. The catalogue does not claim to recognize every informal town name or misspelling.

The initial import has 56,763 records with exact district/province resolution. The 1,409 Monaragala spellings and 2,988 plausible misplaced-district rows are review candidates, not automatic corrections. Phone-like, ambiguous and missing districts stay outside resolved geography totals until reviewed. No private addresses are sent to geocoding services.

Birth years stay unknown unless a full date was explicitly supplied. Current age uses the Asia/Colombo date; recorded age retains its original meaning without inventing a reference year. Birthday windows span December/January. Leap-day birthdays are observed on 28 February in non-leap years for window matching, without changing the stored date.

Public map geometry is locally served, represents 2017 boundaries, and is adapted under ODbL 1.0. See `aplus_kids_web/public/maps/README.md` for pinned sources, hashes and attribution.

## Data and operational design

Flyway V55–V60 add the working directory, source links, location catalogue, revision history, frozen approvals/selections, merge events, erasure tombstones, Birthday persistence, indexes and source/activity synchronization. Existing authentication and programme tables remain the source of account ownership. Directory edits do not replace original spreadsheet rows or fingerprints.

Bulk application uses transactional chunks of 250 with per-target outcomes. Changed versions are skipped; approval decisions reject stale snapshots. Workers resume approved jobs and do not reapply completed targets. Merge and undo are transactional. Erasure redacts linked source and working data and retained history, including merged predecessors; tombstones and importer checks prevent recreation from the same workbook fingerprint. Backup copies and the original workbook have independent retention: deletion from the live database does not erase them. Limit access and retire retained backup/workbook copies under the organization's retention policy; restoring an older backup requires reapplying later erasures before serving it.

Primary implementation: `aplus_kids_api/src/main/java/lk/apluskids/platform/directory`, `aplus_kids_web/src/components/admin/ChildrenContactsWorkspace.tsx`, and `aplus_kids_web/src/components/admin/directory`.

The previous planning document also discussed richer household/contact entities and separate unique-guardian metrics. This release provides source-account relationships, shared contact methods, record/source filters and activity counts. It does not claim a verified household graph or automatically consolidate authentication accounts.

## Validation and rollout

- 18 directory tests passed against an isolated restored PostgreSQL database, with transaction rollback. They cover filters/count reconciliation, partial birthdays and leap dates, edits/concurrency, frozen selection, independent approvals, stale requests, archive/restore, merge/undo, sibling separation, location repair, account deletion binding/redaction, Birthday persistence/media and actual authenticated HTTP access.
- A separate disposable-clone importer regression reconciled every original source row, preserved an edited working record and retained erasure redactions. No real email codes were sent; permanent-deletion integration used a mock on test fixtures.
- TypeScript checking, scoped ESLint and the Next.js production build passed (33 pages). The backend release JAR packaged successfully. Another 24 existing profile, password-reset, CORS and administrator-rule tests passed.
- The repository's broader legacy integration suite needs its dedicated `RECONCILIATION_DB_URL`, user and storage fixtures. An initial broad run had 68 environment errors and no assertion failures; it is not reported as a passing full suite.
- Browser visual QA remains unverified: computer-use stopped because it could not reliably determine Chrome's current URL. No alternate UI automation was used after that stop.

Backup/rehearsal directory: `E:\Website\wwb\POSTGRES_SAFE_BACKUP\directory-management-20261114-57a8d0c3`. `before-directory.dump` was restored for rehearsal. The operator also creates a fresh timestamped `before-release-*.dump` immediately before applying live migrations. `directory-applied.json` records before/after source counts.

Operator: `aplus_kids_api/tools/DirectoryDatabase.java` (`prepare`, `migrate-test`, `apply`, `verify`, `cleanup`). Credentials are read from private configuration and never included in reports. `DirectoryReimportCheck.java` always creates and drops its own disposable clone.

Live migrations V55–V60 applied successfully at 13:32 Asia/Colombo. Before/after counts match: users 6, child profiles 4, guest contacts 3, guest participants 909, submissions 13, imported records 129,286, retained source rows 165,661. The initial directory contains 130,199 records; 81,339 have unknown birth years. No source records were removed or merged.

Read-only queries against the live database passed: first imported page 206 ms, full filtered analytics 573 ms, 25,649 shared-phone groups 813 ms, first candidate page 1,039 ms. These are one local measurement, not a production performance guarantee.

Activation completed after the user restarted the local API on 14 November 2026. Post-restart checks confirmed:

- API health: HTTP 200.
- Public location catalogue: HTTP 200, with 9 provinces and 25 districts.
- Private directory metadata without credentials: HTTP 401, as required.
- Children & contacts page: HTTP 200.
- Local map asset: HTTP 200, with 9 province shapes and 25 district shapes.

The API listener changed from the previous process to the restarted release. Automatic approval review had rejected the earlier guarded stop/start command with **"blocked by policy"**; that command did not run, and the user completed the restart. No alternative process-control route was attempted.

For future local restarts, stop the existing API in its original terminal with Ctrl+C, then run these PowerShell commands in that terminal:

```powershell
Set-Location 'E:\Website\wwb\apluskids\aplus_kids_api'
$env:APLUS_LOCAL_CONFIG_IMPORT='optional:file:./application-local.yml,optional:file:./application-whatsapp.yml'
java -jar target/aplus-kids-api-0.0.1-SNAPSHOT.jar
```

Then refresh `/admin/account-management/?directory=1`. The new API passed full application-context HTTP tests on the restored test database. The post-restart smoke checks above verify the running local release; visual browser verification remains uncompleted as described above. The disposable rehearsal databases were removed after testing; their private backup and migration reports were retained.
