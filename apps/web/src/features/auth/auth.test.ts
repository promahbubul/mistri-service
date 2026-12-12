import type { AuthUser } from '@mistri/shared';
import { describe, expect, it } from 'vitest';

import { pathAfterSignIn, safeNextPath } from './navigation';
import { changePasswordFormSchema } from './schemas';

const worker: AuthUser = {
  id: '0193b3c4-0000-7000-8000-000000000102',
  phone: '+8801300000102',
  name: 'নকল মিস্ত্রী',
  role: 'WORKER',
  status: 'ACTIVE',
  avatarUrl: null,
  mustChangePassword: false,
  createdAt: '2026-12-01T04:00:00.000Z',
};

describe('safeNextPath', () => {
  it.each(['/bookings', '/admin?tab=1'])('keeps a path on this site: %s', (path) => {
    expect(safeNextPath(path)).toBe(path);
  });

  it.each([null, '', 'bookings', '//evil.example', '/\\evil.example', 'https://evil.example'])(
    'drops %s',
    (path) => {
      expect(safeNextPath(path)).toBeNull();
    },
  );
});

describe('pathAfterSignIn', () => {
  it('goes to the role home, or to ?next=', () => {
    expect(pathAfterSignIn(worker)).toBe('/dashboard');
    expect(pathAfterSignIn(worker, '/dashboard/jobs')).toBe('/dashboard/jobs');
    expect(pathAfterSignIn(worker, '//evil.example')).toBe('/dashboard');
  });

  it('sends a user with a reset password to change it first', () => {
    expect(pathAfterSignIn({ ...worker, mustChangePassword: true }, '/dashboard')).toBe(
      '/change-password',
    );
  });
});

describe('changePasswordFormSchema', () => {
  const valid = {
    currentPassword: 'old-pass',
    newPassword: 'new-pass',
    confirmPassword: 'new-pass',
  };

  it('accepts a good form', () => {
    expect(changePasswordFormSchema.safeParse(valid).success).toBe(true);
  });

  it('wants the new password typed the same twice', () => {
    const result = changePasswordFormSchema.safeParse({ ...valid, confirmPassword: 'other-pass' });
    expect(result.error?.issues).toEqual([
      expect.objectContaining({ path: ['confirmPassword'], message: 'দুটি পাসওয়ার্ড মিলছে না' }),
    ]);
  });

  it('keeps the shared rules (length, not the same as before)', () => {
    const short = changePasswordFormSchema.safeParse({
      ...valid,
      newPassword: '123',
      confirmPassword: '123',
    });
    expect(short.error?.issues.map((i) => i.path)).toEqual([['newPassword']]);
    const same = changePasswordFormSchema.safeParse({
      currentPassword: 'old-pass',
      newPassword: 'old-pass',
      confirmPassword: 'old-pass',
    });
    expect(same.error?.issues.map((i) => i.path)).toEqual([['newPassword']]);
  });
});
