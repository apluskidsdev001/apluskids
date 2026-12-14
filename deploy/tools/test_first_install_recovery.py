"""Check first-install recovery SQL and refusal to restore a populated target.

Uses a new password-protected loopback PostgreSQL instance, never the live DB.
The shell refusal test uses fake Docker functions and temporary fixture files.
"""
from __future__ import annotations
import argparse
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import psycopg
from prepare_release import PROJECT, private_directory, write_json


def test(work, pg_bin, port, bash):
    if port in (5432, 55441):
        raise ValueError("Choose a separate test port")
    private_directory(work)
    cluster = work / "postgres-data"
    logs = work / "logs"
    logs.mkdir()
    password = secrets.token_urlsafe(40)
    app_password = secrets.token_urlsafe(40)
    pwfile = work / "admin-password"
    pwfile.write_text(password, encoding="ascii")
    environment = os.environ.copy()
    environment.update(PGPASSWORD=password, APLUS_APP_PASSWORD=app_password, PGCLIENTENCODING="UTF8")
    def exe(name):
        return str(pg_bin / (name + (".exe" if os.name == "nt" else "")))
    def run(name, arguments, logname, input=None, check=True, env=environment):
        with (logs / logname).open("w", encoding="utf-8") as log:
            return subprocess.run([exe(name), *arguments], input=input, text=True, env=env,
                                  stdout=log, stderr=subprocess.STDOUT, check=check)
    helper = PROJECT / "deploy/ovh/recover-first-install.sh"
    source = helper.read_text(encoding="utf-8")
    body = source.split("<<'SQL'\n", 1)[1].split("\nSQL\n", 1)[0]
    psql = ["-X", "-w", "-h", "127.0.0.1", "-p", str(port), "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1"]
    connect = dict(host="127.0.0.1", port=port, user="postgres", password=password)
    result = {"live_database_accessed": False, "port": port}
    started = False
    try:
        run("initdb", ["-D", str(cluster), "-U", "postgres", "--encoding=UTF8", "--no-locale",
                       "--auth-local=trust", "--auth-host=scram-sha-256", "--pwfile=" + str(pwfile)], "initdb.log")
        run("pg_ctl", ["-D", str(cluster), "-l", str(logs / "postgres.log"), "-o", f"-h 127.0.0.1 -p {port}", "-w", "start"], "start.log")
        started = True
        run("psql", psql, "create.log", body)
        with psycopg.connect(**connect, dbname="postgres") as admin:
            assert admin.execute("SELECT rolcanlogin,rolsuper,rolcreatedb,rolcreaterole,rolreplication,rolbypassrls FROM pg_roles WHERE rolname='aplus_app'").fetchone() == (True, False, False, False, False, False)
            assert admin.execute("SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname='aplus_kids'").fetchone()[0] == "aplus_app"
        result["creates_only_missing_role_and_database"] = "passed"
        with psycopg.connect(host="127.0.0.1", port=port, user="aplus_app", password=app_password, dbname="aplus_kids") as db:
            db.execute("CREATE TABLE recovery_sentinel(value text NOT NULL)")
            db.execute("INSERT INTO recovery_sentinel VALUES ('preserve existing data')")
        changed_environment = environment.copy()
        changed_environment["APLUS_APP_PASSWORD"] = secrets.token_urlsafe(40)
        run("psql", psql, "repeat.log", body, env=changed_environment)
        with psycopg.connect(host="127.0.0.1", port=port, user="aplus_app", password=app_password, dbname="aplus_kids") as db:
            assert db.execute("SELECT value FROM recovery_sentinel").fetchall() == [("preserve existing data",)]
        try:
            psycopg.connect(host="127.0.0.1", port=port, user="aplus_app", password=changed_environment["APLUS_APP_PASSWORD"], dbname="aplus_kids").close()
        except psycopg.OperationalError:
            pass
        else:
            raise AssertionError("Recovery unexpectedly replaced an existing password")
        result["preserves_existing_credentials_and_rows_on_repeat"] = "passed"
        with psycopg.connect(**connect, dbname="postgres", autocommit=True) as admin:
            admin.execute("ALTER ROLE aplus_app CREATEDB")
        assert run("psql", psql, "privilege-guard.log", body, check=False).returncode != 0
        with psycopg.connect(**connect, dbname="postgres", autocommit=True) as admin:
            admin.execute("ALTER ROLE aplus_app NOCREATEDB")
            admin.execute("ALTER DATABASE aplus_kids OWNER TO postgres")
        assert run("psql", psql, "owner-guard.log", body, check=False).returncode != 0
        result["refuses_unexpected_privileges_and_database_owner"] = "passed"

        # Execute the actual helper against fake Docker, with a populated table
        # count. Fail if the helper reaches pg_restore or media extraction.
        fixture = work / "shell-refusal"
        (fixture / "deploy/ovh").mkdir(parents=True)
        (fixture / "deploy/postgres").mkdir()
        (fixture / "migration").mkdir()
        for name in ("database.dump", "media.tar.gz"):
            (fixture / "migration" / name).write_bytes(b"fixture only")
        (fixture / "settings.env").write_text("DOMAIN=example.test\n", encoding="utf-8")
        (fixture / "deploy/postgres/10-application-role.sh").write_text("#!/bin/sh\n", encoding="utf-8")
        mock = r'''#!/usr/bin/env bash
set -Eeuo pipefail
APLUS_ROOT='FIXTURE'
APLUS_SETTINGS_FILE="$APLUS_ROOT/settings.env"
fail() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
require_root() { :; }
require_docker() { :; }
verify_release() { :; }
docker() { return 0; }
python3() { cat >/dev/null; printf 'false\n'; }
dc() {
    printf '%s\n' "$*" >> "$APLUS_ROOT/trace.log"
    case "$*" in
      *pg_restore*) printf 'RESTORE_CALLED\n' >> "$APLUS_ROOT/trace.log"; return 99;;
      *pg_class*) printf '1\n';;
      'config --format json') printf '{}\n';;
      *APLUS_APP_PASSWORD*) cat >/dev/null;;
      *) return 0;;
    esac
}
'''.replace("FIXTURE", fixture.as_posix())
        (fixture / "deploy/ovh/common.sh").write_text(mock, encoding="utf-8", newline="\n")
        shutil.copyfile(helper, fixture / "deploy/ovh/recover-first-install.sh")
        stopped = subprocess.run([str(bash), str(fixture / "deploy/ovh/recover-first-install.sh")], text=True, capture_output=True)
        assert stopped.returncode != 0 and "Application tables already exist" in stopped.stderr
        trace = (fixture / "trace.log").read_text(encoding="utf-8")
        assert "RESTORE_CALLED" not in trace and " run " not in trace
        result["populated_target_refused_before_restore_or_media_changes"] = "passed"
        result["status"] = "passed"
    finally:
        if started:
            run("pg_ctl", ["-D", str(cluster), "-m", "fast", "-w", "stop"], "stop.log")
        result["temporary_cluster_stopped"] = True
        write_json(work / "result.json", result)
        print(json.dumps(result, indent=2), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--work", type=Path, required=True)
    parser.add_argument("--pg-bin", type=Path, default=Path(r"C:\Program Files\PostgreSQL\18\bin"))
    parser.add_argument("--bash", type=Path, default=Path(r"C:\Program Files\Git\bin\bash.exe"))
    parser.add_argument("--port", type=int, default=55442)
    args = parser.parse_args()
    test(args.work.resolve(), args.pg_bin, args.port, args.bash)
