#!/usr/bin/env bash
# Create (or update) hybridx's Postgres user and database on the NAS Postgres.
# Adapted from the Trading repo's script; it also enables pg_trgm (exercise search).
#
# The username, password and database come from DATABASE_URL in deploy/homelab/.env
# (postgresql://USER:PASSWORD@postgres:5432/hybridx), the same value baked into the image,
# so they can't drift apart. Nothing secret lives in this file; it is safe to commit.
#
#   deploy/homelab/create-db-user.sh
#
# From the Mac, without copying .env anywhere (asks for the NAS password once, and reuses it
# for sudo if your NAS user needs sudo for Docker):
#   NAS_SSH=<user>@192.168.4.29 deploy/homelab/create-db-user.sh
#
# Or wherever the `docker` CLI already reaches the NAS Postgres (on the NAS next to a copy of
# .env, or with DOCKER_HOST=ssh://... and an SSH key).
#
# Optional overrides (environment):
#   NAS_SSH        user@host: run Docker on the NAS over one SSH connection
#   PG_CONTAINER   the Postgres container (default: postgres)
#   PG_ADMIN_USER  a superuser inside it (default: postgres)
#   ENV_FILE       another .env (default: deploy/homelab/.env)
#
# Safe to re-run: an existing user gets the password from .env (rotation), an existing
# database is left alone. The database password never appears in arguments, the process
# list, temp files, psql output or the server's statement log. The NAS password is read
# without echo and kept only in this script's environment while it runs.
#
# Don't add `set -x`: it would print the password.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ENV_FILE="${ENV_FILE:-${HERE}/.env}"
PG_CONTAINER="${PG_CONTAINER:-postgres}"
PG_ADMIN_USER="${PG_ADMIN_USER:-postgres}"
NAS_SSH="${NAS_SSH:-}"

fail() {
  echo "error: $*" >&2
  exit 1
}

# Read one KEY=value from .env without executing the file.
env_value() {
  grep -E "^${1}=" "${ENV_FILE}" 2>/dev/null | tail -n 1 | cut -d= -f2- || true
}

# Decode %XX escapes (a password with @ : / # must be URL-encoded in DATABASE_URL).
url_decode() {
  local s="${1//\\/\\\\}"
  printf '%b' "${s//%/\\x}"
}

# Quote a value for psql's \set: inside '...', a backslash is \\ and a quote is ''.
psql_quote() {
  local q="'"
  local s="${1//\\/\\\\}"
  printf "'%s'" "${s//${q}/${q}${q}}"
}

[ -f "${ENV_FILE}" ] || fail "${ENV_FILE} not found. Copy .env.example to .env and fill it in."

