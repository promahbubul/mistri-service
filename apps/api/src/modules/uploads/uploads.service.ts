import type { SignUploadBody, SignUploadResponse } from '@mistri/shared';

import type { Storage } from '../../lib/storage.ts';

export interface UploadsServiceDeps {
  storage: Storage;
}

export function createUploadsService({ storage }: UploadsServiceDeps) {
  return {
    /**
     * Any signed-in user may sign any purpose: the endpoint that later receives the key checks the
     * role, ownership and the file itself (storage.verifyUpload).
     */
    sign(userId: string, body: SignUploadBody): SignUploadResponse {
      return storage.signUpload(userId, body.purpose, body.contentType);
    },
  };
}

export type UploadsService = ReturnType<typeof createUploadsService>;
