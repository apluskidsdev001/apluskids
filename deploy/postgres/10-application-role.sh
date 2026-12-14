#!/bin/sh
set -eu
# Official postgres entrypoint runs this only for an empty data directory.
# The application role is not a cluster superuser and cannot create databases/roles.
export APLUS_APP_PASSWORD="$(cat /run/secrets/db_password)"
psql -X --username "$POSTGRES_USER" --dbname postgres --set ON_ERROR_STOP=1 <<'SQL'
\getenv app_password APLUS_APP_PASSWORD
CREATE ROLE aplus_app LOGIN PASSWORD :'app_password' NOSUPERUSER NOCREATEDB NOCREATEROLE;
CREATE DATABASE aplus_kids OWNER aplus_app;
REVOKE ALL ON DATABASE aplus_kids FROM PUBLIC;
GRANT CONNECT ON DATABASE aplus_kids TO aplus_app;
SQL
unset APLUS_APP_PASSWORD
