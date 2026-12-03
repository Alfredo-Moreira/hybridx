// ADR-0005: argon2id passwords, server-side sessions, __Host- cookie.
import { createHash, randomBytes } from 'node:crypto';
import { sessions, users } from '@hybridx/db';
import type { Db } from '@hybridx/db';
import { hash, verify } from '@node-rs/argon2';
import { and, eq, gt, lt } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';

// OWASP Password Storage Cheat Sheet: argon2id, m=19 MiB, t=2, p=1.
const ARGON = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

export const COOKIE_SECURE_NAME = '__Host-hx_session';
/** `__Host-` requires Secure; local http dev uses a plain name. */
export const COOKIE_DEV_NAME = 'hx_session';

export const hashPassword = (password: string) => hash(password, ARGON);

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

// Verifying against a fixed hash when the user doesn't exist keeps timing the same.
let dummyHash: Promise<string> | null = null;

export async function verifyLogin(
  db: Db,
  username: string,
  password: string,
): Promise<string | null> {
  const [user] = await db.select().from(users).where(eq(users.username, username));
  dummyHash ??= hashPassword('not-the-password');
  const ok = await verify(user?.passwordHash ?? (await dummyHash), password).catch(() => false);
  return user && ok ? user.id : null;
}

export async function createSession(
  db: Db,
  userId: string,
  ttlDays: number,
): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + ttlDays * 86_400_000);
  await db
    .insert(sessions)
    .values({ id: sha256(token), userId, expiresAt: expiresAt.toISOString() });
  // Opportunistic clean-up of expired sessions.
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date().toISOString()));
  return { token, expiresAt };
}

/** The user for a session token, sliding the expiry forward when it's past half-life. */
export async function resolveSession(
  db: Db,
  token: string,
  ttlDays: number,
): Promise<string | null> {
  const id = sha256(token);
  const now = new Date();
  const [s] = await db
    .select()
    .from(sessions)
    .where(and(eq(sessions.id, id), gt(sessions.expiresAt, now.toISOString())));
  if (!s) return null;
  const remaining = Date.parse(s.expiresAt) - now.getTime();
  if (remaining < (ttlDays * 86_400_000) / 2) {
    await db
      .update(sessions)
      .set({ expiresAt: new Date(now.getTime() + ttlDays * 86_400_000).toISOString() })
      .where(eq(sessions.id, id));
  }
  return s.userId;
}

export async function deleteSession(db: Db, token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.id, sha256(token)));
}

export async function createUser(db: Db, username: string, password: string): Promise<string> {
  // Same rule as the login form, so the account can always sign in.
  if (username !== username.trim() || username.length < 1 || username.length > 64)
    throw new Error('Username must be 1–64 characters with no leading or trailing spaces');
  if (password.length < 12) throw new Error('Password must be at least 12 characters');
  const id = uuidv7();
  await db.insert(users).values({ id, username, passwordHash: await hashPassword(password) });
  return id;
}

export async function setPassword(db: Db, username: string, password: string): Promise<void> {
  if (password.length < 12) throw new Error('Password must be at least 12 characters');
  const res = await db
    .update(users)
    .set({ passwordHash: await hashPassword(password) })
    .where(eq(users.username, username))
    .returning({ id: users.id });
  if (!res.length) throw new Error(`No user named ${username}`);
  // Changing the password signs out every device.
  await db.delete(sessions).where(eq(sessions.userId, res[0]!.id));
}
