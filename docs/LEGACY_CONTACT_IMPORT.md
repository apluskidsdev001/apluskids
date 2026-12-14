# Legacy child and contact import

The import uses the existing `aplus_kids` PostgreSQL database. Imported contacts and child records are unregistered records, available in **Account Management → Imported contacts** at `/admin/account-management`. They do not create login credentials, consent, artwork submissions, or birthday orders.

## Stored data

- `legacy_contact_imports`: source filename, SHA-256, per-sheet totals and import history.
- `legacy_contact_import_rows`: every populated source row, including headers, notes and district summaries. Original cell values, types, number formats and formulas are retained as JSON. Source formulas are never executed.
- `imported_child_records`: contact rows consolidated only when their normalized source values match exactly, excluding spreadsheet sequence numbers. Extra note columns participate in matching. Different dates, ages, addresses and phone values remain separate records for review.
- `imported_contacts`: single phone numbers that could be normalized without guessing. Multiple numbers and malformed values remain in the child record's original phone field.

Full birth dates are accepted only when explicitly supplied and consistent with the birthday field. Excel dates formatted without a year contribute only a birthday day/month. Unknown or conflicting years remain NULL. Recorded ages retain their original values without an assumed reference year. Optional links to existing accounts, registered children and guest participants support later verified reconciliation; imports do not assume ownership from a matching phone number.

## Repeatable operator procedure

Use Java 21, Python 3.11+ and the installed PostgreSQL 18 tools. Commands below run from `aplus_kids_api/`. Supply paths appropriate to the machine. Private connection settings are read directly from `application-local.yml`, or from `DB_URL`, `DB_USERNAME`, and `DB_PASSWORD` when no config is supplied. Secrets are not passed on the command line.

```powershell
python tools\test_prepare_legacy_contacts.py
python tools\prepare_legacy_contacts.py 'C:\path\contacts.xlsx' --output data\legacy-contact-import\prepared
.\mvnw.cmd -q dependency:build-classpath '-Dmdep.outputFile=C:\private-temp\aplus-runtime-classpath.txt'
$runtimeClassPath = Get-Content -LiteralPath 'C:\private-temp\aplus-runtime-classpath.txt' -Raw
java --class-path $runtimeClassPath tools\LegacyContactsDatabase.java inspect --config application-local.yml
```

Review `manifest.json` in the prepared directory. It contains reconciliation totals and review issues. Create a new access-restricted backup directory outside the repository, then run:

```powershell
java --class-path $runtimeClassPath tools\LegacyContactsDatabase.java apply --config application-local.yml --prepared data\legacy-contact-import\prepared --migrations src\main\resources\db\migration --pg-bin 'C:\Program Files\PostgreSQL\18\bin' --backup 'E:\private-backups\new-contact-import'
```

The operator creates a complete database dump and copies the original workbook, restores the dump into a disposable database, applies normal Flyway migrations, imports and verifies every source cell and normalized field, and repeats the import to verify idempotency. Only after that rehearsal succeeds does it migrate and import the main database. The data import is one transaction. Existing users, child profiles, guest participants and submissions are checked before and after. Only its own uniquely named disposable database is removed. Existing backups are preserved.

The private backup directory receives `import-result.json`, `rehearsal.json`, the database dump, original workbook and preparation manifest. Prepared CSV files remain under the gitignored runtime `data/` directory. Keep both locations private. Normal API startup validates migration V54; it does not re-import the workbook. Restart the API and frontend normally to load the new administrator view.

## Completed import: 14 November 2026

The workbook `NEW  DATABASE .xlsx` was imported into the local application database `aplus_kids`. Flyway migration V54 was applied normally.

| Reconciled item | Count |
| --- | ---: |
| Sheets preserved | 14 |
| All populated source rows, including headers, notes and summaries | 165,661 |
| Original contact rows | 165,618 |
| Distinct imported records | 129,286 |
| Exact repeated contact rows retained in source history | 36,332 |
| Distinct normalized single phone numbers | 44,871 |
| Records with unknown or conflicting birth years left NULL | 81,339 |

Every source cell and normalized field was compared against preparation data before commit. A restore of the database backup and the complete import were tested in a disposable database; a second import verified idempotency. Existing user, registered child, guest contact, guest participant and Kids Champ submission counts were unchanged. The temporary database was removed after rehearsal.

The backup and private verification reports are at `E:\Website\wwb\POSTGRES_SAFE_BACKUP\legacy-contact-import-20261114-2a2fbfe4`. The workbook SHA-256 is `5b4fdb4f10997e66bb67fb043a8c424c888568300c01029bd451d55c63e33375`.
