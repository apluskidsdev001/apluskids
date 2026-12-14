"""Validate the real prelaunch SQL on isolated restored copies, plus CRLF hashing.

The original/live PostgreSQL service and original media are never modified.
"""
from __future__ import annotations
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import psycopg
from psycopg import sql
from prepare_release import PROJECT, KIDS_CHAMP_HISTORY_TABLES, private_directory, table_fingerprint, write_json


def validate(payload, work, pg_bin, bash, port):
    if port in (5432, 55441, 55442):
        raise ValueError("Use a separate disposable test port")
    private_directory(work)
    logs = work / "logs"
    logs.mkdir()
    password = secrets.token_urlsafe(40)
    password_file = work / "admin-password"
    password_file.write_bytes(password.encode("ascii"))
    environment = os.environ.copy()
    environment.update(PGPASSWORD=password, PGCLIENTENCODING="UTF8")
    cluster = work / "postgres-data"
    source = (PROJECT / "deploy/ovh/start-profiles-only.sh").read_text(encoding="utf-8")
    body = re.search(r"<<'SQL'[^\n]*\n(.*?)\nSQL\n", source, re.S).group(1)
    result = {"live_database_accessed": False, "port": port}
    def exe(name):
        return str(pg_bin / (name + (".exe" if os.name == "nt" else "")))
    def run(name, arguments, logname, stdin=None, input=None, check=True):
        with (logs / logname).open("wb") as log:
            return subprocess.run([exe(name), *arguments], stdin=stdin, input=input, env=environment,
                                  stdout=log, stderr=subprocess.STDOUT, check=check)
    connect = dict(host="127.0.0.1", port=port, user="postgres", password=password)
    started = False
    try:
        run("initdb", ["-D", str(cluster), "-U", "postgres", "--encoding=UTF8", "--no-locale",
                       "--auth-local=trust", "--auth-host=scram-sha-256", "--pwfile="+str(password_file)], "initdb.log")
        run("pg_ctl", ["-D", str(cluster), "-l", str(logs / "postgres.log"), "-o", f"-h 127.0.0.1 -p {port}", "-w", "start"], "start.log")
        started = True
        app_password = (payload / "private/secrets/db_password").read_text(encoding="utf-8")
        with psycopg.connect(**connect, dbname="postgres", autocommit=True) as admin:
            admin.execute(sql.SQL("CREATE ROLE aplus_app LOGIN PASSWORD {} NOSUPERUSER NOCREATEDB NOCREATEROLE").format(sql.Literal(app_password)))
            admin.execute("CREATE DATABASE profiles_only_validation OWNER aplus_app")
        with (payload / "migration/database.dump").open("rb") as dump:
            run("pg_restore", ["-h", "127.0.0.1", "-p", str(port), "-U", "postgres", "-d", "profiles_only_validation",
                               "--role=aplus_app", "--no-owner", "--no-privileges", "--single-transaction", "--exit-on-error"], "restore.log", stdin=dump)
        with psycopg.connect(**connect, dbname="profiles_only_validation") as db:
            db.execute("SET TIME ZONE 'UTC'")
            names=[row[0] for row in db.execute("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")]
            before={name:table_fingerprint(db,name) for name in names}
        with psycopg.connect(**connect, dbname="postgres", autocommit=True) as admin:
            admin.execute("CREATE DATABASE profiles_only_rollback_validation TEMPLATE profiles_only_validation OWNER aplus_app")
        psql=["-X", "-w", "-h", "127.0.0.1", "-p", str(port), "-U", "postgres", "-d", "profiles_only_validation", "-v", "ON_ERROR_STOP=1"]
        run("psql", psql, "cleanup.log", input=body.encode("utf-8"))
        with psycopg.connect(**connect, dbname="profiles_only_validation") as db:
            db.execute("SET TIME ZONE 'UTC'")
            for name in names:
                after=table_fingerprint(db,name)
                if name in KIDS_CHAMP_HISTORY_TABLES:
                    assert after[0] == 0
                elif name not in ("kids_champ_settings","media_cleanup_jobs"):
                    assert after == before[name], name
            assert db.execute("SELECT count(*) FROM directory_activities WHERE activity_type='KIDS_CHAMP'").fetchone()[0] == 0
            assert db.execute("SELECT count(*) FROM kids_champ_settings WHERE active_zip_target_size IS NOT NULL OR active_zip_started_at IS NOT NULL").fetchone()[0] == 0
            result["retained_counts"]={name:table_fingerprint(db,name)[0] for name in ("users","child_profiles","kids_champ_guest_contacts","kids_champ_guest_participants","directory_people","directory_methods","directory_sources","imported_child_records")}
        result["all_profile_contact_and_other_unrelated_row_hashes_identical"]="passed"
        result["all_seven_competition_history_tables_empty"]="passed"
        print("Profile policy passed: all child/contact rows retained, competition history cleared.",flush=True)
        # Deliberately modify a retained user during the transaction. The policy
        # must reject it and roll back the history cleanup and user edit together.
        tampered=body.replace("DO $after$", "UPDATE users SET account_holder_name='rollback sentinel' WHERE id=(SELECT min(id) FROM users);\nDO $after$")
        rollback_psql=["profiles_only_rollback_validation" if arg=="profiles_only_validation" else arg for arg in psql]
        assert run("psql", rollback_psql, "rollback-guard.log", input=tampered.encode("utf-8"),check=False).returncode != 0
        with psycopg.connect(**connect, dbname="profiles_only_rollback_validation") as db:
            db.execute("SET TIME ZONE 'UTC'")
            assert table_fingerprint(db,"users")==before["users"]
            assert table_fingerprint(db,"kids_champ_submissions")==before["kids_champ_submissions"]
            assert table_fingerprint(db,"kids_champ_batches")==before["kids_champ_batches"]
        result["unexpected_profile_change_rolls_back_everything"]="passed"

        fixture=work/"checksum-fixture"
        fixture.mkdir()
        (fixture/"fixture.jpg").write_bytes(b"test media\x00\x01\xff")
        digest=hashlib.sha256((fixture/"fixture.jpg").read_bytes()).hexdigest()
        json_file=fixture/"control.json"
        write_json(json_file,{"message":"a\nb"})
        assert b"\r\n" not in json_file.read_bytes()
        checker=fixture/"check.sh"
        checker.write_text("#!/usr/bin/env bash\nset -euo pipefail\ntr -d '\\r' | sha256sum --check -\n",encoding="utf-8",newline="\n")
        for ending in (b"\n",b"\r\n"):
            completed=subprocess.run([str(bash),checker.as_posix()],cwd=fixture,input=f"{digest}  fixture.jpg".encode()+ending,capture_output=True)
            assert completed.returncode==0,completed.stderr.decode(errors="replace")
        bad=subprocess.run([str(bash),checker.as_posix()],cwd=fixture,input=("0"*64+"  fixture.jpg\r\n").encode(),capture_output=True)
        assert bad.returncode != 0
        result["lf_and_crlf_checksum_verification_and_bad_digest_rejection"]="passed"
        result["generated_json_control_files_use_lf"]="passed"
        result["status"]="passed"
    finally:
        if started:
            run("pg_ctl", ["-D",str(cluster),"-m","fast","-w","stop"],"stop.log")
        result["temporary_cluster_stopped"]=True
        write_json(work/"result.json",result)
        print(json.dumps(result,indent=2),flush=True)


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--payload",type=Path,required=True)
    parser.add_argument("--work",type=Path,required=True)
    parser.add_argument("--port",type=int,default=55443)
    parser.add_argument("--pg-bin",type=Path,default=Path(r"C:\Program Files\PostgreSQL\18\bin"))
    parser.add_argument("--bash",type=Path,default=Path(r"C:\Program Files\Git\bin\bash.exe"))
    args=parser.parse_args()
    validate(args.payload.resolve(),args.work.resolve(),args.pg_bin,args.bash,args.port)
