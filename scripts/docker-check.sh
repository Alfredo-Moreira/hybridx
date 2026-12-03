#!/usr/bin/env bash
# Build the runtime image and boot it the way the NAS does (read-only, no capabilities), against
# a throwaway Postgres. Checks: non-root, no .env baked in, /api/health, the web app, a photo
# upload into the mounted photo folder (ADR-0010), MCP auth.
#   scripts/docker-check.sh
set -euo pipefail

IMAGE="hybridx:check"
NET="hybridx-check"
TOKEN="$(openssl rand -hex 32)"

cleanup() {
  docker rm -f hx-check-app hx-check-mcp hx-check-db >/dev/null 2>&1 || true
  docker network rm "${NET}" >/dev/null 2>&1 || true
}
trap cleanup EXIT
fail() { echo "FAIL: $*" >&2; docker logs hx-check-app 2>&1 | tail -30 >&2 || true; exit 1; }

echo "==> Building ${IMAGE}"
docker build -q --target runtime -t "${IMAGE}" . >/dev/null

echo "==> Image runs as a non-root user and holds no .env"
[ "$(docker run --rm --entrypoint id "${IMAGE}" -u)" != "0" ] || fail "image runs as root"
if docker run --rm --entrypoint sh "${IMAGE}" -c 'test -e /app/.env'; then fail ".env inside the image"; fi

echo "==> Starting Postgres and the app (read-only)"
docker network create "${NET}" >/dev/null
docker run -d --name hx-check-db --network "${NET}" -e POSTGRES_USER=hybridx -e POSTGRES_PASSWORD=check -e POSTGRES_DB=hybridx postgres:16-alpine >/dev/null
for _ in $(seq 1 30); do docker exec hx-check-db pg_isready -U hybridx -d hybridx >/dev/null 2>&1 && break; sleep 1; done

COMMON=(--network "${NET}" --read-only --tmpfs /tmp:size=16m --cap-drop ALL --security-opt no-new-privileges:true
  -e DATABASE_URL=postgresql://hybridx:check@hx-check-db:5432/hybridx -e PUBLIC_ORIGIN=https://hybridx.example.test
  -e MCP_AUTH_TOKEN="${TOKEN}" -e MCP_USER=checker)
# The photo folder stands in for the NAS bind mount: owned by the node user, mode 700.
docker run -d --name hx-check-app "${COMMON[@]}" --tmpfs /data/photos:uid=1000,gid=1000,mode=700 \
  -p 127.0.0.1:13090:3090 "${IMAGE}" >/dev/null

for _ in $(seq 1 40); do curl -fsS http://127.0.0.1:13090/api/health >/dev/null 2>&1 && break; sleep 1; done
curl -fsS http://127.0.0.1:13090/api/health | grep -q '"ok":true' || fail "/api/health"
curl -fsS http://127.0.0.1:13090/ | grep -q '<div id="root">' || fail "web app not served"
curl -fsS -I http://127.0.0.1:13090/ | grep -qi "content-security-policy" || fail "missing CSP header"

echo "==> Owner account via the CLI"
docker exec -e HYBRIDX_PASSWORD=check-password-123 hx-check-app node api/cli.js user:create checker </dev/null >/dev/null || fail "user:create"

echo "==> Photo upload works on the read-only container"
API=http://127.0.0.1:13090/api
JSON=(-H 'content-type: application/json' -H 'x-requested-with: hybridx')
SESSION="$(curl -fsS -D - -o /dev/null "${JSON[@]}" -d '{"username":"checker","password":"check-password-123"}' "${API}/auth/login" |
  grep -i '^set-cookie:' | sed -E 's/^[Ss]et-[Cc]ookie: ([^;]+);.*/\1/')"
[ -n "${SESSION}" ] || fail "login"
PLAN_ID="$(curl -fsS "${JSON[@]}" -H "cookie: ${SESSION}" -d '{"startDate":"2026-01-05","weeks":4}' "${API}/plans/generate" |
  sed -E 's/^\{"id":"([^"]+)".*/\1/')"
PHOTO="$(curl -fsS -H 'content-type: image/jpeg' -H 'x-requested-with: hybridx' -H "cookie: ${SESSION}" \
  --data-binary @packages/core/test/fixtures/grey-8x6.jpg \
  "${API}/photos?planId=${PLAN_ID}&phase=before&pose=front&takenOn=2026-01-05")" || fail "photo upload"
PHOTO_ID="$(echo "${PHOTO}" | sed -E 's/^\{"id":"([^"]+)".*/\1/')"
curl -fsS -H "cookie: ${SESSION}" -o /dev/null "${API}/photos/${PHOTO_ID}" || fail "photo read"

echo "==> MCP server rejects bad tokens and answers good ones"
docker run -d --name hx-check-mcp "${COMMON[@]}" -p 127.0.0.1:18770:8770 "${IMAGE}" node --env-file-if-exists=/app/.env mcp/main.js >/dev/null
for _ in $(seq 1 20); do curl -fsS http://127.0.0.1:18770/healthz >/dev/null 2>&1 && break; sleep 1; done
BODY='{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"check","version":"1"}}}'
H=(-H 'content-type: application/json' -H 'accept: application/json, text/event-stream')
[ "$(curl -s -o /dev/null -w '%{http_code}' "${H[@]}" -d "${BODY}" http://127.0.0.1:18770/mcp)" = "401" ] || fail "MCP accepted a request without a token"
curl -fsS "${H[@]}" -H "authorization: Bearer ${TOKEN}" -d "${BODY}" http://127.0.0.1:18770/mcp | grep -q 'hybridx' || fail "MCP initialize"

echo "==> All image checks passed"
