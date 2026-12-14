# Child and contact management implementation plan

Prepared: 14 November 2026. This is the original approved plan. See [implementation and verification](CONTACT_MANAGEMENT_IMPLEMENTATION.md) for delivered behaviour, catalogue coverage and operational status.

## 1. Outcome and scope

Expand Account Management into one directory for registered children, guest participants and imported contacts in the existing PostgreSQL database. Staff should be able to find records, correct data, see actual linked activity, request bulk removal, compare possible duplicates and approve merges. A Sri Lanka map and charts should show the geographical distribution of the selected audience.

Keep login accounts, guardian/contact details, child identities and activity records as distinct linked concepts. A shared phone number does not prove that two children are the same person. An imported contact is not a registered account or a programme submission.

Retain the current top-level navigation. Evolve **Imported contacts** into **Children & contacts**, with a source filter for Imported / Registered / Guest / All. Within this directory, use **Records**, **Duplicates**, **Map & charts**, **Approvals**, and **Location review**. Show each record's change history in its details drawer and link to the existing administrator history.

## 2. Findings that determine the implementation

The current imported-contact API and screen provide search, source-sheet and birthday-month filters and a review flag. They have no edit, lifecycle, location-catalogue or approval workflow. Existing family-account deletion has Super Admin email-code confirmation, and Kids Champ has its own merge/undo services; these do not yet cover the imported directory or separate requester/approver decisions. The Birthday screen currently keeps its submission flow in browser state rather than persisting requests to a backend.

The following is a read-only profile of the prepared import snapshot, not a claim that each imported record is a distinct person:

| Finding | Records |
| --- | ---: |
| Distinct imported records | 129,286 |
| Consistent full birth dates from the source | 47,947 |
| Birthday day/month available, birth year unknown | 80,700 |
| No usable structured birthday | 639 |
| District already matches an official district name | 56,763 |
| District uses the Monaragala spelling rather than the catalogue's Moneragala | 1,409 |
| District field contains a value matching a single phone-number format | 20,837 |
| Other unrecognized nonblank district values | 332 |
| District blank | 49,945 |

Of the 20,837 phone-like district values, 2,988 have a recognized district name in the field currently treated as the original phone column. This is evidence for row-layout repair candidates, not permission to swap every such row automatically. Other rows may contain a second phone number. Preserve all originals and inspect the complete source row when proposing a correction.

There are 25,649 shared normalized-phone groups containing 73,611 imported records. These groups include possible repeat records and families with multiple children. Merging all records that share a phone would be incorrect.

The existing 36,332 exact repeated source rows are already retained in import history. Finding additional possible duplicate identities is a separate feature.

## 3. Directory structure and data ownership

Introduce a working child directory above the existing sources:

- **Directory children:** stable UUID, editable name, full or partial birthday, location reference, lifecycle status, version and timestamps.
- **Directory contacts/contact methods:** guardian/contact relationships and multiple phone numbers or emails, with verification status and original values. A child may have more than one guardian; a contact may relate to multiple children.
- **Directory source links:** map a source's type and UUID to one directory child. Supported sources initially include imported records, registered child profiles and guest participants. Linking and unlinking are audited decisions.
- **Working revisions and audit events:** store who changed which fields, the reason, record versions and previous values under appropriate administrator access.

The import tables and fingerprints remain the baseline for provenance and repeat-import checks. Staff edits update the working directory and its revisions; they do not overwrite the original import or change its fingerprint. The current importer verifies normalized source values during a repeat run, so editing those baseline fields directly would break that verification. Directory queries must read the current working profile while exposing source differences in a drawer.

Initially create one directory entry per source record. Combine entries only through approved identity linking or merging. Keep counts labelled **records** until the relevant identities have been reconciled; report registered children and confirmed linked children separately.

Registered login names, email ownership, passwords, administrator roles and tokens stay under the existing authentication services. A contact merge must not silently merge user accounts or bypass contact verification. Administrative corrections to linked registered profiles need a reviewed application-service path so the directory and existing profile screens stay consistent.

## 4. Filters and record editing

