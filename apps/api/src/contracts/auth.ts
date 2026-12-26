/**
 * Auth contract (Phase C): phone + password login (decision 0002), an OTP when signing up and
 * when the password is forgotten (decision 0007: for now one default OTP, no SMS), token refresh,
 * logout, the current user and admin password reset.
 * apps/api validates with these; web and mobile build their forms and types from them.
 */
import { z } from 'zod';

import { bdPhoneSchema, idSchema, paginationQuerySchema } from './common.ts';
import { roleSchema, userStatusSchema } from './enums.ts';
import { uploadKeySchema } from './uploads.ts';

/** bcrypt only uses the first 72 bytes, so longer passwords are refused. */
export const PASSWORD_MIN_LENGTH = 6;
export const PASSWORD_MAX_LENGTH = 72;
/** Wrong passwords in a row before the account is locked, and for how long. */
export const LOGIN_MAX_FAILED_ATTEMPTS = 5;
export const LOGIN_LOCK_MINUTES = 15;

/** A new password (register, change, reset). Checks the rules; login itself does not. */
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `পাসওয়ার্ড কমপক্ষে ${PASSWORD_MIN_LENGTH} অক্ষরের হতে হবে`)
  .refine((value) => new TextEncoder().encode(value).length <= PASSWORD_MAX_LENGTH, {
    message: 'পাসওয়ার্ড অনেক বড়',
  })
  .meta({ id: 'Password' });

const nameSchema = z
  .string()
  .trim()
  .min(2, 'নাম কমপক্ষে ২ অক্ষরের হতে হবে')
  .max(100, 'নাম ১০০ অক্ষরের বেশি হতে পারবে না');

/** ISO 8601 timestamp in UTC, as sent over JSON. */
const timestampSchema = z.iso.datetime({ message: 'সঠিক সময় নয়' });

// ── POST /auth/otp ──────────────────────────────────────────────────────

export const OTP_LENGTH = 6;
/** Decision 0009: an SMS code works this long, for this many tries. */
export const OTP_TTL_MINUTES = 5;
export const OTP_MAX_ATTEMPTS = 5;
/**
 * A new code for the same phone and purpose after this wait, and at most OTP_MAX_PER_DAY codes
 * in 24 hours. After that the user is sent to support (GET /support-contact).
 */
export const OTP_RESEND_SECONDS = 120;
export const OTP_MAX_PER_DAY = 3;
/**
 * "Forgot password" at most this many times a calendar month (Asia/Dhaka) per phone. Codes sent
 * less than RESET_REQUEST_GAP_MINUTES apart count as one request (its resends).
 */
export const RESET_MAX_PER_MONTH = 3;
export const RESET_REQUEST_GAP_MINUTES = 30;
export const OTP_PURPOSES = ['REGISTER', 'RESET_PASSWORD'] as const;
export type OtpPurpose = (typeof OTP_PURPOSES)[number];
export const otpPurposeSchema = z.enum(OTP_PURPOSES).meta({ id: 'OtpPurpose' });

/** The code the user types, in English digits (the apps turn Bangla digits into these). */
export const otpSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, '৬ সংখ্যার OTP দিন')
  .meta({ id: 'Otp', example: '123456' });

/**
 * Asks for a code before signing up or resetting the password. REGISTER answers 409 when the
 * phone already has an account, RESET_PASSWORD 404 when it has none, so the user learns it before
 * typing the code. With SMS on (decision 0009) a 6-digit code goes by SMS; 429
 * OTP_RESEND_TOO_SOON when asked again within OTP_RESEND_SECONDS, 429 OTP_LIMIT_REACHED after
 * OTP_MAX_PER_DAY codes, 429 RESET_LIMIT_REACHED after RESET_MAX_PER_MONTH password resets, 403
 * ACCESS_BLOCKED when the phone, device (X-Device-Id) or IP is blocked, 502 SMS_SEND_FAILED when
 * the gateway refused it. With SMS off (decision 0007)
 * nothing is sent and the default OTP works.
 */
