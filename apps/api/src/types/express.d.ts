import type { AuthContext } from '../shared/auth-context.ts';

declare global {
  // Express's own typings use this namespace; augmenting Request needs the same shape.
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}
