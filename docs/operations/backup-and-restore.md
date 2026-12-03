# Backup and restore

**Status:** Draft (2026-12-02). The NAS-wide Postgres backup schedule belongs to the home lab; this page covers what hybridx needs on top.

## Backup

| What            | How                                                                                                  | Frequency            |
| --------------- | ---------------------------------------------------------------------------------------------------- | -------------------- |
| Database        | `pg_dump -Fc hybridx` from the shared Postgres container into `/volume1/backups/hybridx/`            | Daily, keep 14       |
| Progress photos | `rsync -a /volume1/docker/hybridx/photos/ /volume1/backups/hybridx/photos/` (same night as the dump) | Daily                |
| Portable export | `GET /api/export.json` from the web app (Settings → Export)                                          | Before every upgrade |

Example (run on the NAS, or over `NAS_SSH` like `create-db-user.sh`):

```bash
docker exec postgres pg_dump -U postgres -Fc hybridx > /volume1/backups/hybridx/hybridx-$(date +%F).dump
```

## Restore

```bash
docker exec -i postgres pg_restore -U postgres -d hybridx --clean --if-exists < hybridx-YYYY-MM-DD.dump
```

Restore the photo folder from the same night (rows and files must match), keeping ownership:

```bash
rsync -a /volume1/backups/hybridx/photos/ /volume1/docker/hybridx/photos/ && chown -R 1000:1000 /volume1/docker/hybridx/photos
```

Then restart `hybridx-app` so migrations check the schema version.

The JSON export holds photo metadata only, never the images ([ADR-0010](../architecture/decisions/0010-progress-photo-storage.md)).

## Open questions

- Should the NAS backup job be added to home-lab's scheduler, or should hybridx ship a sidecar? Owner to decide.
- Off-site copy (cloud bucket) for the dump.
