"""HTTP smoke test using only a clone of the isolated validation database.

Run after validate_snapshot.py and a frontend standalone production build.
No provider messages, live DB access, public listeners, or real accounts are used.
"""
from __future__ import annotations
import argparse
import base64
import hashlib
import json
import os
import re
from pathlib import Path
import secrets
import shutil
import subprocess
import time
import urllib.request
import uuid
import psycopg
from psycopg import sql
from argon2 import PasswordHasher
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from prepare_release import PROJECT, API, write_json


def smoke(payload, validation, node, caddy, pg_bin):
    logs = validation / "logs"
    environment = os.environ.copy()
    environment["PGPASSWORD"] = (validation / "postgres-password").read_text(encoding="ascii")
    environment["PGCLIENTENCODING"] = "UTF8"
    cluster = validation / "postgres-data"
    pg_ctl = pg_bin / ("pg_ctl.exe" if os.name == "nt" else "pg_ctl")
    processes, streams = [], []
    result = {"live_database_accessed": False, "provider_messages_sent": False}
    def command(arguments, log, env=environment, cwd=PROJECT):
        stream = (logs / log).open("wb")
        streams.append(stream)
        process = subprocess.Popen(arguments, env=env, cwd=cwd, stdout=stream, stderr=subprocess.STDOUT)
        processes.append(process)
        return process
    def get(path, data=None, headers=None):
        request = urllib.request.Request("http://127.0.0.1:18080" + path,
                                         data=json.dumps(data).encode() if data is not None else None,
                                         headers={"Content-Type": "application/json", "Origin": "https://aplustv.lk", **(headers or {})})
        with urllib.request.urlopen(request, timeout=30) as response:
            return response.status, response.headers, response.read()
    def wait(url, processes_to_check):
        for _ in range(180):
            if any(p.poll() is not None for p in processes_to_check):
                raise RuntimeError("Smoke-test service exited; inspect the private logs")
            try:
                with urllib.request.urlopen(url, timeout=2) as response:
                    if response.status == 200:
                        return
            except OSError:
                pass
            time.sleep(0.5)
        raise RuntimeError("Smoke-test service did not become healthy")
    started = False
    try:
        with (logs / "smoke-pg-start.log").open("wb") as log:
            subprocess.run([str(pg_ctl), "-D", str(cluster), "-l", str(logs / "postgres.log"), "-o",
                            "-h 127.0.0.1 -p 55441", "-w", "start"], env=environment, check=True, stdout=log, stderr=subprocess.STDOUT)
        started = True
        connect = dict(host="127.0.0.1", port=55441, user="postgres", password=environment["PGPASSWORD"])
        database = "ovh_http_smoke_" + secrets.token_hex(4)
        with psycopg.connect(**connect, dbname="postgres", autocommit=True) as admin:
            admin.execute(sql.SQL("CREATE DATABASE {} TEMPLATE final_restored OWNER aplus_app").format(sql.Identifier(database)))
        password = secrets.token_urlsafe(28) + "aA9!"
        email = f"ovh-smoke-{uuid.uuid4()}@example.test"
        with psycopg.connect(**connect, dbname=database) as db:
            fixture_id = db.execute("""INSERT INTO users(public_id,account_holder_name,email,phone_e164,password_hash,status,
                email_verified_at,credentials_changed_at,updated_at) VALUES (%s,'Private deployment smoke test',%s,%s,%s,
                'ACTIVE',now(),now(),now()) RETURNING id""", [uuid.uuid4(), email,
                "+9477" + str(secrets.randbelow(10_000_000)).zfill(7), PasswordHasher().hash(password)]).fetchone()[0]
            db.execute("INSERT INTO user_roles(user_id,role_id) SELECT %s,id FROM roles WHERE name='ROLE_USER'", [fixture_id])
            key = hashlib.sha256((payload / "private/secrets/whatsapp_encryption_secret").read_bytes()).digest()
            decrypted = 0
            for row in db.execute("SELECT access_token_encrypted,webhook_verify_token_encrypted,app_secret_encrypted FROM kids_champ_whatsapp_config"):
                for encrypted in row:
                    if encrypted:
                        iv, ciphertext = encrypted.split(".", 1)
                        AESGCM(key).decrypt(base64.b64decode(iv), base64.b64decode(ciphertext), None)
                        decrypted += 1
            result["stored_whatsapp_credentials_decrypted"] = decrypted
        api_environment = environment.copy()
        api_environment.update({"DB_URL": f"jdbc:postgresql://127.0.0.1:55441/{database}", "DB_USERNAME": "aplus_app",
            "DB_PASSWORD": (payload / "private/secrets/db_password").read_text(encoding="utf-8"),
            "JWT_SECRET": (payload / "private/secrets/jwt_secret").read_text(encoding="utf-8"),
            "WHATSAPP_ENCRYPTION_SECRET": (payload / "private/secrets/whatsapp_encryption_secret").read_text(encoding="utf-8"),
            "SPRING_CONFIG_IMPORT": "", "APLUS_LOCAL_CONFIG_IMPORT": "", "APLUS_BACKGROUND_WORK_ENABLED": "false",
            "SUPER_ADMIN_BOOTSTRAP_ENABLED": "false", "SERVER_ADDRESS": "127.0.0.1", "SERVER_PORT": "18081",
            "FRONTEND_ORIGIN": "https://aplustv.lk", "COOKIE_SECURE": "true", "MAIL_HOST": "127.0.0.1", "MAIL_PORT": "1"})
        for name in ("kids-champ", "advertisements", "special-events", "site-media"):
            api_environment["APLUS_" + name.upper().replace("-", "_") + "_STORAGE_PATH"] = str(validation / "restored-media" / name)
        # Launch the real JVM rather than the Windows Oracle javapath shim, so
        # cleanup terminates the service itself and cannot leave a child JVM.
        java_properties = subprocess.check_output(["java", "-XshowSettings:properties", "-version"], stderr=subprocess.STDOUT, text=True)
        java_home = re.search(r"^\s*java.home = (.+)$", java_properties, re.MULTILINE).group(1).strip()
        java = Path(java_home) / "bin" / ("java.exe" if os.name == "nt" else "java")
        api = command([str(java), "-jar", str(API / "target/aplus-kids-api-0.0.1-SNAPSHOT.jar")], "runtime-api.log", api_environment)
        wait("http://127.0.0.1:18081/api/v1/health", [api])
        web = payload / "aplus_kids_web"
        standalone = web / ".next/standalone"
        shutil.copytree(web / "public", standalone / "public", dirs_exist_ok=True)
        shutil.copytree(web / ".next/static", standalone / ".next/static", dirs_exist_ok=True)
        web_environment = environment.copy()
        web_environment.update({"PORT": "13000", "HOSTNAME": "127.0.0.1", "NODE_ENV": "production",
                                "API_INTERNAL_URL": "http://127.0.0.1:18081"})
        frontend = command([str(node), "server.js"], "runtime-web.log", web_environment, standalone)
        wait("http://127.0.0.1:13000/", [api, frontend])
        config = (PROJECT / "deploy/ovh/Caddyfile").read_text(encoding="utf-8")
        config = config.replace("{\n", "{\n\tadmin 127.0.0.1:20190\n", 1)
        config = config.replace("{$DOMAIN}", "http://127.0.0.1:18080").replace("{$ACME_EMAIL}", "validation@example.test")
        config = config.replace("api:8081", "127.0.0.1:18081").replace("web:3000", "127.0.0.1:13000")
        config_path = validation / "SmokeCaddyfile"
        config_path.write_text(config, encoding="utf-8")
        proxy = command([str(caddy), "run", "--config", str(config_path), "--adapter", "caddyfile"], "runtime-proxy.log")
        wait("http://127.0.0.1:18080/healthz", [api, frontend, proxy])
        for route in ("/", "/login/", "/info/", "/watch/", "/kids-champ/", "/api/v1/health"):
            assert get(route)[0] == 200
        result["public_page_and_api_routes"] = "6 passed through the production proxy configuration"
        status, headers, content = get("/api/v1/auth/login", {"login": email, "password": password, "rememberMe": False})
        assert status == 200 and json.loads(content)["accessToken"]
        cookie = headers["Set-Cookie"]
        assert "HttpOnly" in cookie and "Secure" in cookie and "SameSite=Lax" in cookie
        status, _, content = get("/api/v1/auth/refresh", {}, {"Cookie": cookie.split(";", 1)[0]})
        assert status == 200 and json.loads(content)["accessToken"]
        result["synthetic_account_login_refresh_and_secure_cookie"] = "passed"
        result["status"] = "passed"
    finally:
        for process in reversed(processes):
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=20)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait(timeout=10)
        for stream in streams:
            stream.close()
        if started:
            with (logs / "smoke-pg-stop.log").open("wb") as log:
                subprocess.run([str(pg_ctl), "-D", str(cluster), "-m", "fast", "-w", "stop"], env=environment, check=True, stdout=log, stderr=subprocess.STDOUT)
        result["temporary_services_stopped"] = True
        write_json(validation / "runtime-result.json", result)
        print(json.dumps(result, indent=2), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--payload", type=Path, required=True)
    parser.add_argument("--validation", type=Path, required=True)
    parser.add_argument("--node", type=Path, required=True)
    parser.add_argument("--caddy", type=Path, required=True)
    parser.add_argument("--pg-bin", type=Path, default=Path(r"C:\Program Files\PostgreSQL\18\bin"))
    args = parser.parse_args()
    smoke(args.payload.resolve(), args.validation.resolve(), args.node.resolve(), args.caddy.resolve(), args.pg_bin)
