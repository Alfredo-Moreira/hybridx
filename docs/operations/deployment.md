# Deployment

**Status:** Accepted (2026-12-02). Decision: [ADR-0007](../architecture/decisions/0007-nas-deployment.md).

## Topology

```mermaid
flowchart LR
    phone([Phone]) -- HTTPS --> cf[Cloudflare edge] -- tunnel --> cfd[cloudflared on NAS] --> zor[Zoraxy]
    zor -- "internal_public_apps" --> app[hybridx-app :3090]
    app -- nas-bridge --> pg[(postgres :5432<br/>db hybridx)]
    app -- bind mount --> photos[(/volume1/docker/hybridx/photos)]
    laptop([Claude Desktop on LAN]) -- "192.168.4.29:8770/mcp" --> mcp[hybridx-mcp :8770]
    mcp -- nas-bridge --> pg
    mac([Mac: build-and-push.sh]) -- push --> reg[(registry 192.168.4.29:5000)]
    reg -. pull .-> app & mcp
```

## Configuration

Settings live in `deploy/homelab/.env` (copy `deploy/homelab/.env.example`). The app validates them with zod at startup and refuses to boot when one is invalid.

| Variable              | Used by    | Example / rule                                                                                                                      |
| --------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `REGISTRY`            | build only | `192.168.4.29:5000` (stripped from the image)                                                                                       |
| `DATABASE_URL`        | app, mcp   | `postgresql://hybridx:<hex24>@postgres:5432/hybridx`                                                                                |
| `PUBLIC_ORIGIN`       | app        | `https://hybridx.moreiralabs.org`                                                                                                   |
| `SESSION_TTL_DAYS`    | app        | `30`                                                                                                                                |
| `TRUST_PROXY`         | app        | Zoraxy's Docker subnet, e.g. `172.16.0.0/12`                                                                                        |
| `MCP_AUTH_TOKEN`      | mcp        | ≥ 32 chars: `openssl rand -hex 32`                                                                                                  |
| `MCP_ALLOWED_ORIGINS` | mcp        | comma-separated; empty means requests with an Origin header are rejected                                                            |
| `LOG_LEVEL`           | both       | `info`                                                                                                                              |
| `API_RATE_LIMIT`      | app        | API requests per client per minute, default `300` (static files are not counted)                                                    |
| `PHOTOS_DIR`          | app        | `/data/photos` (default); the bind mount for progress photos ([ADR-0010](../architecture/decisions/0010-progress-photo-storage.md)) |

## First deploy

1. **Database:** `NAS_SSH=<user>@192.168.4.29 deploy/homelab/create-db-user.sh`. This creates the role and database from `DATABASE_URL` and enables `pg_trgm` (adapted from Trading).
1. **Photo folder:** on the NAS, `sudo mkdir -p /volume1/docker/hybridx/photos && sudo chown 1000:1000 /volume1/docker/hybridx/photos && sudo chmod 700 /volume1/docker/hybridx/photos`. Only `hybridx-app` mounts it.
1. **Build and push:** `deploy/homelab/build-and-push.sh`. This builds linux/amd64 and linux/arm64, pushes `:X.Y.Z` (from `VERSION`) and `:latest`, and updates the image tag in `deploy/homelab/docker-compose.homelab.yml`.
1. **Run:** paste `deploy/homelab/docker-compose.homelab.yml` into the UGOS Docker UI (project `hybridx`) and start it. Migrations and the exercise seed run when the app starts (idempotent).
1. **Owner account:** choose your own username (up to 64 characters) and run `docker exec -it hybridx-app node --env-file=/app/.env api/cli.js user:create <your-username>`. It asks for a password twice (at least 12 characters, not echoed). This is the only account: there is no sign-up page. `hybridx-mcp` waits until it exists, then starts listening; it never uses this username or password, only its own `MCP_AUTH_TOKEN`.
1. **Zoraxy:** add a proxy rule for `hybridx.moreiralabs.org` → `http://hybridx-app:3090`, with the uptime check on `/healthz`.
1. **Cloudflare:** add the tunnel public hostname `hybridx.moreiralabs.org` → Zoraxy. Optionally add a Cloudflare Access policy.
1. **Home-lab dashboard:** add a hybridx health check to `home-lab/config/homelab.yaml` (`${HYBRIDX_URL}/api/health`).
1. **MCP client:** see [MCP setup](../architecture/mcp.md#transport-and-auth).

## Upgrades

Bump `VERSION`, run `build-and-push.sh`, then paste the updated compose file into UGOS and recreate the containers. Migrations are forward-only and run when the app starts.

## Health

| Endpoint            | Meaning                          | Used by                                  |
| ------------------- | -------------------------------- | ---------------------------------------- |
| `GET /healthz`      | process up                       | Zoraxy uptime                            |
| `GET /api/health`   | DB reachable, migrations applied | Docker `HEALTHCHECK`, home-lab dashboard |
| `GET :8770/healthz` | MCP process up                   | Docker `HEALTHCHECK`                     |
