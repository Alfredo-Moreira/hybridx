# 0005. Single-user password auth with server-side sessions

- **Status:** Accepted
- **Date:** 2026-12-02
- **Deciders:** Alfredo Moreira, Claude

## Context and problem statement

The web app is public at `hybridx.moreiralabs.org` (so it works at the gym). The MVP has one user. How does the owner sign in?

## Decision drivers

- Strong enough for internet exposure
- No third-party identity provider needed for a personal app
- Works as an installed PWA on iOS and Android
- Room to grow to passkeys or multiple users

## Considered options

1. Username + argon2id password, server-side sessions in Postgres, httpOnly cookie
2. OAuth (Google) only
3. Cloudflare Access only, no app auth

## Decision outcome

Chosen option: **argon2id password + server-side sessions**:

- A random 32-byte session token; only its SHA-256 is stored.
- Cookie `__Host-hx_session`: HttpOnly, Secure, SameSite=Strict, 30-day sliding expiry.
- Login limited to 5 attempts per 15 min per IP, with the same delay and error for "no such user" and "wrong password".
- The owner account is created with a CLI command (`pnpm --filter @hybridx/api user:create`), never through a public sign-up.

The owner may add Cloudflare Access in front as defence in depth.

### Consequences

- **Good:** self-contained; sessions can be revoked; no external dependency.
- **Bad:** a password to manage; passkeys deferred to phase 2.