export const sendOtpBodySchema = z
  .object({ phone: bdPhoneSchema, purpose: otpPurposeSchema })
  .meta({ id: 'SendOtpBody' });
export type SendOtpBody = z.infer<typeof sendOtpBodySchema>;

export const sendOtpResponseSchema = z
  .object({
    sent: z.boolean().meta({ description: 'False while no SMS is sent (decision 0007).' }),
    resendAfterSeconds: z
      .number()
      .int()
      .min(0)
      .optional()
      .meta({ description: 'When a new code can be asked for; set when sent.' }),
    sendsLeft: z
      .number()
      .int()
      .min(0)
      .optional()
      .meta({ description: 'How many more codes this phone can get today; set when sent.' }),
  })
  .meta({ id: 'SendOtpResponse' });
export type SendOtpResponse = z.infer<typeof sendOtpResponseSchema>;

// ── POST /auth/register, POST /auth/login ───────────────────────────────

/** Creates a CUSTOMER. Becoming a worker goes through POST /workers/apply (Phase D). */
export const registerBodySchema = z
  .object({ phone: bdPhoneSchema, name: nameSchema, password: passwordSchema, otp: otpSchema })
  .meta({ id: 'RegisterBody' });
export type RegisterBody = z.infer<typeof registerBodySchema>;

export const loginBodySchema = z
  .object({
    phone: bdPhoneSchema,
    password: z.string().min(1, 'পাসওয়ার্ড দিন').max(200),
  })
  .meta({ id: 'LoginBody' });
export type LoginBody = z.infer<typeof loginBodySchema>;

/** The signed-in user as every client sees it. */
export const authUserSchema = z
  .object({
    id: idSchema,
    phone: z.string().meta({ example: '+8801712345678' }),
    name: z.string().nullable(),
    role: roleSchema,
    status: userStatusSchema,
    avatarUrl: z.url().nullable(),
    mustChangePassword: z.boolean().meta({
      description: 'True after an admin reset: the app must show "set a new password" first.',
    }),
    createdAt: timestampSchema,
  })
  .meta({ id: 'AuthUser' });
export type AuthUser = z.infer<typeof authUserSchema>;

/** Returned by /auth/register, /auth/login and /auth/refresh. */
export const authTokensResponseSchema = z
  .object({
    accessToken: z.string(),
    accessTokenExpiresAt: timestampSchema,
    refreshToken: z.string().optional().meta({
      description: 'Mobile only. Web gets it as an httpOnly cookie instead.',
    }),
    user: authUserSchema,
  })
  .meta({ id: 'AuthTokensResponse' });
export type AuthTokensResponse = z.infer<typeof authTokensResponseSchema>;

// ── POST /auth/password/reset ───────────────────────────────────────────

/**
 * Forgotten password, done by the user with the OTP (any role). Sets the new password, ends every
 * other session and signs in: answers like /auth/login.
 */
export const resetPasswordBodySchema = z
  .object({ phone: bdPhoneSchema, otp: otpSchema, newPassword: passwordSchema })
  .meta({ id: 'ResetPasswordBody' });
export type ResetPasswordBody = z.infer<typeof resetPasswordBodySchema>;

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

// ── GET /me, PATCH /me, POST /me/password ───────────────────────────────

export const meResponseSchema = authUserSchema;
export type MeResponse = AuthUser;

export const updateMeBodySchema = z
  .object({
    name: nameSchema.optional(),
    avatarKey: uploadKeySchema
      .optional()
      .meta({ description: 'AVATAR key returned by POST /uploads/sign.' }),
  })
  .refine((body) => body.name !== undefined || body.avatarKey !== undefined, {
    message: 'অন্তত একটা তথ্য দিন',
  })
  .meta({ id: 'UpdateMeBody' });
export type UpdateMeBody = z.infer<typeof updateMeBodySchema>;

