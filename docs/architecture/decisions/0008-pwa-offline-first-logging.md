# 0008. PWA with an offline-first workout document and an outbox

- **Status:** Accepted
- **Date:** 2026-12-02
- **Deciders:** Alfredo Moreira, Claude

## Context and problem statement

Gyms often have poor signal. Losing a logged set is unacceptable, and logging must feel instant. How does the client handle connectivity?

## Decision drivers

- Instant feedback when ticking off a set
- No lost data and no duplicates on reconnect
- Single user, so concurrent edits from different devices are rare
- Keep it simple

## Considered options

1. The workout in progress as a client-owned document (UUIDv7 id) in IndexedDB; an outbox `PUT`s the whole document; last write wins, with a version number
2. Per-set POSTs with a retry queue
3. A full sync engine (CRDT, e.g. Automerge or Replicache)

## Decision outcome

Chosen option: **document + outbox**:

- The workout in progress stays on the device; it's queued for the server when finished.
- `PUT /api/workouts/:id` is idempotent and replaces that workout's blocks and sets in one transaction.
- The server accepts the write when the client's `version` is ≥ the stored version. Otherwise it returns 409 with the server copy, and the client shows a "kept newer copy" notice.
- The service worker precaches the app shell. API reads are network-first with a cache fallback, so history is viewable offline.

### Consequences

- **Good:** simple, robust, idempotent; easy to test.
- **Bad:** whole-document writes are larger than deltas (fine at workout size, under 50 KB); editing on two devices at once loses one side; a workout in progress exists only on the phone that started it.
