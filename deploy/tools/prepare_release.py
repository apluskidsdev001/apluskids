"""Build a private OVH migration archive without modifying the source database.

Install requirements-release.txt in an external virtualenv. Run snapshot once,
then assemble again after validation to include the final source and report.
"""
from __future__ import annotations

import argparse
import base64
import csv
from datetime import datetime, timezone
from email.utils import parseaddr
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import secrets
import shutil
import subprocess
import tarfile
from urllib.parse import unquote, urlparse
from zoneinfo import ZoneInfo

import psycopg
from psycopg import sql
import yaml

PROJECT = Path(__file__).resolve().parents[2]
API = PROJECT / "aplus_kids_api"
MEDIA_NAMES = ("kids-champ", "advertisements", "special-events", "site-media")
KIDS_CHAMP_HISTORY_TABLES = (
    "kids_champ_submissions", "kids_champ_batches", "kids_champ_calendar_tasks",
    "kids_champ_audit_log", "kids_champ_message_campaigns", "kids_champ_message_recipients",
    "kids_champ_message_delivery_events",
)
EXCLUDED = {"node_modules", ".next", "target", ".git", "__pycache__", "logs", ".idea", ".vscode"}


def flatten(value, prefix=""):
    result = {}
    for key, item in (value or {}).items():
        name = f"{prefix}.{key}" if prefix else key
        if isinstance(item, dict):
            result.update(flatten(item, name))
        else:
            result[name] = item
    return result


def local_configuration():
    config = {}
    for path in (API / "src/main/resources/application.yml", API / "application-local.yml", API / "application-whatsapp.yml"):
        if path.exists():
            config.update(flatten(yaml.safe_load(path.read_text(encoding="utf-8-sig"))))
    def resolve(value):
        value = str(value if value is not None else "")
        for _ in range(20):
            def substitute(match):
                key, separator, default = match.group(1).partition(":")
                return str(os.environ.get(key, config.get(key, default if separator else "")))
            updated = re.sub(r"\$\{([^{}]*)\}", substitute, value)
            if updated == value:
                return updated
            value = updated
        raise ValueError("Unresolved recursive configuration placeholder")
    return {key: resolve(value) for key, value in config.items()}


def private_directory(path):
    path.mkdir(parents=True, exist_ok=False)
    restrict_private(path, directory=True)


def restrict_private(path, directory=False):
    if os.name == "nt":
        identity = subprocess.check_output(["whoami", "/user", "/fo", "csv", "/nh"], text=True)
        sid = next(csv.reader([identity.strip()]))[1]
        rights = "(OI)(CI)F" if directory else "F"
        subprocess.run(["icacls", str(path), "/inheritance:r", "/grant:r",
                        f"*{sid}:{rights}", f"*S-1-5-18:{rights}"],
                       check=True, capture_output=True)
    else:
        path.chmod(0o700 if directory else 0o600)


