import type { User } from '@mistri/db';
import type { AuthUser } from '@mistri/shared';

/** The user as every client sees it (AuthUser in @mistri/shared). Never exposes the hash. */
export function toAuthUser(user: User): AuthUser {
  return {
    id: user.id,
    phone: user.phone,
    name: user.name,
    role: user.role,
    status: user.status,
    // Avatar URLs come with the uploads module (Phase D); no user can set an avatar before it.
    avatarUrl: null,
    mustChangePassword: user.mustChangePassword,
    createdAt: user.createdAt.toISOString(),
  };
}
