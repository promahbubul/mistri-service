import { cronSecretSchema } from '@mistri/shared';
import { z } from 'zod';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

/** An empty value in .env means "not set". */
const optionalString = z
  .string()
  .optional()
  .transform((value) => value || undefined);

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
  /** Cloudinary (docs/STORAGE.md). Optional outside production: uploads answer 503 without them. */
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  /** Prefix of every public_id: mistri-dev, mistri-prod… */
  CLOUDINARY_FOLDER: z
    .string()
    .regex(/^[a-z0-9-]+$/, 'lowercase letters, digits and -')
    .default('mistri-dev'),
  /**
   * NID at rest (lib/nid-crypto.ts): 32 random bytes each, base64url. Optional outside production:
   * worker applications answer 503 without them. Generate each with:
   *   node -e "console.log(crypto.randomBytes(32).toString('base64url'))"
   */
  NID_ENCRYPTION_KEY: z
    .string()
    .refine((value) => Buffer.from(value, 'base64url').length === 32, 'must be 32 bytes, base64url')
    .optional(),
  NID_HASH_KEY: z
    .string()
    .refine((value) => Buffer.from(value, 'base64url').length >= 32, 'must be 32+ bytes, base64url')
    .optional(),
  /**
   * Optional. Expo push works without it; set it when "Enhanced push security" is on in the
   * Expo project (expo.dev → project → Credentials → Access token).
   */
  EXPO_ACCESS_TOKEN: z
    .string()
    .optional()
    .transform((value) => value || undefined),
  /**
   * The `X-Cron-Secret` hPanel cron sends to /internal/cron/<job>, 32+ characters. Optional
   * outside production: without it every cron call answers 401.
   */
  CRON_SECRET: z
    .string()
    .optional()
    .transform((value) => value || undefined)
    .pipe(cronSecretSchema.optional()),
  /**
   * SMTP for OTP emails (decision 0007), e.g. Hostinger: smtp.hostinger.com, 465, secure.
   * Optional outside production: without them emails are only logged (the code shows in the log).
   */
  SMTP_HOST: optionalString,
  SMTP_PORT: z.coerce.number().int().min(1).max(65_535).default(465),
  /** true = TLS from the start (port 465); false = STARTTLS (port 587). */
  SMTP_SECURE: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  SMTP_USER: optionalString,
  SMTP_PASS: optionalString,
  /** Sender shown to users, e.g. "মিস্ত্রী ২৪/৭ <no-reply@mistri247.com>". */
  MAIL_FROM: optionalString,
});

const CLOUDINARY_KEYS = [
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET',
] as const;

const SMTP_KEYS = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM'] as const;

export type Env = z.infer<typeof envSchema>;

/** Parse and validate the environment. Throws (so the process does not start) when anything is wrong. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema
    .superRefine((env, ctx) => {
      const set = CLOUDINARY_KEYS.filter((key) => env[key]);
      if (set.length === CLOUDINARY_KEYS.length) return;
      if (set.length > 0 || env.NODE_ENV === 'production') {
        for (const key of CLOUDINARY_KEYS.filter((k) => !env[k])) {
          ctx.addIssue({ code: 'custom', path: [key], message: 'set all three Cloudinary keys' });
        }
      }
      const nidKeys = [env.NID_ENCRYPTION_KEY, env.NID_HASH_KEY].filter(Boolean).length;
      if (nidKeys === 1 || (nidKeys === 0 && env.NODE_ENV === 'production')) {
        ctx.addIssue({
          code: 'custom',
          path: ['NID_ENCRYPTION_KEY'],
          message: 'set both NID_ENCRYPTION_KEY and NID_HASH_KEY',
        });
      }
      if (!env.CRON_SECRET && env.NODE_ENV === 'production') {
        ctx.addIssue({ code: 'custom', path: ['CRON_SECRET'], message: 'required in production' });
      }
      const smtpSet = SMTP_KEYS.filter((key) => env[key]);
      if (
        smtpSet.length !== SMTP_KEYS.length &&
        (smtpSet.length > 0 || env.NODE_ENV === 'production')
      ) {
        for (const key of SMTP_KEYS.filter((k) => !env[k])) {
          ctx.addIssue({ code: 'custom', path: [key], message: 'set all SMTP keys and MAIL_FROM' });
        }
      }
    })
    .safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid environment variables:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
