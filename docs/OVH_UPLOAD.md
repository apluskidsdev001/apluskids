# Upload A+ Kids to OVH VPS3 (Ubuntu)

**Current production choice:** retain all child/account/guest/directory details
and omit old Kids Champ competition history. Follow
[OVH_PROFILES_ONLY.md](OVH_PROFILES_ONLY.md) for the already-restored VPS or the new
profiles-only archive. The full-snapshot examples below are retained for recovery
and general infrastructure instructions.

The private release archive contains the current application source, a PostgreSQL
18 custom-format dump, every available uploaded file, and runtime secrets. The
domain is configured as **aplustv.lk**. Read `RELEASE.json` for the precise snapshot
time and `docs/OVH_RELEASE_VALIDATION.json` for completed and outstanding checks.

The source database and existing local configuration are left unchanged. Database
writes are held briefly during capture. Later local edits are not synchronized to
an archive already created.

## What the installer does

1. Checks release checksums and refuses an existing A+ Kids installation or volume.
2. Installs private settings under `/etc/apluskids`, outside Docker build contexts.
3. Builds the Java 21 API and Node 22 standalone frontend images.
4. Starts PostgreSQL 18.6, creates an application role, and restores into an empty DB.
5. Verifies the count and complete row fingerprint of every source table.
6. Converts five legacy Windows ZIP paths to `/app/data/kids-champ/archives/...` in
   the restored copy. IDs, accounts, password hashes, and other data are retained.
7. Restores uploaded files, checks SHA-256 hashes, and sets ownership for UID 10001.
8. Starts the application behind the private `127.0.0.1:8080` proxy.

Background delivery, retention, and periodic cleanup are paused during rehearsal.
The one-time administrator bootstrap is never invoked for a migrated database.

## Existing missing media

At capture time, one database-linked original photo was already missing from
local storage. Available checkpoint folders did not contain it. Its database
record is preserved without replacement or deletion. The private
`migration/missing-media.json` identifies the reference. All five existing ZIPs
and six advertisement files are included. Empty Special Events and site media
directories are included too. Restoring an original photo later can resolve the
gap without recreating the account or record.

The release generates new independent production database and JWT credentials.
Passwords belonging to existing users are preserved in the database. An existing
WhatsApp encryption key is retained whenever encrypted settings exist; a new key
is generated when there is no encrypted configuration to migrate.

## 1. Upload the private archive

Use SSH/SFTP into a directory restricted to your server login. Replace
`SSH_USER` and `YOUR_VPS_IP` with the actual login and address; Ubuntu VPS images
often use `ubuntu`, but use your existing login. From PowerShell:

```powershell
ssh SSH_USER@YOUR_VPS_IP 'umask 077; mkdir -p ~/aplus-upload; chmod 700 ~/aplus-upload'
scp 'E:\Website\wwb\APLUS_OVH_RELEASES\aplus-kids-ovh-20261120-final.tar.gz' SSH_USER@YOUR_VPS_IP:~/aplus-upload/
scp 'E:\Website\wwb\APLUS_OVH_RELEASES\aplus-kids-ovh-20261120-final.tar.gz.sha256' SSH_USER@YOUR_VPS_IP:~/aplus-upload/
ssh SSH_USER@YOUR_VPS_IP
```

On the VPS:

```bash
umask 077
cd ~/aplus-upload
sha256sum --check aplus-kids-ovh-20261120-final.tar.gz.sha256
tar -xzf aplus-kids-ovh-20261120-final.tar.gz
cd aplus-kids-ovh-20261120-final
sudo bash deploy/ovh/install-docker-ubuntu.sh
sudo bash deploy/ovh/install.sh
```

The Docker installer uses Docker's Ubuntu apt repository. It retains an existing
Docker installation and stops if conflicting container packages need review.
It does not remove existing websites or change the firewall.

The application installer is intentionally first-install only. If any stage fails,
retain the logs and current volumes; correct the failure with operator review.
Do not rerun with volume deletion or import into a populated database. A restore
failure uses one PostgreSQL transaction. The original archive remains a recovery
copy. Container logs: `sudo docker compose --env-file /etc/apluskids/settings.env
-f deploy/compose.yml logs --tail 100 api` (run on one line).

### Recover an interrupted first database initialization

The original upload can extract the non-secret PostgreSQL initialization script
as mode `0700` because of `umask 077`. The database container runs under a different
UID, so the script needs mode `0755`. The current installer sets this mode before
starting PostgreSQL. Its health check now executes a query as the application
user, confirming both the application database and credentials are available.

If the PostgreSQL logs show it is ready but `aplus_kids` does not exist, the
first initializer did not complete. Keep the existing volume and uploaded
backup. For an already uploaded original release, transfer only the new
`recover-first-install.sh` into that release's `deploy/ovh/` directory. Run from
the extracted project root:

```bash
sudo bash deploy/ovh/recover-first-install.sh
```

This operator command fixes the script permissions, creates only a missing
application role/database, checks the current application password, and refuses
to import into an existing set of application tables or occupied media volume.
It restores the bundled snapshot transactionally, verifies data and media hashes,
relocates the ZIP paths, and starts the private services. Existing passwords are
preserved. Unexpected database ownership/role privileges stop recovery for review.
The recovery helper does not rebuild the images or remove any volumes. Original
release checksums continue to validate when only this new helper is added.

## 2. Configure domain DNS and enable HTTPS

