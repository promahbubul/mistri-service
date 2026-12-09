/**
 * Auth contract (Phase C): phone + OTP login, token refresh, logout and the current user.
 * apps/api validates with these; web and mobile build their forms and types from them.
 */
import { z } from 'zod';

import { bdPhoneSchema, idSchema } from './common.js';
import { roleSchema, userStatusSchema } from './enums.js';

export const OTP_LENGTH = 6;
export const OTP_TTL_SECONDS = 300;
export const OTP_RESEND_SECONDS = 60;
export const OTP_MAX_ATTEMPTS = 5;

const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';

/** Six-digit OTP. Bangla digits (১২৩৪৫৬) are accepted and converted to ASCII. */
export const otpCodeSchema = z
  .string()
  .transform((value) =>
    value.trim().replace(/[০-৯]/g, (digit) => String(BANGLA_DIGITS.indexOf(digit))),
  )
  .pipe(z.string().regex(new RegExp(`^\\d{${OTP_LENGTH}}$`), `${OTP_LENGTH} অঙ্কের কোড দিন`))
  .meta({ id: 'OtpCode', example: '123456' });

/** ISO 8601 timestamp in UTC, as sent over JSON. */
const timestampSchema = z.iso.datetime({ message: 'সঠিক সময় নয়' });

// ── POST /auth/otp/request ──────────────────────────────────────────────

export const otpRequestBodySchema = z
  .object({ phone: bdPhoneSchema })
  .meta({ id: 'OtpRequestBody' });
export type OtpRequestBody = z.infer<typeof otpRequestBodySchema>;

export const otpRequestResponseSchema = z
  .object({
    expiresAt: timestampSchema,
    resendAfterSeconds: z.number().int().nonnegative(),
  })
  .meta({ id: 'OtpRequestResponse' });
export type OtpRequestResponse = z.infer<typeof otpRequestResponseSchema>;

// ── POST /auth/otp/verify ───────────────────────────────────────────────

export const otpVerifyBodySchema = z
  .object({
    phone: bdPhoneSchema,
    code: otpCodeSchema,
    password: z
      .string()
      .min(1, 'পাসওয়ার্ড দিন')
      .max(200)
      .optional()
      .meta({ description: 'Admins only. Without it an admin gets ADMIN_PASSWORD_REQUIRED.' }),
  })
  .meta({ id: 'OtpVerifyBody' });
export type OtpVerifyBody = z.infer<typeof otpVerifyBodySchema>;

/** The signed-in user as every client sees it. */
export const authUserSchema = z
  .object({
    id: idSchema,
    phone: z.string().meta({ example: '+8801712345678' }),
    name: z.string().nullable(),
    role: roleSchema,
    status: userStatusSchema,
    avatarUrl: z.url().nullable(),
    createdAt: timestampSchema,
  })
  .meta({ id: 'AuthUser' });
export type AuthUser = z.infer<typeof authUserSchema>;

/** Returned by /auth/otp/verify and /auth/refresh. */
export const authTokensResponseSchema = z
  .object({
    accessToken: z.string(),
    accessTokenExpiresAt: timestampSchema,
    refreshToken: z.string().optional().meta({
      description: 'Mobile only. Web gets it as an httpOnly cookie instead.',
    }),
    user: authUserSchema,
    isNewUser: z.boolean().meta({
      description: 'True on the first login: ask for a name and customer/worker choice.',
    }),
  })
  .meta({ id: 'AuthTokensResponse' });
export type AuthTokensResponse = z.infer<typeof authTokensResponseSchema>;

// ── POST /auth/refresh, POST /auth/logout ───────────────────────────────

const refreshTokenField = z
  .string()
  .min(1)
  .optional()
  .meta({ description: 'Mobile sends it in the body; web relies on the cookie.' });

export const refreshBodySchema = z
  .object({ refreshToken: refreshTokenField })
  .meta({ id: 'RefreshBody' });
export type RefreshBody = z.infer<typeof refreshBodySchema>;

export const logoutBodySchema = z
  .object({ refreshToken: refreshTokenField })
  .meta({ id: 'LogoutBody' });
export type LogoutBody = z.infer<typeof logoutBodySchema>;

// ── GET /me, PATCH /me ──────────────────────────────────────────────────

export const meResponseSchema = authUserSchema;
export type MeResponse = AuthUser;

export const updateMeBodySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'নাম কমপক্ষে ২ অক্ষরের হতে হবে')
      .max(100, 'নাম ১০০ অক্ষরের বেশি হতে পারবে না')
      .optional(),
    avatarKey: z
      .string()
      .min(1)
      .max(255)
      .optional()
      .meta({ description: 'Storage key returned by POST /uploads/presign.' }),
  })
  .refine((body) => body.name !== undefined || body.avatarKey !== undefined, {
    message: 'অন্তত একটা তথ্য দিন',
  })
  .meta({ id: 'UpdateMeBody' });
export type UpdateMeBody = z.infer<typeof updateMeBodySchema>;