def sha256(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def write_json(path, value):
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")


def dotenv(value):
    return "'" + str(value).replace("\\", "\\\\").replace("'", "\\'").replace("\n", " ").replace("\r", " ") + "'"


def table_fingerprint(db, name):
    return db.execute(sql.SQL("""SELECT count(*), md5(coalesce(string_agg(
        md5(row_to_json(t)::text), '' ORDER BY md5(row_to_json(t)::text)), ''))
        FROM {} AS t""").format(sql.Identifier("public", name))).fetchone()


def snapshot(destination, domain, pg_bin, profiles_only=False):
    if not re.fullmatch(r"[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?", domain):
        raise ValueError("Invalid domain")
    private_directory(destination)
    migration = destination / "migration"
    migration.mkdir()
    secret_dir = destination / "private/secrets"
    secret_dir.mkdir(parents=True)
    config = local_configuration()
    parsed = urlparse(config["spring.datasource.url"].removeprefix("jdbc:"))
    connection = dict(host=parsed.hostname, port=parsed.port or 5432,
                      dbname=unquote(parsed.path.lstrip("/")),
                      user=config["spring.datasource.username"], password=config["spring.datasource.password"])
    roots = {}
    for name in MEDIA_NAMES:
        value = config.get(f"aplus.{name}.storage-path", str(API / "data" / name))
        path = Path(value)
        roots[name] = (path if path.is_absolute() else API / path).resolve()
    environment = os.environ.copy()
    environment["PGPASSWORD"] = connection["password"]
    environment["PGCLIENTENCODING"] = "UTF8"
    tables, stats, archive_updates = [], {}, []
    media_stats, manifest = {}, []
    reference_count = 0
    missing_media = []
    with psycopg.connect(**connection) as db:
        db.execute("SET TIME ZONE 'UTC'")
        db.execute("SET lock_timeout = '15s'")
        db.execute("SET statement_timeout = '90s'")
        tables = [row[0] for row in db.execute("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")]
        if not tables:
            raise RuntimeError("Refusing to package an empty source database")
        # SHARE locks wait for existing writers and block new table writes until
        # dump + immutable-file capture finish; pg_dump's ACCESS SHARE is compatible.
        db.execute(sql.SQL("LOCK TABLE {} IN SHARE MODE").format(
            sql.SQL(", ").join(sql.Identifier("public", name) for name in tables)))
        captured = datetime.now(timezone.utc)
        print("Database writes held briefly while capturing database and media.", flush=True)
        version = db.execute("SHOW server_version").fetchone()[0]
        migration_version = db.execute("SELECT version FROM flyway_schema_history WHERE success ORDER BY installed_rank DESC LIMIT 1").fetchone()[0]
        executable = str(pg_bin / ("pg_dump.exe" if os.name == "nt" else "pg_dump"))
        dump_arguments = [executable, "-h", connection["host"], "-p", str(connection["port"]),
                        "-U", connection["user"], "-d", connection["dbname"], "-Fc", "--no-owner",
                        "--no-privileges", "--lock-wait-timeout=20s", "-f", str(migration / "database.dump")]
        if profiles_only:
            dump_arguments.extend("--exclude-table-data=public." + name for name in KIDS_CHAMP_HISTORY_TABLES)
        subprocess.run(dump_arguments,
                       env=environment, check=True, capture_output=True)
        verification = ["\\set ON_ERROR_STOP on", "SET TIME ZONE 'UTC';", "DO $verify$", "DECLARE n bigint; h text;", "BEGIN"]
        for table in tables:
            count, digest = (0, hashlib.md5(b"").hexdigest()) if profiles_only and table in KIDS_CHAMP_HISTORY_TABLES else table_fingerprint(db, table)
            stats[table] = {"rows": count, "digest": digest}
            statement = sql.SQL("SELECT count(*),md5(coalesce(string_agg(md5(row_to_json(t)::text),'' ORDER BY md5(row_to_json(t)::text)),'')) INTO n,h FROM {} t;").format(sql.Identifier("public", table)).as_string(db)
            verification.extend([statement, sql.SQL("IF n <> {} OR h <> {} THEN RAISE EXCEPTION {};").format(
                sql.Literal(count), sql.Literal(digest), sql.Literal(f"Snapshot mismatch in {table}")).as_string(db), "END IF;"])
        verification.extend(["END $verify$;", "SELECT 'All source table counts and row hashes match' AS result;"])
        (migration / "verify-database.sql").write_text("\n".join(verification) + "\n", encoding="utf-8", newline="\n")

        def require_media(name, relative):
            nonlocal reference_count
            relative = str(relative).replace("\\", "/")
            target = (roots[name] / relative).resolve()
            if not target.is_relative_to(roots[name]):
                raise RuntimeError(f"Referenced {name} media is outside its configured root")
            if not target.is_file():
                missing_media.append({"scope": name, "relative_path": relative, "reason": "Missing from source disk before export"})
                return target.relative_to(roots[name]).as_posix()
            reference_count += 1
            return target.relative_to(roots[name]).as_posix()

        for (filename,) in ([] if profiles_only else db.execute("SELECT stored_filename FROM kids_champ_submissions WHERE stored_filename IS NOT NULL AND photo_deleted_at IS NULL")):
            require_media("kids-champ", filename)
        for desktop, mobile in db.execute("SELECT desktop_filename,mobile_filename FROM advertisements"):
            for filename in (desktop, mobile):
                if filename:
                    require_media("advertisements", filename)
        for (filename,) in db.execute("SELECT cover_filename FROM special_events WHERE cover_filename IS NOT NULL"):
            require_media("special-events", filename)
        relocation = ["\\set ON_ERROR_STOP on", "BEGIN;"]
        for batch_id, old_path, batch_code in ([] if profiles_only else db.execute("SELECT id,archive_path,batch_code FROM kids_champ_batches WHERE archive_path IS NOT NULL")):
            old = Path(old_path).resolve()
            if not old.is_relative_to(roots["kids-champ"]):
                # Earlier project consolidation left legacy absolute DB paths.
                # Only accept the canonical archive with its exact batch name.
                canonical = roots["kids-champ"] / "archives" / (batch_code + ".zip")
                if old.name != canonical.name or not canonical.is_file():
                    raise RuntimeError("Legacy ZIP path has no verified canonical archive")
                if old.is_file() and sha256(old) != sha256(canonical):
                    raise RuntimeError("Legacy and canonical ZIP files disagree")
                old = canonical
            relative = require_media("kids-champ", old.relative_to(roots["kids-champ"]))
            target = f"/app/data/kids-champ/{relative}"
            relocation.append(sql.SQL("UPDATE kids_champ_batches SET archive_path={} WHERE id={} AND archive_path={};").format(
                sql.Literal(target), sql.Literal(batch_id), sql.Literal(old_path)).as_string(db))
            archive_updates.append({"id": batch_id, "relative_path": relative, "target": target})
        # Cleanup queue entries are already relative; make Windows separators portable.
        relocation.extend(["UPDATE media_cleanup_jobs SET filename=replace(filename, chr(92), '/') WHERE position(chr(92) in filename)>0;", "COMMIT;"])
        if profiles_only:
            relocation[-1:-1] = ["UPDATE kids_champ_settings SET active_zip_target_size=NULL,active_zip_started_at=NULL WHERE active_zip_target_size IS NOT NULL OR active_zip_started_at IS NOT NULL;",
                                "DELETE FROM media_cleanup_jobs WHERE storage_scope='kids';"]
        (migration / "relocate-media.sql").write_text("\n".join(relocation) + "\n", encoding="utf-8", newline="\n")
        with tarfile.open(migration / "media.tar.gz", "w:gz") as archive:
            for name, root in roots.items():
                files = sorted(root.rglob("*")) if root.exists() and not (profiles_only and name == "kids-champ") else []
                info = tarfile.TarInfo(name)
                info.type, info.mode = tarfile.DIRTYPE, 0o755
                archive.addfile(info)
                count, size = 0, 0
                for file in files:
                    if file.is_symlink():
                        raise RuntimeError("Media symlinks require explicit review")
                    if not file.is_file():
                        continue
                    relative = f"{name}/{file.relative_to(root).as_posix()}"
                    digest = sha256(file)
                    before = file.stat()
                    archive.add(file, arcname=relative, recursive=False)
                    if sha256(file) != digest or file.stat().st_size != before.st_size:
                        raise RuntimeError("Media changed during capture; retry while local writes are paused")
                    manifest.append(f"{digest}  {relative}")
                    count += 1
                    size += before.st_size
                media_stats[name] = {"files": count, "bytes": size}
    # Exiting the transaction releases every source lock. No source rows changed.
    (migration / "media.sha256").write_text("\n".join(manifest) + ("\n" if manifest else ""), encoding="utf-8", newline="\n")
    write_json(migration / "table-fingerprints.json", stats)
    write_json(migration / "archive-relocations.json", archive_updates)
    write_json(migration / "missing-media.json", missing_media)
    old_jwt = config["aplus.auth.jwt-secret"]
    stored_whatsapp_config = stats.get("kids_champ_whatsapp_config", {}).get("rows", 0) > 0
    encryption = (config.get("aplus.whatsapp.encryption-secret") or old_jwt) if stored_whatsapp_config else secrets.token_urlsafe(48)
    stored_youtube_config = stats.get("youtube_api_configurations", {}).get("rows", 0) > 0
    stored_mail_config = stats.get("mail_settings", {}).get("rows", 0) > 0
    youtube_key = (
        os.environ.get("YOUTUBE_ENCRYPTION_KEY")
        or config.get("aplus.youtube.encryption-key")
        or ""
    ).strip()
    if not youtube_key:
        if stored_youtube_config:
            raise RuntimeError("YOUTUBE_ENCRYPTION_KEY is required to migrate existing encrypted YouTube API keys")
        youtube_key = base64.b64encode(secrets.token_bytes(32)).decode("ascii")
    mail_key = (
        os.environ.get("MAIL_ENCRYPTION_KEY")
        or config.get("aplus.mail.encryption-key")
        or ""
    ).strip()
    if not mail_key:
        if stored_mail_config:
            raise RuntimeError("MAIL_ENCRYPTION_KEY is required to migrate existing encrypted Mail settings")
        mail_key = base64.b64encode(secrets.token_bytes(32)).decode("ascii")
    jwt = secrets.token_urlsafe(48)
    secret_values = {
        "postgres_admin_password": secrets.token_urlsafe(40),
        "db_password": secrets.token_urlsafe(40),
        "jwt_secret": jwt,
        "smtp_password": config.get("spring.mail.password", ""),
        "whatsapp_encryption_secret": encryption,
        "whatsapp_access_token": config.get("aplus.whatsapp.access-token", ""),
        "whatsapp_webhook_verify_token": config.get("aplus.whatsapp.webhook-verify-token", ""),
        "whatsapp_app_secret": config.get("aplus.whatsapp.app-secret", ""),
        "youtube_encryption_key": youtube_key,
        "mail_encryption_key": mail_key,
    }
    for name, value in secret_values.items():
        (secret_dir / name).write_bytes(value.encode("utf-8"))
    sender = config.get("aplus.mail.from", "")
    settings = {
        "POSTGRES_ADMIN_PASSWORD_FILE": "/etc/apluskids/secrets/postgres_admin_password",
        "APP_DB_PASSWORD_FILE": "/etc/apluskids/secrets/db_password",
        "JWT_SECRET_FILE": "/etc/apluskids/secrets/jwt_secret",
        "SMTP_PASSWORD_FILE": "/etc/apluskids/secrets/smtp_password",
        "DOMAIN": domain,
        "ACME_EMAIL": parseaddr(sender or config.get("spring.mail.username", ""))[1],
        "FRONTEND_ORIGIN": f"https://{domain}",
        "COOKIE_SECURE": "true",
        "APLUS_BACKGROUND_WORK_ENABLED": "false",
        "MAIL_HOST": config.get("spring.mail.host", "smtp.gmail.com"),
        "MAIL_PORT": config.get("spring.mail.port", "587"),
        "MAIL_USERNAME": config.get("spring.mail.username", ""),
        "MAIL_FROM": sender,
        "WHATSAPP_GRAPH_API_VERSION": config.get("aplus.whatsapp.graph-api-version", "v25.0"),
        "WHATSAPP_PHONE_NUMBER_ID": config.get("aplus.whatsapp.phone-number-id", ""),
        "WHATSAPP_BUSINESS_ACCOUNT_ID": config.get("aplus.whatsapp.business-account-id", ""),
    }
    for name in ("whatsapp_encryption_secret", "whatsapp_access_token", "whatsapp_webhook_verify_token", "whatsapp_app_secret", "youtube_encryption_key", "mail_encryption_key"):
        settings[name.upper() + "_FILE"] = "/etc/apluskids/secrets/" + name
    (destination / "private/settings.env").write_text("# Private installation settings; never publish this file.\n" + "\n".join(
        f"{key}={dotenv(value)}" for key, value in settings.items()) + "\n", encoding="utf-8", newline="\n")
    metadata = {"snapshot_utc": captured.isoformat(), "snapshot_sri_lanka": captured.astimezone(ZoneInfo("Asia/Colombo")).isoformat(),
                "domain": domain, "postgresql": version, "flyway_version": migration_version,
                "tables": len(tables), "total_rows": sum(item["rows"] for item in stats.values()),
                "media": media_stats, "verified_media_references": reference_count,
                "archive_paths_to_relocate": len(archive_updates), "source_database_modified": False,
                "preexisting_missing_media": len(missing_media),
                "production_jwt_generated": True,
                "whatsapp_encryption_key_retained_for_existing_ciphertext": stored_whatsapp_config,
                "data_policy": "all-child-profiles-without-old-kids-champ-history" if profiles_only else "full-snapshot",
                "omitted_history_tables": list(KIDS_CHAMP_HISTORY_TABLES) if profiles_only else [],
                "background_workers_enabled": False}
    write_json(destination / "RELEASE.json", metadata)
    print(json.dumps(metadata, indent=2))


def source_files():
    allowed = {
        "aplus_kids_api": [".dockerignore", "Dockerfile", "docker-entrypoint.sh", "pom.xml", "mvnw", "mvnw.cmd", ".mvn", "src"],
        "aplus_kids_web": [".dockerignore", "Dockerfile", "package.json", "package-lock.json", "next.config.ts", "tsconfig.json", "postcss.config.mjs", "eslint.config.mjs", "next-env.d.ts", "src", "public", "scripts"],
        "deploy": ["."],
        "docs": ["OVH_UPLOAD.md", "OVH_PROFILES_ONLY.md", "OVH_RELEASE_VALIDATION.json"],
        ".": ["README.md"],
    }
    found = set()
    for base, items in allowed.items():
        for item in items:
            path = PROJECT / base / item
            if not path.exists():
                continue
            for file in (path.rglob("*") if path.is_dir() else [path]):
                relative = file.relative_to(PROJECT)
                if file.is_file() and not any(part in EXCLUDED for part in relative.parts):
                    if file.is_symlink() or file.name.startswith(("application-local", "application-whatsapp")):
                        raise RuntimeError("Private configuration or symlink found in source allowlist")
                    found.add(relative)
    return sorted(found)


def assemble(destination):
    metadata = json.loads((destination / "RELEASE.json").read_text())
    # Older Windows snapshots wrote CRLF checksum manifests. Normalize the
    # control files before hashing/packaging; opaque secret bytes stay exact.
    for control in (destination / "migration").glob("*"):
        if control.is_file() and control.suffix in (".sql", ".sha256", ".json"):
            control.write_bytes(control.read_bytes().replace(b"\r\n", b"\n"))
    relative_files = source_files()
    for relative in relative_files:
        output = destination / relative
        output.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(PROJECT / relative, output)
        if output.suffix == ".sh" or output.name in ("mvnw", "Caddyfile"):
            output.write_bytes(output.read_bytes().replace(b"\r\n", b"\n"))
    payload = [Path("RELEASE.json")]
    for base in ("migration", "private"):
        payload.extend(file.relative_to(destination) for file in (destination / base).rglob("*") if file.is_file())
    payload.extend(relative_files)
    payload = sorted(set(payload))
    checksum_file = destination / "release.sha256"
    checksum_file.write_text("\n".join(f"{sha256(destination / relative)}  {relative.as_posix()}" for relative in payload) + "\n", encoding="utf-8", newline="\n")
    archive_path = destination.parent / f"{destination.name}.tar.gz"
    temporary = destination / ".archive.partial"
    with tarfile.open(temporary, "w:gz") as archive:
        def permissions(info):
            parts = PurePosixPath(info.name).parts
            private = "private" in parts or "migration" in parts
            info.uid = info.gid = 0
            info.uname = info.gname = "root"
            info.mode = 0o600 if private else (0o755 if info.name.endswith(".sh") or info.name.endswith("/mvnw") else 0o644)
            return info
        for relative in payload + [Path("release.sha256")]:
            archive.add(destination / relative, arcname=f"{destination.name}/{relative.as_posix()}", recursive=False, filter=permissions)
    temporary.replace(archive_path)
    restrict_private(archive_path)
    expected = {relative.as_posix(): sha256(destination / relative) for relative in payload}
    expected["release.sha256"] = sha256(checksum_file)
    with tarfile.open(archive_path, "r:gz") as archive:
        seen = set()
        for member in archive:
            relative = PurePosixPath(member.name).relative_to(destination.name).as_posix()
            if not member.isfile() or relative not in expected or relative in seen:
                raise RuntimeError("Unexpected archive entry")
            with archive.extractfile(member) as stream:
                if hashlib.file_digest(stream, "sha256").hexdigest() != expected[relative]:
                    raise RuntimeError("Packaged file checksum mismatch")
            seen.add(relative)
        if seen != set(expected):
            raise RuntimeError("Release archive is incomplete")
    archive_hash = sha256(archive_path)
    archive_path.with_suffix(archive_path.suffix + ".sha256").write_text(f"{archive_hash}  {archive_path.name}\n", encoding="ascii", newline="\n")
    restrict_private(archive_path.with_suffix(archive_path.suffix + ".sha256"))
    print(json.dumps({"archive": str(archive_path), "bytes": archive_path.stat().st_size, "sha256": archive_hash,
                      "files": len(payload), "all_packaged_file_hashes_verified": True,
                      "snapshot_sri_lanka": metadata["snapshot_sri_lanka"]}, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("operation", choices=["snapshot", "assemble"])
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--domain", default="aplustv.lk")
    parser.add_argument("--pg-bin", type=Path, default=Path(r"C:\Program Files\PostgreSQL\18\bin"))
    parser.add_argument("--profiles-only", action="store_true", help="Keep every child/contact identity but omit old Kids Champ activity and competition files")
    arguments = parser.parse_args()
    output = arguments.output.resolve()
    if output == PROJECT or output.is_relative_to(PROJECT):
        parser.error("Private releases must be outside the source repository")
    try:
        if arguments.operation == "snapshot":
            snapshot(output, arguments.domain, arguments.pg_bin, profiles_only=arguments.profiles_only)
        else:
            assemble(output)
    except Exception as error:
        # Do not echo config values, connection strings, database rows, or subprocess arguments.
        print(f"Release preparation failed ({type(error).__name__}). Review local paths and validation; no source database writes were performed.", flush=True)
        if type(error) in (RuntimeError, ValueError):
            print(str(error), flush=True)
        raise SystemExit(1) from None
