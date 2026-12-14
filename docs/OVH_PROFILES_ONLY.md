# Production data: keep all children, clear old Kids Champ activity

The requested policy retains **every registered child, guest child, Kids Directory
profile, and contact record**. It removes old competition submissions/reviews,
ZIP batches, calendar tasks, competition audit records, message campaigns and
delivery history, and competition artwork/ZIP files. Account passwords, roles,
identity/merge mappings, communication preferences, birthday data, website
content/settings, and unrelated media are retained.

Guest identities live in `kids_champ_guest_contacts` and
`kids_champ_guest_participants`. These tables stay: deleting them would lose
children/contact details and alter directory source links.

## Continue the already-restored VPS

The original database restore passed its complete row-hash checks. Media
extraction completed; its subsequent verification failed because the Windows
checksum file used CRLF line endings. The new script accepts both LF and CRLF.

1. In VPS Manager Files, open:

   ```text
   /home/ubuntu/aplus-upload/aplus-kids-ovh-20261120-final/deploy/ovh
   ```

2. Upload only this new file from the Windows release folder:

   ```text
   E:\Website\wwb\APLUS_OVH_RELEASES\start-profiles-only.sh
   ```

3. In the SSH Terminal, run:

   ```bash
   cd /home/ubuntu/aplus-upload/aplus-kids-ovh-20261120-final
   sudo bash deploy/ovh/start-profiles-only.sh
   ```

The script requires the API to be stopped and background jobs paused. It checks
the existing media checksums, makes a full database/media/settings backup under
`/var/backups/apluskids/before-profiles-only-*`, and validates the backup formats.
Then a single PostgreSQL transaction clears only the seven reviewed history
tables. It uses no `CASCADE`, resets only the active-ZIP state, and removes only
Kids Champ media-cleanup jobs. Directory DELETE triggers are avoided so identity
versions/contact details are retained exactly.

Every other table's row count and row fingerprint is checked inside the same
transaction. Any unexpected change raises an error and rolls back the cleanup.
The script prints retained profile counts and cleared history counts, removes
the backed-up competition files from the guarded `/app/data/kids-champ` directory,
checks unrelated media, and starts/checks the private application services.

The transaction writes a one-time conversion marker after committing. If a later
step fails, resume that remaining step with operator review; rerunning cleanup
against newly collected competition records is refused. Keep the printed backup
directory and receipt. The original Windows database and original full backups
are preserved.

The snapshot used in local tests retained 6 accounts, 4 account-linked child
profiles, 909 guest child profiles, 3 guest contacts, 130,199 directory profiles,
94,659 directory phone/email methods, and 129,286 imported child records. Directory
records can overlap in identity; these are record counts, not a claim of unique
children. Tests also confirmed that all other unrelated rows remained identical.

## Finish the proxy after the data cleanup

If the cleanup receipt confirms all profiles preserved and the API/frontend/DB
are healthy, but `curl 127.0.0.1:8080` fails and `docker port apluskids-nginx-1`
prints nothing, Nginx is attached only to the internal network. Docker publishes
ports through a network with a gateway. The proxy must join the internal network
and a normal network; the database stays internal-only.
[Docker maintainer explanation](https://github.com/moby/moby/discussions/53256).

The current Compose file includes this correction. For the existing original
release, upload `E:\Website\wwb\APLUS_OVH_RELEASES\fix_proxy_network.py` into its
`deploy/tools/` directory. From the extracted project root, run:

```bash
sudo python3 deploy/tools/fix_proxy_network.py --restart-and-check
```

This checks the original Compose checksum, saves the original config/manifest,
adds only Nginx's gateway network, and updates only that known checksum entry.
It recreates only Nginx with `--no-deps`, waits for the loopback HTTP endpoint,
and runs the private website checks. It completes the release/backup-directory
metadata after success. It performs no data import, cleanup, bootstrap, or image
rebuild. The host binding stays `127.0.0.1:8080`.

## New installation: profiles-only archive

For a fresh VPS, use the new private files:

```text
E:\Website\wwb\APLUS_OVH_RELEASES\aplus-kids-ovh-profiles-20261120.tar.gz
E:\Website\wwb\APLUS_OVH_RELEASES\aplus-kids-ovh-profiles-20261120.tar.gz.sha256
```

This new export already omits the seven history tables' data and every file in
the competition media directory. Their schema remains available for future
competitions. All identities and directory records are included. Other website
configuration and media are included. Generated checksum/control files use LF.

Upload to a private directory, then on an otherwise fresh Ubuntu host:

```bash
umask 077
cd /home/ubuntu/aplus-upload
sha256sum --check aplus-kids-ovh-profiles-20261120.tar.gz.sha256
tar -xzf aplus-kids-ovh-profiles-20261120.tar.gz
cd aplus-kids-ovh-profiles-20261120
sudo bash deploy/ovh/install-docker-ubuntu.sh
sudo bash deploy/ovh/install.sh
```

The first installer is for fresh installations. Use the continuation workflow
above for the VPS whose full database has already been restored. The prior
full-data archive remains a private recovery backup.

After the private application is healthy, continue with DNS and HTTPS as described
in `OVH_UPLOAD.md`. Ordinary future upgrades retain newly collected competition
records; the history cleanup is a prelaunch data choice, never an automatic app
startup or upgrade action.

## Prepare another profiles-only export locally

From the original Windows project, choose new output/validation folders:

```powershell
$releasePython = 'E:\Website\wwb\APLUS_OVH_RELEASES\tools-venv\Scripts\python.exe'
& $releasePython deploy/tools/prepare_release.py snapshot --profiles-only --output '..\APLUS_OVH_RELEASES\aplus-profiles-new' --domain aplustv.lk
& $releasePython deploy/tools/validate_snapshot.py --payload '..\APLUS_OVH_RELEASES\aplus-profiles-new' --work '..\APLUS_OVH_RELEASES\validation-profiles-new' --port 55444
& $releasePython deploy/tools/prepare_release.py assemble --output '..\APLUS_OVH_RELEASES\aplus-profiles-new'
```

The source database is read for export and briefly write-locked for capture; its
records and files are not cleared. The database dump excludes competition history
data, and the media archive excludes competition files.