All filter controls run on the server and share one filter definition across lists, totals, duplicate views and charts. Add saved views and a shareable filter URL without embedding personal details in the URL.

| Filter | Required behaviour |
| --- | --- |
| Current age | Exact age or range calculated only from full birth dates, using the Asia/Colombo as-of date. Include an Unknown option. |
| Recorded age | Separate filter for the original spreadsheet age. Parse valid numeric ages for filtering, retain the original text, and never assume the year in which it was recorded. |
| Birth year | Specific year/range and Unknown. Keep this separate from import year and activity year. |
| Birthday | Month/day, today, previous 7/30 days, next 7/30/90 days and a custom window. Partial birthdays participate without acquiring a guessed year. |
| Location | Country, province, district, hometown, optional DS/GN area, and unresolved/invalid location status. Options cascade through valid relationships. |
| Activity | Programme/type, last actual linked activity, activity date range, counts and No linked activity. |
| Source/status | Imported/Registered/Guest, import batch/sheet, active/archived/merged, missing fields, unresolved location and possible duplicates. |
| Search/sort | Name, all contact methods, address, location; birthday due next, name, activity date and recently updated. |

Birthday windows must work across December/January. Document and test a leap-day observation policy; use 28 February in non-leap years for birthday-window display, without rewriting the original birth date or using that observation date to invent an age.

An edit drawer shows the current fields, original source values and changed fields side by side. Permit partial birthdays with an explicit Unknown year control. Let staff correct the name, birthday, contact methods, address, country and location, with a reason and optimistic version checking. Place selection fills the known district/province automatically. A source-row correction is a proposed working-data change with a preview, not an edit of the archived source.

Use clear actions: **Edit**, **Request archive**, **Restore**, **Compare duplicates**, and **Request account deletion** where a real account is linked. Removing an imported record must not be presented as deleting an account that does not exist.

## 5. Sri Lankan hometown and province catalogue

### Sources and hierarchy

