# 0010. Store progress photos on a private NAS volume behind the API

- **Status:** Accepted
- **Date:** 2026-12-02
- **Deciders:** Owner, Claude

## Context and problem statement

The athlete takes before and after photos for each training block ([profile and body](../../product/features/profile-and-body.md)). Photos are the most sensitive data in hybridx. Where do the image bytes live, and how are they served? An S3-style object store on the NAS was suggested "if necessary".

## Decision drivers

- Privacy: photos must never be public, never go through the MCP server, and never carry location metadata.
- One user, a few photos a month (about 3 poses × 2 phases per 4-week block, under 1 MB each).
- The NAS already runs the app container read-only, with no spare RAM to waste (ADR-0007).
- Backups must be simple: one folder next to the database dump.
- Keep a path to object storage if the app ever has many users.

## Considered options

1. Files on a NAS bind mount, served only by the API behind the session cookie, with a storage interface in `packages/core`.
2. An S3-compatible container on the NAS (Garage or SeaweedFS), with the API using presigned URLs.
3. Image bytes in Postgres (`bytea`).

## Decision outcome

Chosen option: **1, files on a NAS bind mount behind the API**, because it fits a single user with a few hundred photos. It adds no new service, port or credentials, and the backup is one folder. Object storage isn't necessary at this scale.

`packages/core` talks to a `PhotoStore` interface (`put`, `get`, `remove`). The only implementation today is `FsPhotoStore`, rooted at `PHOTOS_DIR`. An S3 implementation can replace it later without touching the API or the web app.

Rules:

- Keys are server-generated (`<user id>/<photo id>.jpg`, both UUIDs). No client input reaches a path, so there is no path traversal.
- The browser shrinks each photo to at most 1600 px and re-encodes it as JPEG, which drops EXIF. The server checks it is a real JPEG and strips any APP1–APP15 segments again (EXIF, XMP, GPS) before writing.
- Uploads are capped at 5 MB and are rate-limited.
- Photos are served from `GET /api/photos/:id` only to their owner, with `Cache-Control: private, no-store`. The service worker never caches them.
- The MCP server has no photo tools or resources (ADR-0004 stays as it is). Exports list photo metadata but not the images.
- Deleting a photo from the app removes both the row and the file.

### Consequences

- **Good:** no new container, no extra secrets, and nothing listening on a new port. It works the same in dev (a local folder) and on the NAS.
- **Good:** backup is `pg_dump` plus a copy of one folder.
- **Bad:** the photo folder sits outside Postgres, so a restore has to bring both back from the same night ([backup and restore](../../operations/backup-and-restore.md)).
- **Bad:** files on the NAS are not encrypted by the app. They rely on NAS volume encryption and permissions (owner `1000:1000`, mode `700`).

## Pros and cons of the options

### Files on a NAS bind mount behind the API

- Good, because it is the simplest thing that meets the privacy rules.
- Good, because the API already owns auth, so access control lives in one place.
- Bad, because the files have to be backed up separately from the database.

### S3-compatible container (Garage or SeaweedFS)

- Good, because it scales to many users and supports presigned URLs.
- Bad, because it means another service on the NAS: RAM, updates, access keys and a new port to protect.
- Bad, because presigned URLs leak photos to anyone holding the link until it expires.
- Bad, because MinIO's community edition is no longer a safe default, and the alternatives are less familiar.

### Postgres `bytea`

- Good, because one backup covers everything.
- Bad, because it bloats the shared NAS Postgres and its dumps, and other apps share that instance.

## More information

- Revisit if hybridx becomes multi-user (roadmap): add an S3 `PhotoStore` backed by Garage on the NAS, and supersede this ADR.
- [Threat model](../../security/threat-model.md) T16–T17 cover photo leaks and malicious uploads.
