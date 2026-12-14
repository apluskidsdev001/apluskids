"""Restore and verify a release on a separate loopback-only PostgreSQL cluster.

Never connects to the live database. The disposable cluster is stopped in finally.
"""
from __future__ import annotations
import argparse
import hashlib
import json
import os
from pathlib import Path
import secrets
import subprocess
import tarfile
import psycopg
from psycopg import sql
from prepare_release import API, PROJECT, private_directory, sha256, table_fingerprint, write_json


def validate(payload, work, pg_bin, port):
    private_directory(work)
    logs = work / "logs"
    logs.mkdir()
    admin_password = secrets.token_urlsafe(40)
    password_file = work / "postgres-password"
    password_file.write_text(admin_password, encoding="ascii")
    environment = os.environ.copy()
    environment["PGPASSWORD"] = admin_password
    environment["PGCLIENTENCODING"] = "UTF8"
    cluster = work / "postgres-data"
    result = {"source_database_accessed": False, "port": port, "database": "final_restored"}
    def executable(name):
        return str(pg_bin / (name + (".exe" if os.name == "nt" else "")))
    def run(name, arguments, log_name, stdin=None):
        with (logs / log_name).open("wb") as log:
            return subprocess.run([executable(name), *arguments], env=environment, check=True,
                                  stdin=stdin, stdout=log, stderr=subprocess.STDOUT)
    started = False
    try:
        run("initdb", ["-D", str(cluster), "-U", "postgres", "--encoding=UTF8", "--no-locale",
                       "--auth-local=trust", "--auth-host=scram-sha-256", "--pwfile=" + str(password_file)], "initdb.log")
        run("pg_ctl", ["-D", str(cluster), "-l", str(logs / "postgres.log"), "-o",
                       f"-h 127.0.0.1 -p {port}", "-w", "start"], "pg-start.log")
        started = True
        connect = dict(host="127.0.0.1", port=port, user="postgres", password=admin_password)
        app_password = (payload / "private/secrets/db_password").read_text()
        with psycopg.connect(**connect, dbname="postgres", autocommit=True) as admin:
            admin.execute(sql.SQL("CREATE ROLE aplus_app LOGIN PASSWORD {} NOSUPERUSER NOCREATEDB NOCREATEROLE").format(sql.Literal(app_password)))
            admin.execute("CREATE DATABASE final_restored OWNER aplus_app")
        with (payload / "migration/database.dump").open("rb") as dump:
            run("pg_restore", ["-h", "127.0.0.1", "-p", str(port), "-U", "postgres", "-d", "final_restored",
                               "--role=aplus_app", "--no-owner", "--no-privileges", "--single-transaction", "--exit-on-error"], "restore.log", dump)
        with (payload / "migration/verify-database.sql").open("rb") as verification:
            run("psql", ["-X", "-h", "127.0.0.1", "-p", str(port), "-U", "postgres", "-d", "final_restored", "-v", "ON_ERROR_STOP=1"], "verify-before.log", verification)
        result["restore_and_all_table_row_hashes"] = "passed"
        print("Restored snapshot: every table count and row hash matches.", flush=True)
        media = work / "restored-media"
        media.mkdir()
        with tarfile.open(payload / "migration/media.tar.gz", "r:gz") as archive:
            archive.extractall(media, filter="data")
        checked = 0
        for line in (payload / "migration/media.sha256").read_text().splitlines():
            if not line.strip():
                continue
            digest, relative = line.split("  ", 1)
            assert sha256(media / relative) == digest
            checked += 1
        result["restored_media_files_verified"] = checked
        test_environment = environment.copy()
        test_environment.update({"RECONCILIATION_DB_URL": f"jdbc:postgresql://127.0.0.1:{port}/final_restored",
                                 "RECONCILIATION_DB_USER": "aplus_app", "RECONCILIATION_DB_PASSWORD": app_password,
                                 "RECONCILIATION_STORAGE": str(work / "empty-test-storage").replace("\\", "/"),
                                 "APLUS_LOCAL_CONFIG_IMPORT": "", "SPRING_CONFIG_IMPORT": ""})
        tests = "RestoredDatabaseValidationTests,SchedulingConfigurationTests,KidsChampZipStartupTests,SiteMediaTests,KidsChampStorageBoundsTests,KidsChampZipRulesTests,KidsChampLiveUpdatesLimitsTests,SecurityConfigurationCorsTests,DirectoryApprovalRouteGuardTests,AdvertisementServiceTests,InfoPageMigrationParsingTests"
        wrapper = str(API / ("mvnw.cmd" if os.name == "nt" else "mvnw"))
        with (logs / "maven-restored-tests.log").open("wb") as log:
            subprocess.run([wrapper, "-B", "-ntp", "-Dtest=" + tests, "test"], cwd=API, env=test_environment,
                           check=True, stdout=log, stderr=subprocess.STDOUT)
        result["schema_flyway_and_application_tests"] = "passed"
        print("Flyway, Hibernate, application-role startup, and selected regression tests passed.", flush=True)
        # Fixture-producing tests run inside rolled-back transactions; compare again.
        with (payload / "migration/verify-database.sql").open("rb") as verification:
            run("psql", ["-X", "-h", "127.0.0.1", "-p", str(port), "-U", "postgres", "-d", "final_restored", "-v", "ON_ERROR_STOP=1"], "verify-after.log", verification)
        with (payload / "migration/relocate-media.sql").open("rb") as relocation:
            run("psql", ["-X", "-h", "127.0.0.1", "-p", str(port), "-U", "postgres", "-d", "final_restored", "-v", "ON_ERROR_STOP=1"], "relocate.log", relocation)
        relocated = json.loads((payload / "migration/archive-relocations.json").read_text())
        with psycopg.connect(**connect, dbname="final_restored") as db:
            for item in relocated:
                actual = db.execute("SELECT archive_path FROM kids_champ_batches WHERE id=%s", [item["id"]]).fetchone()[0]
                assert actual == item["target"]
                assert (media / "kids-champ" / item["relative_path"]).is_file()
            baseline = json.loads((payload / "migration/table-fingerprints.json").read_text())
            db.execute("SET TIME ZONE 'UTC'")
            for name, expected in baseline.items():
                count, digest = table_fingerprint(db, name)
                assert count == expected["rows"]
                post_transform_tables = {"kids_champ_batches", "media_cleanup_jobs"}
                if json.loads((payload / "RELEASE.json").read_text()).get("data_policy") == "all-child-profiles-without-old-kids-champ-history":
                    post_transform_tables.add("kids_champ_settings")
                if name not in post_transform_tables:
                    assert digest == expected["digest"]
        result["ubuntu_zip_paths_verified"] = len(relocated)
        result["unrelated_database_rows_unchanged"] = "passed"
        result["status"] = "passed"
    except Exception as error:
        result["status"] = "failed"
        result["failure_type"] = type(error).__name__
        raise
    finally:
        if started:
            run("pg_ctl", ["-D", str(cluster), "-m", "fast", "-w", "stop"], "pg-stop.log")
        result["temporary_cluster_stopped"] = True
        write_json(work / "result.json", result)
        print(json.dumps(result, indent=2), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--payload", type=Path, required=True)
    parser.add_argument("--work", type=Path, required=True)
    parser.add_argument("--pg-bin", type=Path, default=Path(r"C:\Program Files\PostgreSQL\18\bin"))
    parser.add_argument("--port", type=int, default=55441)
    args = parser.parse_args()
    if args.port in (5432, 8081, 3000):
        parser.error("Use a separate disposable PostgreSQL port")
    validate(args.payload.resolve(), args.work.resolve(), args.pg_bin, args.port)