Use the [Department of Census and Statistics administrative codes](https://www.statistics.gov.lk/qlink/AdminDivCode) for the administrative hierarchy. The Excel download inspected for this plan has province, district, DS division, GN identifiers/names and local-authority fields. Its SHA-256 was `c4d40c4478b306eebaba4aba3a0bf9be30d5f589d4d05440040be14524f363e0`.

The administrative hierarchy is Country → Province → District → DS division → GN division. Some component codes repeat under different parents; store the full identifier or scoped composite key, not an unqualified district/DS code.

Use the official [Sri Lanka Post directory](https://www.slpost.gov.lk/wp-content/uploads/2022/11/POST-CODE-BOOK-.pdf) to supplement postal-place names and postcodes, and validate multilingual text against the original publication. Postal places, towns and GN divisions are not interchangeable. Keep postal associations and administrative crosswalks explicit rather than assuming that matching text or a postcode proves a town boundary.

Create separate catalogue entities for administrative areas, named localities, aliases, postal associations and source versions. Preserve Sinhala, Tamil and English spellings where verified. Multiple places can have the same name: search results must include district and province. Support reviewed additions and new aliases instead of promising that a static list will recognize every informal or misspelled hometown.

### District-to-province foundation

This verified hierarchy provides a useful first release even before every hometown is resolved:

| Province | Districts |
| --- | --- |
| Western | Colombo, Gampaha, Kalutara |
| Central | Kandy, Matale, Nuwara Eliya |
| Southern | Galle, Matara, Hambantota |
| Northern | Jaffna, Mannar, Vavuniya, Mullaitivu, Kilinochchi |
| Eastern | Batticaloa, Ampara, Trincomalee |
| North Western | Kurunegala, Puttalam |
| North Central | Anuradhapura, Polonnaruwa |
| Uva | Badulla, Moneragala |
| Sabaragamuwa | Ratnapura, Kegalle |

### Resolution and cleanup procedure

1. Resolve a recognized district to its province, marking the result **Derived from district** and retaining provenance. Do not require a hometown before enabling this province filter.
2. Review shared spelling aliases, starting with Monaragala → Moneragala. An approved alias can resolve repeat spellings consistently while keeping originals.
3. Detect invalid location values such as phone numbers and dates. Show complete source rows and proposed field mappings in Location review. Distinguish swapped fields from additional phone numbers. Apply a reviewed batch only to its frozen set of matching rows.
4. Resolve hometowns through exact locality/alias matches constrained by known district or postcode. Use address text to suggest candidates; nearby or fuzzy names alone do not establish a location.
5. Put ambiguous and unmatched cases in a queue with candidate places, match reasons and the original address. A staff correction can create a reviewed alias for future records.
6. Store resolution status, method, source version and reviewer. Unknown locations stay visible as Unknown rather than being assigned to Colombo or another default. A +94 phone prefix alone does not establish residential country.
7. Update registration, profile editing, Kids Champ entry and directory editing to use the same location search and cascading fields. Provide Other / Not found so new localities enter the review process.

Suggested statuses: Confirmed by staff, Derived from district, Suggested, Ambiguous, Invalid, and Unknown. Distinguish location resolution from verification of who actually lives at that address.

## 6. Approval, removal and bulk actions

Recommended policy:

| Action | Request/perform | Approval |
| --- | --- | --- |
| View, filter and map | Admin / Super Admin | Existing authenticated access |
| Edit ordinary unregistered-record fields | Admin / Super Admin, with reason/history | Direct audited edit; reviewed path for sensitive linked-profile corrections |
| Apply a batch data-layout repair | Admin / Super Admin requests | Designated data approver or Super Admin |
| Archive/remove records | Admin / Super Admin requests | Designated data approver or Super Admin |
| Merge or undo a merge | Admin / Super Admin requests | Designated data approver or Super Admin |
| Permanently delete a family account and its linked data | Admin / Super Admin requests | Super Admin, plus existing code-confirmation safeguards |

An approver must be different from the requester. Configure which administrators have the data-approval permission; do not silently bypass this rule when only one approver is available.

Approval states are Draft → Pending → Approved/Rejected → Applying → Applied, with Cancelled, Expired and Partially applied outcomes where applicable. Store the reason, chosen fields, exact target IDs, record versions, requester, approver and timestamps. Applying a request rechecks access, versions and dependencies. A change after review makes the affected decision stale and requires review again.

Selection supports individual rows, the current page and **all matching results across pages**. Show the exact selected count and selection scope. Changing filters must not silently change an existing request. The server freezes IDs/versions from the reviewed selection, rather than accepting a new filter at execution time. Large selections run as bounded background jobs with progress, explicit failures and safe retries; changed records require renewed review.

Approved ordinary removal archives records into a recoverable Trash view. Account deletion previews all affected guardians, children, activities and media; deleting one child must not silently delete siblings or their guardian account. Permanent erasure needs an explicit dependency plan that includes directory links, imported copies, revisions, source-cell personal data and retained backups. Normal source history is immutable for editing, but approved erasure must support redaction/tombstones and prevent a repeat workbook import from recreating removed rows. Retain suitable non-personal action metadata for audit.

The new approval service must also protect the existing immediate account-deletion and Kids Champ merge endpoints. Hiding buttons is insufficient: old routes must require the same approved decision or be replaced, so they cannot bypass the queue.

## 7. Duplicates, shared values and approved merging

Provide two views:

1. **Shared values:** choose phone, email, name, full birthday, day/month birthday, birth year, address, hometown, district, province, country, recorded age or another supported field. Show the repeated value, how many records contain it, and the matching records. Ignore blank values. Common ages and locations are useful groups but are not evidence of duplicate identity.
2. **Possible duplicate children/contacts:** prioritize explainable matches across imported, registered and guest sources. Show exactly which fields match, which differ, source references and linked activities.

Evidence examples:

| Evidence | Interpretation |
| --- | --- |
| Same child name, full birth date and contact number | Strong review candidate; approval still required |
| Similar name, same day/month and contact number; year unknown | Possible repeat; verify identity before merge |
| Same contact number with different child names | Possible family/siblings; offer related-contact linking |
| Same address or guardian contact | Possible household link, not proof of one child |
| Same name only, age only or district only | Shared-value group; insufficient for a merge recommendation |
| Different confirmed birth dates or conflicting account ownership | Resolve the conflict before merging |

Do not merge groups by transitive similarity: A resembling B and B resembling C does not establish one identity. Ignore/dismiss decisions should be recorded and invalidated when relevant data changes.

The comparison drawer highlights matching and conflicting values, linked accounts and activity counts. Staff choose the surviving directory identity and the preferred value for each field, explain the decision and submit it for approval. Execution updates links transactionally, retains source identities and their provenance, and prevents duplicate counting of the same activity. It must not transfer account ownership, permissions, consent or credentials from a phone match.

Store a merge event with before-state, moved links and the approved field decisions. Support approved undo where later changes make reversal safe; otherwise explain the dependency and require a reviewed correction. Verified authentication-account consolidation is a separate operation from merging child/contact records.

## 8. Sri Lanka map and charts

Build an administrator-only interactive shaded map, with Province / District switching, a count legend, hover/focus details and click-to-filter. Show a ranked list next to it, including region name, count and share of the selected audience. Include a keyboard-accessible table alternative.

The first map can use locally served simplified vector geometry rendered with React/SVG, avoiding a runtime map-service dependency. The [geoBoundaries Sri Lanka province metadata](https://www.geoboundaries.org/api/current/gbOpen/LKA/ADM1/) and [district metadata](https://www.geoboundaries.org/api/current/gbOpen/LKA/ADM2/) provide nine- and twenty-five-unit datasets. Their inspected files represent 2017 boundaries and identify an ODbL source licence; pin their versions, retain the stated attribution/licence and validate a crosswalk to current catalogue codes before use. Do not assume every gbOpen file has the same source licence. The official [Sri Lanka NSDI boundaries service](https://nsdi.gov.lk/boundaries) is an additional source to evaluate for newer geometry and its use terms.

Render aggregate region counts rather than individual home-address pins. An unresolved hometown can still contribute to a district map if its district is valid. Show Unknown location and Outside Sri Lanka totals alongside the map; reconcile them with the filtered total.

Provide explicit metric choices: imported records, registered children, confirmed linked children, guardian/contact records, and actual participants in the selected activity window. Do not label raw source rows or unresolved duplicate entries as distinct people. The map describes stored audience locations, not website-visitor traffic or acquisition channels.

Add charts for top provinces/districts/hometowns, birthday month, current-age bands with Unknown, source/registration status, location-resolution coverage and real activity over time. The same filters apply everywhere, and each chart can open its matching records.

## 9. Activity integration

Link existing Kids Champ submissions to directory children through approved source links and index the resulting activity projection. Record actual submission/participation timestamps. A guardian login can be shown as guardian activity but should not automatically mark every child as active.

Add a common activity projection with child reference, activity type, source ID, occurred-at timestamp and status. Deduplicate events by source/type/ID. Backfill only from persisted activity records.

Persist Birthday requests before using them in activity filters or graphs; the current browser-only flow cannot supply reliable historical activity. Import time, row-edit time and source age are separate metadata. Records without a linked event show **No linked activity**, which is not a claim that the person has never participated.

## 10. Technical implementation and rollout

Use additive migrations at the next available Flyway versions; do not edit already applied migrations.

Proposed modules: `locations`, `directory`, `dataapprovals`, `duplicatereview` and `directoryanalytics`. Reuse the existing administrator access checks, audit infrastructure, account-confirmation flow and relevant Kids Champ merge logic behind the new approval policy.

Core schema additions: location catalogue/aliases/source versions; working directory children, contacts and source links; revisions/lifecycle/version fields; approval requests with frozen targets; duplicate candidates and dismissals; merge events and link movements; actual activity projections; background-job status.

Core API groups:

- Directory records, filters, record detail/history and audited edits.
- Location search, hierarchy lookup, resolution proposals and reviewed batch corrections.
- Duplicate/shared-value groups, comparison, dismissal and merge requests.
- Approval request detail, decision, application, expiry and job progress.
- Filtered region aggregates, chart aggregates and linked activity timelines.

Use server-side pagination and aggregation. Index birthday components, full date, location IDs, normalized contact methods, lifecycle status and activity timestamps. Generate duplicate candidates from limited matching groups rather than comparing every record with every other record. PostgreSQL [pg_trgm](https://www.postgresql.org/docs/18/pgtrgm.html) can support indexed fuzzy names and contains searches; evaluate its behaviour on the actual Sinhala/Tamil/English corpus and keep normalization/aliases explicit.

| Release | Work and completion gate |
| --- | --- |
| 1. Foundations and data profile | Catalogue and source provenance, working/source separation, identity-link structure, invalid-field report, exact district/province resolution. Backfill tested on a restored copy. |
| 2. Filters and edits | Date/age distinction, location filters, source/status filters, record detail and edit history. Concurrent edits rejected safely. |
| 3. Approvals and bulk lifecycle | Request/approve/archive/restore, selection across pages, full account-deletion preview, old-route protection and safe job retries. No deletion or merge before approval. |
| 4. Duplicate review | Shared-value explorer, cross-source candidate matching, comparison, approved merging, dismissal and safe undo. Sibling/twin fixtures remain separate. |
| 5. Map and charts | Province/district map, top areas and demographic charts. Filtered counts reconcile with Unknown/Outside Sri Lanka and exclude archived/merged aliases appropriately. |
| 6. Complete activity coverage | Kids Champ projection, approved identity linking and persisted Birthday requests. Activity filters use actual events. |

Town coverage improves continuously through the catalogue review workflow; it does not need to block the first province/district map.

## 11. Acceptance checks

- A record with unknown birth year appears in birthday windows and Unknown-age results without acquiring a guessed year.
- Current age and recorded age never silently substitute for each other; test birthdays, leap years and year boundaries in Asia/Colombo.
- Exact district matches derive the correct province; invalid phone-like district values remain outside geographical totals until corrected.
- Same-name towns in different districts require context; Sinhala/Tamil/English aliases are verified and retain originals.
- A phone in a district column is reviewed as a field-layout or additional-contact issue rather than treated as a place.
- Siblings sharing a number, twins sharing a birth date and unrelated children sharing a name do not merge automatically.
- Dismissed duplicate suggestions do not return unchanged, and a changed record invalidates stale review decisions.
- An unapproved, expired, self-approved or stale delete/merge request cannot execute through any endpoint. Test old Kids Champ/account routes as well as new ones.
- All-matching selection spans pages while preserving the approved IDs, versions and total; failures and retries do not act twice.
- Approved merge/undo preserves source references and linked activity without transferring login privileges or consent.
- Re-import after a staff edit preserves the edit and still reconciles the original baseline; approved-erasure tombstones prevent unintended recreation.
- Map and chart totals match the same filtered directory query, with explicit units and Unknown-location counts.
- Non-admin users cannot query private records, map aggregates, duplicate evidence or change history.
- Rehearse migrations and correction jobs on a restored backup, verify existing authentication and programme workflows, then deploy in releases with measured query performance.

## 12. Code areas to extend

- `aplus_kids_api/src/main/java/lk/apluskids/platform/importedcontacts/ImportedContactsAdminController.java`
- `aplus_kids_web/src/components/admin/ImportedContactsWorkspace.tsx`
- `aplus_kids_web/src/components/admin/AccountManagementWorkspace.tsx`
- `aplus_kids_api/src/main/java/lk/apluskids/platform/adminmanagement/AccountPermanentDeletionService.java`
- `aplus_kids_api/src/main/java/lk/apluskids/platform/kidschamp/KidsChampAdminService.java`
- `aplus_kids_api/tools/prepare_legacy_contacts.py` and `tools/LegacyContactsDatabase.java`
- Registration/profile location inputs and the Birthday submission frontend/backend integration.

Implementation starts with source/working separation and location quality, so later edits, merges, approvals and maps use consistent records without damaging the preserved import.
