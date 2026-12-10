import { z } from 'zod';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(5000),
  /** mysql://… — TLS rules are enforced by createPrismaClient (@mistri/db). */
  DATABASE_URL: z.string().min(1),
  /** Keep small: TiDB Serverless and shared hosting limit connections. */
  DB_CONNECTION_LIMIT: z.coerce.number().int().min(1).max(50).default(5),
  /** Comma-separated browser origins allowed by CORS, e.g. "https://mistri247.com". Empty = none. */
  CORS_ORIGINS: z
    .string()
    .default('')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    )
    .pipe(z.array(z.url())),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
  /** HS256 key for access tokens. Generate with: node -e "console.log(crypto.randomBytes(48).toString('base64url'))" */
  JWT_ACCESS_SECRET: z.string().min(32, 'must be at least 32 characters'),
  /** bcrypt work factor. 10 ≈ 70 ms per hash; Hostinger has one CPU core. */
  BCRYPT_COST: z.coerce.number().int().min(10).max(14).default(10),
});

export type Env = z.infer<typeof envSchema>;

/** Parse and validate the environment. Throws (so the process does not start) when anything is wrong. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid environment variables:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
