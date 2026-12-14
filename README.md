cd E:\Website\wwb\apluskids\aplus_kids_api
$env:APLUS_LOCAL_CONFIG_IMPORT="optional:file:./application-local.yml,optional:file:./application-whatsapp.yml"
.\mvnw.cmd spring-boot:run


# .\mvnw.cmd spring-boot:run
# A+ Kids TV

For the new Watch page, YouTube channel imports, encrypted API-key setup and non-destructive deployment steps, see [YouTube Integration](docs/YOUTUBE_INTEGRATION.md).

The current OVH deployment keeps all child/account/guest/directory profiles and
clears old Kids Champ competition history. Use [the profiles-only deployment guide](docs/OVH_PROFILES_ONLY.md).

For **OVH VPS3 / Ubuntu with existing database data**, use [the upload guide](docs/OVH_UPLOAD.md).
It documents the private release archive, verified restore, media relocation,
HTTPS, and cutover. The older preparation report below is historical; consult
`docs/OVH_RELEASE_VALIDATION.json` for the new release's actual validation status.

The canonical backend is `aplus_kids_api/`; the Next.js application is directly in `aplus_kids_web/`. See [the final preparation report](docs/A_PLUS_FINAL_PROJECT_PREPARATION_REPORT.md) for evidence, recovery paths, and remaining deployment checks.

Requirements: Java 21, Node.js 22, PostgreSQL 18. Maven is provided by the wrapper. Docker Compose is optional for a new installation; its configuration is prepared but has not been container-tested on this computer.

## Existing local development

Start your existing PostgreSQL 18 service using Windows Services (or your existing pg_ctl/service procedure). Do not initialize a second cluster over its data directory. Keep the existing database and private local YAML configuration. The application listens on 8081; the frontend on 3000.

Run these in separate PowerShell terminals:

```powershell
cd E:\Website\wwb\apluskids\aplus_kids_api
$env:APLUS_LOCAL_CONFIG_IMPORT="optional:file:./application-local.yml,optional:file:./application-whatsapp.yml"
.\mvnw.cmd spring-boot:run
```

```powershell
cd E:\Website\wwb\apluskids\aplus_kids_web
npm ci
npm run dev
```

`npm ci` is needed when installing dependencies or when the lockfile changes; stop the dev server before replacing dependencies. Open http://localhost:3000. Release preparation does not restart the existing local servers; normal backend startup validates the schema and applies only pending migrations after your backup check.

Supply `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET`, `FRONTEND_ORIGIN`, and mail settings through private configuration or environment. Existing `application-local.yml` and `application-whatsapp.yml` were preserved. Local secret imports now require the explicit `APLUS_LOCAL_CONFIG_IMPORT` opt-in shown above; normal deployments do not import them. Their secrets are not included in Docker images. Local YAML imports can override environment-backed defaults: use `SPRING_CONFIG_IMPORT` set to an empty value when deliberately using environment-only configuration. Never use the test-only JWT key for a real installation.

The browser uses localhost:8081 for local development. Container builds use same-origin `/api/`; server-side Next.js requests use `API_INTERNAL_URL=http://api:8081`. `COOKIE_SECURE=false` is only for local HTTP; HTTPS deployment uses true.

## New installation: automatic database setup

Use a new, empty Docker volume only. Do not point this setup at an existing cluster directory. From the project root on the future Linux host:

1. Create an external settings file from `deploy/.env.example` and fill in non-secret settings (domain/origin, sender, SMTP username, bootstrap name and real phone).
2. Generate independent database administrator, application database, JWT, SMTP, and bootstrap secrets in the external files named there. Use a password manager or deployment secret manager. JWT must have at least 32 random bytes of entropy. Never put values in command arguments, images, reports, or the project.
3. Restrict the parent secret directory to the administrator. Compose file-backed secrets must be readable by the container's non-root user; an administrator-only host directory with readable files can provide that access. Verify this on the deployment host. Restrict the settings file too. Do not print `docker compose config` output into shared logs if additional environment secrets are later introduced.
4. Review the private configuration, then run:

