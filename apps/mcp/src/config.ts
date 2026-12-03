import { z } from 'zod';

const schema = z.object({
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, 'must be a postgresql:// URL'),
  MCP_PORT: z.coerce.number().int().min(1).max(65535).default(8770),
  MCP_HOST: z.string().default('0.0.0.0'),
  MCP_AUTH_TOKEN: z.string().min(32, 'must be at least 32 characters (openssl rand -hex 32)'),
  /** Comma-separated origins allowed to call /mcp. Requests without an Origin header pass. */
  MCP_ALLOWED_ORIGINS: z
    .string()
    .default('')
    .transform((s) =>
      s
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  MCP_USER: z.string().min(1),
  MCP_RATE_LIMIT_PER_MIN: z.coerce.number().int().min(1).default(120),
  APP_VERSION: z.string().default('dev'),
});

export type McpConfig = z.infer<typeof schema>;

export function loadMcpConfig(env: NodeJS.ProcessEnv = process.env): McpConfig {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    throw new Error(
      `Invalid configuration:\n${parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n')}`,
    );
  }
  return parsed.data;
}
