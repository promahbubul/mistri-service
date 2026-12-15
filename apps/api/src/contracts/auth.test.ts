import { describe, expect, it } from 'vitest';

import {
  API_ERROR_CODES,
  PASSWORD_MIN_LENGTH,
  adminResetPasswordResponseSchema,
  authTokensResponseSchema,
  changePasswordBodySchema,
  loginBodySchema,
  refreshBodySchema,
  registerBodySchema,
  updateMeBodySchema,
} from './index.ts';
import { createApiRegistry, generateOpenApiDocument } from './openapi.ts';

const user = {
  id: '0193b3c4-5d6e-7f80-9a1b-2c3d4e5f6a7b',
  phone: '+8801712345678',
  name: 'রহিমা খাতুন',
  role: 'CUSTOMER',
  status: 'ACTIVE',
  avatarUrl: null,
  mustChangePassword: false,
  createdAt: '2026-12-10T08:00:00.000Z',
};

describe('registerBodySchema', () => {
  it('normalises the phone and trims the name', () => {
    expect(
      registerBodySchema.parse({
        phone: '01712345678',
        name: ' রহিমা ',
        password: 'abc123',
        otp: ' 123456 ',
      }),
    ).toEqual({ phone: '+8801712345678', name: 'রহিমা', password: 'abc123', otp: '123456' });
  });

  it('rejects a short password with a Bangla message', () => {
    const result = registerBodySchema.safeParse({
      phone: '01712345678',
      name: 'রহিমা',
      password: '12345',
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      `পাসওয়ার্ড কমপক্ষে ${PASSWORD_MIN_LENGTH} অক্ষরের হতে হবে`,
    );
  });

  it('rejects a password over 72 bytes (bcrypt limit), counting Bangla as multi-byte', () => {
    const base = { phone: '01712345678', name: 'রহিমা', otp: '123456' };
    expect(registerBodySchema.safeParse({ ...base, password: 'a'.repeat(72) }).success).toBe(true);
    expect(registerBodySchema.safeParse({ ...base, password: 'a'.repeat(73) }).success).toBe(false);
    // 25 Bangla letters = 75 bytes in UTF-8
    expect(registerBodySchema.safeParse({ ...base, password: 'ক'.repeat(25) }).success).toBe(false);
  });

  it('rejects a wrong phone and a 1-character name', () => {
    expect(
      registerBodySchema.safeParse({ phone: '12345', name: 'রহিমা', password: 'abc123' }).success,
    ).toBe(false);
    expect(
      registerBodySchema.safeParse({ phone: '01712345678', name: 'র', password: 'abc123' }).success,
    ).toBe(false);
  });
});

describe('loginBodySchema', () => {
  it('accepts any non-empty password (rules apply only when setting one)', () => {
    expect(loginBodySchema.parse({ phone: '01712345678', password: 'x' })).toEqual({
      phone: '+8801712345678',
      password: 'x',
    });
  });

  it('asks for a password in Bangla when empty', () => {
    const result = loginBodySchema.safeParse({ phone: '01712345678', password: '' });
    expect(result.error?.issues[0]?.message).toBe('পাসওয়ার্ড দিন');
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
      }),
    ).toBeTruthy();
  });

  it('accepts the web shape (refresh token only in the cookie)', () => {
    expect(
      authTokensResponseSchema.safeParse({
        accessToken: 'a',
        accessTokenExpiresAt: '2026-12-10T08:15:00.000Z',
        user: { ...user, mustChangePassword: true },
      }).success,
    ).toBe(true);
  });

  it('rejects an unknown role or a missing mustChangePassword', () => {
    const base = { accessToken: 'a', accessTokenExpiresAt: '2026-12-10T08:15:00.000Z' };
    expect(
      authTokensResponseSchema.safeParse({ ...base, user: { ...user, role: 'SUPERUSER' } }).success,
    ).toBe(false);
    const { mustChangePassword: _omitted, ...withoutFlag } = user;
    expect(authTokensResponseSchema.safeParse({ ...base, user: withoutFlag }).success).toBe(false);
  });
});

describe('refreshBodySchema', () => {
  it('allows an empty body (web cookie) and a token (mobile)', () => {
    expect(refreshBodySchema.parse({})).toEqual({});
    expect(refreshBodySchema.parse({ refreshToken: 'r' })).toEqual({ refreshToken: 'r' });
  });
});

describe('updateMeBodySchema', () => {
  it('accepts only an avatar key', () => {
    expect(
      updateMeBodySchema.parse({
        avatarKey:
          'avatars/0193b3c4-5d6e-7f80-9a1b-2c3d4e5f6a7b/0194a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b',
      }),
    ).toEqual({
      avatarKey:
        'avatars/0193b3c4-5d6e-7f80-9a1b-2c3d4e5f6a7b/0194a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b',
    });
  });

  it('rejects an empty body with a Bangla message', () => {
    const result = updateMeBodySchema.safeParse({});
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('অন্তত একটা তথ্য দিন');
  });
});

describe('changePasswordBodySchema', () => {
  it('accepts a valid change', () => {
    expect(
      changePasswordBodySchema.parse({ currentPassword: 'old-pass', newPassword: 'new-pass' }),
    ).toBeTruthy();
  });

  it('rejects reusing the same password, on the newPassword field', () => {
    const result = changePasswordBodySchema.safeParse({
      currentPassword: 'same-pass',
      newPassword: 'same-pass',
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['newPassword']);
  });

  it('applies the password rules to the new password', () => {
    expect(
      changePasswordBodySchema.safeParse({ currentPassword: 'old-pass', newPassword: '123' })
        .success,
    ).toBe(false);
  });
});

describe('admin reset and error codes', () => {
  it('returns a temporary password', () => {
    expect(adminResetPasswordResponseSchema.parse({ temporaryPassword: 't' })).toBeTruthy();
  });

  it('has the password-login and OTP error codes', () => {
    expect(API_ERROR_CODES).toEqual(
      expect.arrayContaining([
        'INVALID_CREDENTIALS',
        'ACCOUNT_LOCKED',
        'PHONE_ALREADY_REGISTERED',
        'USER_BLOCKED',
        'INVALID_OTP',
      ]),
    );
  });
});

describe('OpenAPI', () => {
  it('exposes the auth schemas as components', () => {
    const registry = createApiRegistry();
    registry.registerPath({
      method: 'post',
      path: '/auth/register',
      request: { body: { content: { 'application/json': { schema: registerBodySchema } } } },
      responses: {
        200: {
          description: 'OK',
          content: { 'application/json': { schema: authTokensResponseSchema } },
        },
      },
    });
    registry.registerPath({
      method: 'post',
      path: '/me/password',
      request: {
        body: { content: { 'application/json': { schema: changePasswordBodySchema } } },
      },
      responses: { 204: { description: 'Changed' } },
    });
    const schemas = Object.keys(generateOpenApiDocument(registry).components?.schemas ?? {});
    expect(schemas).toEqual(
      expect.arrayContaining([
        'RegisterBody',
        'Password',
        'AuthTokensResponse',
        'AuthUser',
        'ChangePasswordBody',
      ]),
    );
  });
});