DATABASE_URL="$(env_value DATABASE_URL)"
[[ "${DATABASE_URL}" =~ ^postgres(ql)?://([^:@/]+):(.+)@([^@/]+)/([^/?]+)(\?.*)?$ ]] \
  || fail "DATABASE_URL must look like postgresql://USER:PASSWORD@postgres:5432/hybridx"
DB_USER="$(url_decode "${BASH_REMATCH[2]}")"
DB_PASSWORD="$(url_decode "${BASH_REMATCH[3]}")"
DB_NAME="$(url_decode "${BASH_REMATCH[5]}")"

[ "${DB_USER}" != "USER" ] && [ "${DB_PASSWORD}" != "PASSWORD" ] \
  || fail "DATABASE_URL still has the USER/PASSWORD placeholders from .env.example"
[[ "${DB_USER}" =~ ^[a-z_][a-z0-9_]*$ ]] || fail "the user in DATABASE_URL must be lowercase letters, digits, _"
[[ "${DB_NAME}" =~ ^[a-z_][a-z0-9_]*$ ]] || fail "the database in DATABASE_URL must be lowercase letters, digits, _"
[ "${DB_USER}" != "${PG_ADMIN_USER}" ] || fail "use a dedicated user for the app, not ${PG_ADMIN_USER}"
[ "${#DB_PASSWORD}" -ge 24 ] || fail "the DATABASE_URL password must be at least 24 characters (openssl rand -hex 24)"
# These go into a remote shell command with NAS_SSH, so keep them to plain names.
[[ "${PG_CONTAINER}" =~ ^[A-Za-z0-9_.-]+$ ]] || fail "PG_CONTAINER must be a plain container name"
[[ "${PG_ADMIN_USER}" =~ ^[A-Za-z0-9_]+$ ]] || fail "PG_ADMIN_USER must be a plain user name"

# dk ARGS...: run `docker ARGS` locally, or on the NAS over the shared SSH connection.
# With SUDO=yes, the NAS password is the first line of stdin, which `sudo -S` consumes;
# -k makes sudo always read it, so it can never fall through to the command's stdin.
SUDO=no
if [ -n "${NAS_SSH}" ]; then
  read -r -s -p "Password for ${NAS_SSH} (SSH and sudo; empty if you use a key): " NAS_PASSWORD
  echo
  export NAS_PASSWORD
  WORK="$(mktemp -d)"
  CTL="${WORK}/ctl"
  # ssh asks this helper for the password; the helper holds no secret, it reads the variable.
  # shellcheck disable=SC2016 # the helper expands $NAS_PASSWORD itself, at run time
  printf '#!/bin/sh\nprintf "%%s\\n" "$NAS_PASSWORD"\n' > "${WORK}/askpass"
  chmod 700 "${WORK}/askpass"
  cleanup() {
    ssh -S "${CTL}" -O exit "${NAS_SSH}" &>/dev/null || true
    rm -rf "${WORK}"
  }
  trap cleanup EXIT
  SSH_ASKPASS="${WORK}/askpass" SSH_ASKPASS_REQUIRE=force \
    ssh -o ConnectTimeout=10 -o NumberOfPasswordPrompts=1 -fN -M -S "${CTL}" "${NAS_SSH}" \
    || fail "can't SSH to ${NAS_SSH} (wrong password, or SSH is off on the NAS)"
  remote() { ssh -S "${CTL}" "${NAS_SSH}" "$@"; }
  dk() {
    if [ "${SUDO}" = yes ]; then
      { printf '%s\n' "${NAS_PASSWORD}"; cat; } | remote "sudo -k -S -p '' docker $*"
    else
      remote "docker $*"
    fi
  }
  if remote "docker info" &>/dev/null; then
    :
  elif remote "sudo -k -n true" &>/dev/null; then
    remote() { ssh -S "${CTL}" "${NAS_SSH}" "sudo $*"; }   # passwordless sudo
  elif printf '%s\n' "${NAS_PASSWORD}" | remote "sudo -k -S -p '' docker info" &>/dev/null; then
    SUDO=yes
  else
    fail "${NAS_SSH} can't run docker, even with sudo"
  fi
  echo "==> Connected to ${NAS_SSH}$([ "${SUDO}" = yes ] && echo " (docker via sudo)")"
else
  dk() { docker "$@"; }
  dk info &>/dev/null < /dev/null \
    || fail "can't reach Docker${DOCKER_HOST:+ at ${DOCKER_HOST}} (or set NAS_SSH=<user>@<nas>)"
fi

dk inspect "${PG_CONTAINER}" &>/dev/null < /dev/null \
  || fail "no container named ${PG_CONTAINER} (docker ps lists them; set PG_CONTAINER)"

echo "==> Postgres container: ${PG_CONTAINER} (as ${PG_ADMIN_USER})"
echo "    user:     ${DB_USER} (password from .env)"
echo "    database: ${DB_NAME} (owned by ${DB_USER})"
read -r -p "Create or update them? [y/N] " answer
[[ "${answer}" =~ ^[Yy]$ ]] || { echo "Nothing changed."; exit 0; }

# Everything, the password included, goes to psql on stdin.
{
  cat <<'SQL'
\set ON_ERROR_STOP on
\set QUIET on
\set VERBOSITY terse
\set SHOW_CONTEXT never
-- Keep the password out of the server log for this session.
SET log_statement = 'none';
SET log_min_error_statement = 'panic';
SQL
  printf '\\set app_user %s\n' "$(psql_quote "${DB_USER}")"
  printf '\\set app_password %s\n' "$(psql_quote "${DB_PASSWORD}")"
  printf '\\set app_db %s\n' "$(psql_quote "${DB_NAME}")"
  cat <<'SQL'
SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', :'app_user', :'app_password')
 WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app_user') \gexec
SELECT format('ALTER ROLE %I WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD %L',
              :'app_user', :'app_password') \gexec
SELECT format('CREATE DATABASE %I OWNER %I', :'app_db', :'app_user')
 WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'app_db') \gexec
-- Only the app user (and superusers) may connect to its database.
SELECT format('REVOKE CONNECT, TEMPORARY ON DATABASE %I FROM PUBLIC', :'app_db') \gexec
SELECT format('GRANT CONNECT, TEMPORARY ON DATABASE %I TO %I', :'app_db', :'app_user') \gexec
SQL
} | dk exec -i "${PG_CONTAINER}" psql -U "${PG_ADMIN_USER}" -d postgres -X -q

# pg_trgm is trusted (PG 13+), but creating it here avoids depending on that.
echo 'CREATE EXTENSION IF NOT EXISTS pg_trgm;' \
  | dk exec -i "${PG_CONTAINER}" psql -U "${PG_ADMIN_USER}" -d "${DB_NAME}" -X -q

echo "==> Done. ${DB_USER} can connect to ${DB_NAME}; hybridx-app creates its tables on first start."