```sh
docker compose --env-file /etc/apluskids/settings.env -f deploy/compose.yml config --quiet
docker compose --env-file /etc/apluskids/settings.env -f deploy/compose.yml up -d --build db api web nginx
```

The PostgreSQL image runs `10-application-role.sh` only on an empty volume. It creates database `aplus_kids`, owned by `aplus_app` (NOSUPERUSER, NOCREATEDB, NOCREATEROLE). PostgreSQL and the API have no host port. Nginx binds only `127.0.0.1:8080`. This is a private rehearsal, not a public launch.

Flyway applies V1-V60 automatically and validates checksums. Hibernate validates the mapped schema. Clean and automatic baseline are disabled. Existing installations apply only pending migrations. Compose defaults scheduled background work to paused for migration rehearsal; enable it with `APLUS_BACKGROUND_WORK_ENABLED=true` after cutover. Changing a secret file does not rotate a password in an already initialized PostgreSQL volume; perform an explicit, coordinated credential rotation instead.

## One-time initial Super Admin

Bootstrap is disabled in normal API startup and has no HTTP endpoint. Only an operator with deployment access can run it. Configure `SUPER_ADMIN_BOOTSTRAP_EMAIL` (example: `rusalamediadomain@gmail.com`), `SUPER_ADMIN_BOOTSTRAP_NAME`, and a unique `SUPER_ADMIN_BOOTSTRAP_PHONE`. Supply `SUPER_ADMIN_BOOTSTRAP_PASSWORD` securely through the process environment, or use `SUPER_ADMIN_BOOTSTRAP_PASSWORD_FILE` as Compose does. The temporary password must be unique, 16?128 characters, with uppercase, lowercase, a digit, and a symbol. No account was created in your existing database by this task.

Configure working SMTP delivery first. On a new authorized installation, run exactly the explicit one-time command:

```sh
docker compose --env-file /etc/apluskids/settings.env -f deploy/compose.yml --profile bootstrap run --rm bootstrap
```

The standalone bootstrap profile binds an ephemeral loopback port, disables scheduled workers, migrates/validates, initializes transactionally, and exits. An existing Super Admin is preserved; a conflicting ordinary identity is rejected. A database singleton lock prevents concurrent creation and a durable marker prevents subsequent reinitialization, even if the original account is later removed.

The new account has pending membership and **no privileged role**. Open `/admin-invitation` on the configured frontend, enter the emailed code, and choose a strong password different from the temporary password. Email ownership and password change activate the membership and role together. Normal login, refresh, and administrator access reject pending bootstrap accounts. Codes expire; use the invitation screen's resend flow if necessary. A mail failure may occur after the invitation commits: resend instead of clearing the marker or recreating the account.

After acceptance, remove the bootstrap secret file and its value from the operator's environment/secret store, and continue using the normal Compose services without the bootstrap profile. Do not reset the database marker. Compose bootstrap is already excluded from normal deployments.

For an environment-configured local installation, the equivalent operator command is `./mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=bootstrap"` from `aplus_kids_api`, with `SUPER_ADMIN_BOOTSTRAP_ENABLED=true` and the private settings above. Unset that flag and temporary password afterward. Do not run this merely to fix a forgotten password on an existing installation.

## HTTPS preparation

`deploy/compose.tls.yml` switches Nginx to TLS with certificates mounted from external `TLS_CERT_DIRECTORY` (files `fullchain.pem` and `privkey.pem`):

```sh
docker compose --env-file /etc/apluskids/settings.env -f deploy/compose.yml -f deploy/compose.tls.yml config --quiet
docker compose --env-file /etc/apluskids/settings.env -f deploy/compose.yml -f deploy/compose.tls.yml up -d nginx
```

This still binds only loopback (8443). The inherited 8080 host binding has no HTTP listener in the TLS configuration. Before a separate public launch, configure a trusted ingress/Cloudflare Tunnel to the HTTPS origin with certificate validation, or deliberately configure public TLS listeners and firewall rules. For Cloudflare-proxied origins use Full (strict), validate certificates, and restrict direct origin access. Keep `FRONTEND_ORIGIN` equal to the final HTTPS browser origin and secure cookies enabled. Do not trust arbitrary forwarded headers from a publicly reachable backend. Certificate issuance, renewals, Cloudflare setup and public firewall changes are not performed here.

