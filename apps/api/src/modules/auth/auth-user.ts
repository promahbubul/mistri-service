import type { User } from '@mistri/db';
import type { AuthUser } from '@mistri/shared';

import type { Storage } from '../../lib/storage.ts';

/** The user as every client sees it (AuthUser in @mistri/shared). Never exposes the hash. */
export function toAuthUser(user: User, storage: Pick<Storage, 'tryPublicUrl'>): AuthUser {
  return {
    id: user.id,
    email: user.email,
    phone: user.phone,
    name: user.name,
    role: user.role,
    status: user.status,
    avatarUrl: storage.tryPublicUrl(user.avatarKey),
    twoFactorEnabled: user.twoFactorEnabled,
    mustChangePassword: user.mustChangePassword,
    createdAt: user.createdAt.toISOString(),
  };
}
