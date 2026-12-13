import type { Role, UserStatus } from '../contracts/index.ts';

/** Set by authenticate() on `req.auth`: the signed-in user, freshly loaded from the database. */
export interface AuthContext {
  userId: string;
  role: Role;
  status: UserStatus;
  mustChangePassword: boolean;
}