## Subsequent deployments

Back up database and media first, retain the previous application image, then rebuild/recreate application services using the same named volumes and project name. Normal deployment never invokes bootstrap. Never use `down -v`, database reset, Flyway clean, automatic repair, or automatic baseline as an upgrade step. Existing volumes are not reinitialized by the PostgreSQL entrypoint.

## Backups, restore, and recovery

Back up **both** PostgreSQL and all four media directories (`kids-champ`, `advertisements`, `special-events`, `site-media`). A database dump does not contain artwork or ZIP bytes. Store backups outside the project with restricted access and off-host copies. Quiesce API writes during a coordinated database/media snapshot.

For a configured Compose installation, a Linux administrator can write a private dump without exposing a password in the command line:

```sh
umask 077
docker compose --env-file /etc/apluskids/settings.env -f deploy/compose.yml exec -T db pg_dump -U postgres -d aplus_kids -Fc > /secure-backups/aplus_kids.dump
```

Use the host's protected `.pgpass` or secret-based connection for native `pg_dump`. Also snapshot/archive the persistent media volume with the API stopped; preserve file ownership for container UID 10001. Verify restoration into a **new disposable database and separate media location** before relying on a backup. Do not automatically restore into a populated database.

The existing `E:\Website\wwb\POSTGRES_SAFE_BACKUP\aplus_kids.sql` and `postgres_roles.sql` remain untouched. The database dump was validated only in an isolated test cluster; roles were not imported. A future production restore needs reviewed ownership/role mappings to `aplus_app`; do not blindly import cluster-wide role SQL. Point the application at the restored copy only after migration, schema, account and media checks pass.

For failure recovery, stop the failed application and preserve its logs and a fresh backup. Correct a pending migration or add a reviewed forward corrective migration. Never edit an already applied migration. A missing table despite a completed migration is a recovery incident: compare schema/backups and restore explicitly or write a corrective migration after assessing its data implications. Do not silently rebuild populated tables. Application rollback is safe only if its schema expectations match the current database; V48 adds a column/table, and blindly starting the pre-change API loses bootstrap protections. Prefer forward repair or restore a coordinated database/media copy in a separate environment.

## Validation

Frontend, from `aplus_kids_web`:

```powershell
node node_modules/typescript/bin/tsc --noEmit
npm run lint
npm run build -- --webpack
```

Standalone output is the default because server-side content revalidation is needed. `NEXT_OUTPUT=export` remains available for an explicitly static build; runtime API routing and publication refresh must be assessed before using it.

Integration tests require explicit isolated configuration and never load local YAML. Create fresh disposable PostgreSQL databases, use a loopback test cluster, and set an external empty storage directory. The bootstrap and committed lifecycle suites enforce their database names. Do not point any suite at your real database. See the final report for the exact three test invocations and the separate migration checks. Running plain Maven test without required `RECONCILIATION_*` settings intentionally fails configuration rather than falling back to the live database.

## Troubleshooting

- Flyway checksum error: restore the original applied SQL from a trusted checkpoint; investigate drift. Do not run repair just to dismiss it.
- Schema validation error: stop and recover the missing object/data explicitly. Flyway history is not a substitute for actual schema validation.
- Bootstrap conflict: use existing account recovery or an explicitly reviewed administrative resolution. Never promote an ordinary identity automatically.
- Pending invitation or missing email: check SMTP configuration and use `/admin-invitation` resend. Never clear the one-time marker as a retry mechanism.
- Login/cookie failures: check browser origin, CORS, HTTPS and `COOKIE_SECURE`; check account status and current administrator membership.
- Missing media: verify the persistent volume and relative filenames before changing database rows.

Git was not operated on or changed during preparation. Metadata-only legacy folders remain to preserve `.github`, `.gitignore` and `.gitattributes` exactly as instructed. Tracking cleanup, ignore-rule updates and publishing workflows are deliberately deferred. Docker runtime, HTTPS, external-provider delivery and visual browser acceptance still require deployment rehearsal; a successful build alone is not production readiness.