/** Changing the password revokes every other session (all refresh tokens). */
export const changePasswordBodySchema = z
  .object({
    currentPassword: z.string().min(1, 'বর্তমান পাসওয়ার্ড দিন').max(200),
    newPassword: passwordSchema,
  })
  .refine((body) => body.newPassword !== body.currentPassword, {
    message: 'নতুন পাসওয়ার্ড আগেরটার মতো হতে পারবে না',
    path: ['newPassword'],
  })
  .meta({ id: 'ChangePasswordBody' });
export type ChangePasswordBody = z.infer<typeof changePasswordBodySchema>;

// ── DELETE /me ──────────────────────────────────────────────────────────

/**
 * Deletes the caller's own account (Play Store rule). The password is asked again so a stolen
 * access token alone cannot do it. Name, phone, photo and password are wiped and every session
 * ends; bookings, reviews and money records stay for the accounts.
 */
export const deleteMeBodySchema = z
  .object({ password: z.string().min(1, 'পাসওয়ার্ড দিন').max(200) })
  .meta({ id: 'DeleteMeBody' });
export type DeleteMeBody = z.infer<typeof deleteMeBodySchema>;

// ── POST /admin/users/:id/reset-password ────────────────────────────────

/**
 * Forgotten password, when the OTP does not help: the user calls support, the admin verifies them
 * and resets.
 * The staff member either types the new password (`newPassword`) or leaves it out and gets a
 * generated one. Either way it is shown once (never stored in plain text or logged) and the user
 * must set their own at the next login (mustChangePassword).
 */
export const adminResetPasswordBodySchema = z
  .object({ newPassword: passwordSchema.optional() })
  .meta({ id: 'AdminResetPasswordBody' });
export type AdminResetPasswordBody = z.infer<typeof adminResetPasswordBodySchema>;

/** `temporaryPassword` is the password now set: the typed one or the generated one. */
export const adminResetPasswordResponseSchema = z
  .object({ temporaryPassword: z.string() })
  .meta({ id: 'AdminResetPasswordResponse' });
export type AdminResetPasswordResponse = z.infer<typeof adminResetPasswordResponseSchema>;

// ── GET /admin/users ────────────────────────────────────────────────────

/** Customers (role CUSTOMER), newest first. Workers have their own list at /admin/workers. */
export const adminListCustomersQuerySchema = paginationQuerySchema
  .extend({
    q: z.string().trim().min(1).max(100).optional().meta({ description: 'Name or phone.' }),
    status: userStatusSchema.optional(),
  })
  .meta({ id: 'AdminListCustomersQuery' });
export type AdminListCustomersQuery = z.output<typeof adminListCustomersQuerySchema>;

export const adminCustomerSchema = z
  .object({
    id: idSchema,
    phone: z.string().meta({ example: '+8801712345678' }),
    name: z.string().nullable(),
    status: userStatusSchema,
    avatarUrl: z.url().nullable(),
    createdAt: timestampSchema,
    lastLoginAt: timestampSchema.nullable(),
    bookingCount: z.number().int().nonnegative(),
    orderCount: z.number().int().nonnegative(),
  })
  .meta({ id: 'AdminCustomer' });
export type AdminCustomer = z.infer<typeof adminCustomerSchema>;

// ── POST /admin/users ───────────────────────────────────────────────────

/**
 * An admin opens a customer account for someone (by phone call, at the office), as many as needed:
 * no OTP and none of the sign-up limits. A temporary password is made and shown once, as with
 * an admin reset; the user must set a new one at the first login (mustChangePassword).
 */
export const adminCreateCustomerBodySchema = z
  .object({ phone: bdPhoneSchema, name: nameSchema })
  .meta({ id: 'AdminCreateCustomerBody' });
export type AdminCreateCustomerBody = z.infer<typeof adminCreateCustomerBodySchema>;

export const adminCreateCustomerResponseSchema = z
  .object({ customer: adminCustomerSchema, temporaryPassword: z.string() })
  .meta({ id: 'AdminCreateCustomerResponse' });
export type AdminCreateCustomerResponse = z.infer<typeof adminCreateCustomerResponseSchema>;
