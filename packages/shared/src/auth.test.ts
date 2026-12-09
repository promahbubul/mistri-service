import { describe, expect, it } from 'vitest';

import {
  API_ERROR_CODES,
  OTP_LENGTH,
  authTokensResponseSchema,
  otpRequestBodySchema,
  otpRequestResponseSchema,
  otpVerifyBodySchema,
  refreshBodySchema,
  updateMeBodySchema,
} from './index.js';
import { createApiRegistry, generateOpenApiDocument } from './openapi.js';

const user = {
  id: '0193b3c4-5d6e-7f80-9a1b-2c3d4e5f6a7b',
  phone: '+8801712345678',
  name: null,
  role: 'CUSTOMER',
  status: 'ACTIVE',
  avatarUrl: null,
  createdAt: '2026-12-10T08:00:00.000Z',
};

describe('otpRequestBodySchema', () => {
  it('normalises the phone number', () => {
    expect(otpRequestBodySchema.parse({ phone: '01712345678' })).toEqual({
      phone: '+8801712345678',
    });
  });

  it('rejects a wrong number with a Bangla message', () => {
    const result = otpRequestBodySchema.safeParse({ phone: '12345' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toContain('মোবাইল নম্বর');
  });

  it('response carries expiry and resend delay', () => {
    expect(
      otpRequestResponseSchema.parse({
        expiresAt: '2026-12-10T08:05:00.000Z',
        resendAfterSeconds: 60,
      }),
    ).toBeTruthy();
  });
});

describe('otpVerifyBodySchema', () => {
  it('accepts a 6-digit code', () => {
    expect(otpVerifyBodySchema.parse({ phone: '01712345678', code: '123456' })).toEqual({
      phone: '+8801712345678',
      code: '123456',
    });
  });

  it('converts Bangla digits and trims spaces', () => {
    expect(otpVerifyBodySchema.parse({ phone: '01712345678', code: ' ১২৩৪৫৬ ' }).code).toBe(
      '123456',
    );
  });

  it.each(['12345', '1234567', 'abcdef', '', '12 456'])('rejects code %j', (code) => {
    const result = otpVerifyBodySchema.safeParse({ phone: '01712345678', code });
    expect(result.success).toBe(false);
  });

  it('gives a Bangla message for a wrong code', () => {
    const result = otpVerifyBodySchema.safeParse({ phone: '01712345678', code: '1' });
    expect(result.error?.issues[0]?.message).toBe(`${OTP_LENGTH} অঙ্কের কোড দিন`);
  });

  it('keeps the optional admin password', () => {
    const body = otpVerifyBodySchema.parse({
      phone: '01712345678',
      code: '123456',
      password: 'secret-pass',
    });
    expect(body.password).toBe('secret-pass');
  });
});

describe('authTokensResponseSchema', () => {
  it('accepts the mobile shape (refresh token in body)', () => {
    expect(
      authTokensResponseSchema.parse({
        accessToken: 'a',
        accessTokenExpiresAt: '2026-12-10T08:15:00.000Z',
        refreshToken: 'r',
        user,
        isNewUser: true,
      }),
    ).toBeTruthy();
  });

  it('accepts the web shape (refresh token only in the cookie)', () => {
    expect(
      authTokensResponseSchema.safeParse({
        accessToken: 'a',
        accessTokenExpiresAt: '2026-12-10T08:15:00.000Z',
        user,
        isNewUser: false,
      }).success,
    ).toBe(true);
  });

  it('rejects an unknown role', () => {
    expect(
      authTokensResponseSchema.safeParse({
        accessToken: 'a',
        accessTokenExpiresAt: '2026-12-10T08:15:00.000Z',
        user: { ...user, role: 'SUPERUSER' },
        isNewUser: false,
      }).success,
    ).toBe(false);
  });
});

describe('refreshBodySchema', () => {
  it('allows an empty body (web cookie) and a token (mobile)', () => {
    expect(refreshBodySchema.parse({})).toEqual({});
    expect(refreshBodySchema.parse({ refreshToken: 'r' })).toEqual({ refreshToken: 'r' });
  });
});

describe('updateMeBodySchema', () => {
  it('trims the name', () => {
    expect(updateMeBodySchema.parse({ name: '  রহিমা খাতুন ' })).toEqual({ name: 'রহিমা খাতুন' });
  });

  it('accepts only an avatar key', () => {
    expect(updateMeBodySchema.parse({ avatarKey: 'avatars/abc.webp' })).toEqual({
      avatarKey: 'avatars/abc.webp',
    });
  });

  it('rejects an empty body with a Bangla message', () => {
    const result = updateMeBodySchema.safeParse({});
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('অন্তত একটা তথ্য দিন');
  });

  it('rejects a 1-character name', () => {
    expect(updateMeBodySchema.safeParse({ name: 'ক' }).success).toBe(false);
  });
});

describe('auth error codes and OpenAPI', () => {
  it('adds the auth error codes', () => {
    expect(API_ERROR_CODES).toEqual(
      expect.arrayContaining([
        'OTP_INVALID',
        'OTP_EXPIRED',
        'OTP_TOO_MANY_ATTEMPTS',
        'ADMIN_PASSWORD_REQUIRED',
        'USER_BLOCKED',
      ]),
    );
  });

  it('exposes the auth schemas as OpenAPI components', () => {
    const registry = createApiRegistry();
    registry.registerPath({
      method: 'post',
      path: '/auth/otp/verify',
      request: { body: { content: { 'application/json': { schema: otpVerifyBodySchema } } } },
      responses: {
        200: {
          description: 'OK',
          content: { 'application/json': { schema: authTokensResponseSchema } },
        },
      },
    });
    registry.registerPath({
      method: 'patch',
      path: '/me',
      request: { body: { content: { 'application/json': { schema: updateMeBodySchema } } } },
      responses: { 200: { description: 'OK' } },
    });
    const schemas = Object.keys(generateOpenApiDocument(registry).components?.schemas ?? {});
    expect(schemas).toEqual(
      expect.arrayContaining([
        'OtpVerifyBody',
        'OtpCode',
        'AuthTokensResponse',
        'AuthUser',
        'UpdateMeBody',
      ]),
    );
  });
});
