# 0007. Deploy on the home NAS: one image, two containers, behind Cloudflare Tunnel and Zoraxy

- **Status:** Accepted
- **Date:** 2026-12-02
- **Deciders:** Alfredo Moreira

## Context and problem statement

The MVP is personal and self-hosted. The owner's NAS (UGREEN DH4300 Plus, arm64, UGOS Pro) already runs other apps with a fixed pattern. How is hybridx deployed?

## Decision drivers

- Reuse the proven pattern from Trading, Ouril and home-lab
- arm64 target; build on the Mac
- Public HTTPS for the PWA; MCP LAN-only
- Hardened containers

## Considered options

1. Same pattern as the other repos: multi-arch image built on the Mac → private registry `192.168.4.29:5000` → compose pasted into the UGOS UI; Cloudflare Tunnel → Zoraxy → container
2. GitHub Actions self-hosted runner deploying automatically
3. Build on the NAS

## Decision outcome

Chosen option: **the existing pattern**:

- `deploy/homelab/build-and-push.sh` bakes `deploy/homelab/.env` into a `homelab` image target through a named build context.
- `hybridx-app` (no published ports; networks `internal_public_apps` + `nas-bridge`) and `hybridx-mcp` (`8770:8770` on the LAN; `nas-bridge`).
- Both containers: read-only, `cap_drop: ALL`, `no-new-privileges`, memory and PID limits, non-root.

### Consequences

- **Good:** consistent with the rest of the home lab; no CI access to the LAN needed.
- **Bad:** manual deploy step; secrets live in the private image (never push it to a public registry).
