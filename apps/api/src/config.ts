import { z } from 'zod';

// docs/operations/deployment.md#configuration. Invalid settings stop the app at start-up.
const schema = z.object({
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, 'must be a postgresql:// URL'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3090),
  HOST: z.string().default('0.0.0.0'),
  PUBLIC_ORIGIN: z.url(),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  /** Comma-separated addresses/CIDRs whose X-Forwarded-For is trusted (Zoraxy's network). */
  TRUST_PROXY: z.string().default('127.0.0.1'),
  /** Only for local http:// development. Production cookies are always Secure. */
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  /** Login attempts per IP per 15 minutes. */
  LOGIN_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10_000).default(5),
  /** API requests per client per minute (static files are not counted). */
  API_RATE_LIMIT: z.coerce.number().int().min(10).max(100_000).default(300),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  /** Where the built web app lives; served at /. */
  WEB_DIST: z.string().optional(),
  MIGRATIONS_DIR: z.string().optional(),
  /** Progress photo folder (ADR-0010). A NAS bind mount in production. */
  PHOTOS_DIR: z.string().default('/data/photos'),
  APP_VERSION: z.string().default('dev'),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid configuration:\n${msg}`);
  }
  return parsed.data;
}
