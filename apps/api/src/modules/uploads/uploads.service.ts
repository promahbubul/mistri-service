import {
  canUploadPurpose,
  type SignUploadBody,
  type SignUploadResponse,
} from '../../contracts/index.ts';

import type { Storage } from '../../lib/storage.ts';
import type { AuthContext } from '../../shared/auth-context.ts';
import { AppError } from '../../shared/app-error.ts';

export interface UploadsServiceDeps {
  storage: Storage;
}

export function createUploadsService({ storage }: UploadsServiceDeps) {
  return {
    /**
     * Any signed-in user may sign any purpose except the admin-only ones (product photos): the
     * endpoint that later receives the key checks ownership and the file (storage.verifyUpload).
     */
    sign(auth: AuthContext, body: SignUploadBody): SignUploadResponse {
      if (!canUploadPurpose(body.purpose, auth.role)) {
        throw new AppError(403, 'FORBIDDEN', 'এই কাজের অনুমতি আপনার নেই');
      }
      return storage.signUpload(auth.userId, body.purpose, body.contentType);
    },
  };
}

export type UploadsService = ReturnType<typeof createUploadsService>;
