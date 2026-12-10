#!/bin/sh
# Creates each database with two roles: <name>_owner (migrations) and <name>_app (the app).
# Runs once, when the data volume is first created.
set -eu

create_database() {
  name="$1"
  owner_password="$2"
  app_password="$3"
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
    -v db="${name}_db" -v owner="${name}_owner" -v app="${name}_app" \
    -v owner_password="$owner_password" -v app_password="$app_password" <<'SQL'
CREATE ROLE :"owner" LOGIN PASSWORD :'owner_password';
CREATE ROLE :"app" LOGIN PASSWORD :'app_password';

CREATE DATABASE :"db" OWNER :"owner";
REVOKE ALL ON DATABASE :"db" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"db" TO :"app";

\connect :"db"
ALTER SCHEMA public OWNER TO :"owner";
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO :"app";
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner" IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO :"app";
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner" IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO :"app";
SQL
  echo "[init] ${name}_db ready"
}

create_database auth "$AUTH_OWNER_PASSWORD" "$AUTH_APP_PASSWORD"
create_database session "$SESSION_OWNER_PASSWORD" "$SESSION_APP_PASSWORD"
create_database engagement "$ENGAGEMENT_OWNER_PASSWORD" "$ENGAGEMENT_APP_PASSWORD"
