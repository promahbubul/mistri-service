import { cronSecretSchema } from '../contracts/index.ts';
import { z } from 'zod';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(5000),
  /** mysql://… — TLS rules are enforced by createPrismaClient (src/db). */
  DATABASE_URL: z.string().min(1),
  /** Keep small: Hostinger shared hosting limits connections. */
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
  /**
   * Addresses of our own servers that call the API for users (the website's Next.js server).
   * Requests through them get the user's IP from X-Forwarded-For; without this every web user
   * looks like the web server. Comma-separated exact IPs.
   */
  TRUSTED_PROXY_IPS: z
    .string()
    .default('')
    .transform((value) =>
      value
        .split(',')
        .map((ip) => ip.trim())
        .filter(Boolean),
    )
    .pipe(z.array(z.union([z.ipv4(), z.ipv6()]))),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
  /** HS256 key for access tokens. Generate with: node -e "console.log(crypto.randomBytes(48).toString('base64url'))" */
  JWT_ACCESS_SECRET: z.string().min(32, 'must be at least 32 characters'),
  /** bcrypt work factor. 10 ≈ 70 ms per hash; Hostinger has one CPU core. */
  BCRYPT_COST: z.coerce.number().int().min(10).max(14).default(10),
  /**
   * Decision 0007, for testing: no SMS is sent, and this one code verifies every sign-up and
   * forgotten password. Anyone who knows it can reset any account, so keep it out of the apps and
   * replace it with real SMS OTP before launch.
   */
  DEFAULT_OTP: z
    .string()
    .regex(/^\d{6}$/, '6 digits')
    .default('123456'),
  /**
   * OTP by SMS (decision 0009). "none" keeps decision 0007's DEFAULT_OTP and sends nothing;
   * "bulksmsbd" sends a real code and needs SMS_API_KEY and SMS_SENDER_ID.
   */
  SMS_PROVIDER: z.enum(['none', 'bulksmsbd']).default('none'),
  SMS_API_KEY: z
    .string()
    .optional()
    .transform((value) => value || undefined),
  /** The approved sender ID from bulksmsbd.net → Sender ID. */
  SMS_SENDER_ID: z
    .string()
    .optional()
    .transform((value) => value || undefined),
  /**
   * The website's domain, e.g. mistri24seven.com. When set, OTP texts end with
   * "@domain #code" so Chrome on Android fills the code in by itself (WebOTP).
   */
  OTP_WEB_DOMAIN: z
    .string()
    .regex(/^[a-z0-9.-]+\.[a-z]{2,}$/, 'a domain like example.com')
    .optional()
    .or(z.literal('').transform(() => undefined)),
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
});

const CLOUDINARY_KEYS = [
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET',
] as const;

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
      if (env.SMS_PROVIDER === 'bulksmsbd') {
        for (const key of ['SMS_API_KEY', 'SMS_SENDER_ID'] as const) {
          if (!env[key]) ctx.addIssue({ code: 'custom', path: [key], message: 'needed for SMS' });
        }
      }
      if (!env.CRON_SECRET && env.NODE_ENV === 'production') {
        ctx.addIssue({ code: 'custom', path: ['CRON_SECRET'], message: 'required in production' });
      }
    })
    .safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid environment variables:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
