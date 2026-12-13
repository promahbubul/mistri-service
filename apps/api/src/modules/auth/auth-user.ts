import type { User } from '../../db/index.ts';
import type { AuthUser } from '../../contracts/index.ts';

import type { Storage } from '../../lib/storage.ts';

/** The user as every client sees it (AuthUser in src/contracts). Never exposes the hash. */
export function toAuthUser(user: User, storage: Pick<Storage, 'tryPublicUrl'>): AuthUser {
  return {
    id: user.id,
    phone: user.phone,
    name: user.name,
    role: user.role,
    status: user.status,
    avatarUrl: storage.tryPublicUrl(user.avatarKey),
    mustChangePassword: user.mustChangePassword,
    createdAt: user.createdAt.toISOString(),
  };
}