On 20 November 2026, public DNS returned ClouDNS nameservers
`pns101.cloudns.net` through `pns104.cloudns.net`, and the A-record lookup returned
no address. Add the apex **A record** at the domain's currently authoritative DNS
provider, pointing to this VPS's public IPv4 address. An OVH zone takes effect
only after the domain delegates to OVH's assigned nameservers. If you choose to
move DNS to OVH, copy and review the complete existing zone before changing that
delegation, including mail records. If an AAAA record exists, it must point to working IPv6 on the same
VPS, or be removed deliberately if IPv6 is not used. Keep mail/MX/TXT records.
The included certificate covers `aplustv.lk`; `www.aplustv.lk` is not configured.

The LK Domain Registry portal's **Resource Record** option warns that it removes
the existing nameserver records. Saving that form would switch DNS hosting away
from ClouDNS. Prefer adding the website's A record in the existing ClouDNS zone.
Direct authoritative lookups on 20 November found existing email configuration:

| Name | Type | Value | MX priority |
| --- | --- | --- | --- |
| `aplustv.lk` | MX | `mail.mymailportal.lk` | 0 |
| `aplustv.lk` | TXT | `v=spf1 mx ~all` | — |
| `mail.aplustv.lk` | CNAME | `mail.mymailportal.lk` | — |

These queries are not a complete zone inventory; other subdomains or DKIM
selectors may exist. If changing DNS hosts, obtain and copy the complete zone
before submitting the nameserver change. Leave the current delegation in place
while access to ClouDNS or the complete zone is being established.

Allow inbound TCP 80/443 and optional UDP 443 in the VPS and OVH network firewall,
while retaining your current SSH access. No public PostgreSQL or API port is
needed. Confirm another site is not already using 80/443. The publish command
refuses an occupied web port rather than stopping another application.

Once DNS points to this VPS:

```bash
sudo bash deploy/ovh/publish.sh
```

Caddy obtains a publicly trusted certificate, redirects HTTP to HTTPS, and renews
the certificate automatically using its persistent volume. DNS and open ports
are required for issuance. The ACME contact is copied from your configured mail
sender; change `ACME_EMAIL` in `/etc/apluskids/settings.env` if necessary.
Only `https://aplustv.lk` is configured as the browser origin, and secure cookies
are enabled. Certificate issuance and public requests can only be verified on
the actual VPS after DNS is configured.

## 3. Verify and complete the cutover

```bash
sudo bash deploy/ovh/check.sh
```

Open `https://aplustv.lk` and verify an existing login, the administrator screens,
published pages, advertisements, ZIP downloads, and a new upload. Check email and
WhatsApp deliberately using your own test recipients. No provider message is sent
as part of release preparation.

The current local WhatsApp access token, phone ID, and business-account ID are
empty, and there is no saved encrypted configuration row. To use WhatsApp, supply
those values in the administrator settings or the external secret/settings files.
Once HTTPS works, configure Meta's callback as
`https://aplustv.lk/api/v1/webhooks/whatsapp` with matching verification/app secrets.
SMTP settings are present, but real email delivery still needs a server check.

Make the final export after local editing/submissions have stopped, or account
for any records created after the snapshot time. Stop the former API before
enabling jobs on the VPS so the two installations do not deliver the same queued
messages or process retention independently. Then enable scheduled jobs:

```bash
sudo bash deploy/ovh/publish.sh --enable-workers
sudo bash deploy/ovh/backup.sh
```

The backup script briefly stops the VPS API, captures database + media + private
settings consistently, and restarts the API even on failure. Backups default to
`/var/backups/apluskids`. Keep copies on another machine and periodically rehearse
restoring into separate empty storage. Retention/scheduling of backups is an
operator choice; the installer does not add a cron job.

## Make a newer local snapshot

From the original Windows project, use the prepared external Python environment:

```powershell
$releasePython = 'E:\Website\wwb\APLUS_OVH_RELEASES\tools-venv\Scripts\python.exe'
& $releasePython deploy/tools/prepare_release.py snapshot --output '..\APLUS_OVH_RELEASES\aplus-kids-new' --domain aplustv.lk
& $releasePython deploy/tools/validate_snapshot.py --payload '..\APLUS_OVH_RELEASES\aplus-kids-new' --work '..\APLUS_OVH_RELEASES\validation-new' --port 55441
& $releasePython deploy/tools/prepare_release.py assemble --output '..\APLUS_OVH_RELEASES\aplus-kids-new'
```

Use a new output directory for each snapshot/validation. The Python requirements
are pinned in `deploy/tools/requirements-release.txt`. The restore test starts its
own loopback-only PostgreSQL cluster with a random password, uses an application
role, runs the selected tests, compares all table fingerprints, and stops the
cluster afterward. It never uses the live database connection.

## Later application updates

Back up first, retain the previous code/images, and use the same Compose project
name and volumes. Build and recreate the application services with the existing
external settings. Never reimport the initial dump for an ordinary update and
never use `docker compose down -v`, Flyway clean/repair/baseline, or bootstrap as
an upgrade step. Preserve the WhatsApp encryption key across updates; it is
explicitly supplied even when the previous installation derived it from JWT.

References: [Docker on Ubuntu](https://docs.docker.com/engine/install/ubuntu/),
[Compose secrets](https://docs.docker.com/compose/how-tos/use-secrets/),
[PostgreSQL restore](https://www.postgresql.org/docs/18/app-pgrestore.html), and
[Caddy automatic HTTPS](https://caddyserver.com/docs/automatic-https).
