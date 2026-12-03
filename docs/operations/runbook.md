# Runbook

**Status:** Draft (2026-12-02)

| Symptom                           | Check                                                              | Fix                                                                                                |
| --------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Site down (502 from Zoraxy)       | `docker ps` (is `hybridx-app` healthy?), `docker logs hybridx-app` | Restart the container; if config validation failed, fix `.env`, rebuild and push                   |
| `/api/health` returns 503         | Postgres container up? `DATABASE_URL` reachable on `nas-bridge`?   | Start `postgres`; check that the role and password match (re-run `create-db-user.sh`)              |
| Can't log in, "too many attempts" | Rate limit (15 min window)                                         | Wait, or restart the app (limits are in memory)                                                    |
| Forgot password                   | —                                                                  | `docker exec -it hybridx-app node apps/api/dist/cli.js user:password <username>`                   |
| MCP client 401                    | Token in the client matches `MCP_AUTH_TOKEN`?                      | Fix the client header; rotate: new token in `.env`, rebuild, redeploy                              |
| MCP client 403                    | The client sends an `Origin` not in `MCP_ALLOWED_ORIGINS`          | Add the origin, or use a client that sends none (Claude Desktop through `mcp-remote` sends none)   |
| Workout shows "kept newer copy"   | Edited on two devices                                              | Expected (last write wins by version); re-enter the lost change                                    |
| PWA not updating                  | Old service worker                                                 | Pull to refresh twice, or Settings → "Check for update"                                            |
| Migration failed at start-up      | `docker logs hybridx-app`                                          | Restore the latest dump ([backup and restore](backup-and-restore.md)), fix the migration, redeploy |
