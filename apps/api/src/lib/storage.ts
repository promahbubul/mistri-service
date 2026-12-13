import { randomUUID } from 'node:crypto';

import {
  CLOUDINARY_FORMATS,
  CLOUDINARY_IMAGE_TRANSFORMATION,
  UPLOAD_RULES,
  UPLOAD_URL_TTL_SECONDS,
  buildUploadKey,
  cloudinaryDeliveryType,
  isUploadKeyOwnedBy,
  maxUploadBytes,
  uploadResourceType,
  type CloudinaryUploadFields,
  type SignUploadResponse,
  type UploadContentType,
  type UploadPurpose,
  type UploadResourceType,
} from '../contracts/index.ts';
import { v2 as cloudinary } from 'cloudinary';

import type { Env } from '../config/env.ts';
import { AppError } from '../shared/app-error.ts';

export interface StorageConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  folder: string;
}

/** What the Admin API tells about a stored file. */
export interface StoredFile {
  bytes: number;
  format: string;
}

/** The slice of the Cloudinary SDK the API uses; tests pass a fake. */
export interface CloudinaryAdmin {
  /** null when the file does not exist. */
  resource(
    publicId: string,
    options: { resourceType: UploadResourceType; type: 'upload' | 'authenticated' },
  ): Promise<StoredFile | null>;
  destroy(
    publicId: string,
    options: { resourceType: UploadResourceType; type: 'upload' | 'authenticated' },
  ): Promise<void>;
}

/** A file a client sent a key for, checked against UPLOAD_RULES. */
export interface VerifiedUpload {
  key: string;
  resourceType: UploadResourceType;
  contentType: UploadContentType;
  bytes: number;
}

const CONTENT_TYPE_BY_FORMAT = new Map(
  Object.entries(CLOUDINARY_FORMATS).map(([type, format]) => [format, type as UploadContentType]),
);

const notConfigured = () =>
  new AppError(503, 'INTERNAL_ERROR', 'ফাইল আপলোড এখন চালু নেই, একটু পরে আবার চেষ্টা করুন');

function badFile(path: string, message: string) {
  return new AppError(400, 'VALIDATION_ERROR', 'দেওয়া তথ্য সঠিক নয়', [{ path, message }]);
}

function sdkAdmin(config: StorageConfig): CloudinaryAdmin {
  const auth = {
    cloud_name: config.cloudName,
    api_key: config.apiKey,
    api_secret: config.apiSecret,
  };
  return {
    async resource(publicId, { resourceType, type }) {
      try {
        const res = (await cloudinary.api.resource(publicId, {
          ...auth,
          resource_type: resourceType,
          type,
        })) as { bytes: number; format: string };
        return { bytes: res.bytes, format: res.format };
      } catch (err) {
        const status = (err as { error?: { http_code?: number } }).error?.http_code;
        if (status === 404) return null;
        throw err;
      }
    },
    async destroy(publicId, { resourceType, type }) {
      await cloudinary.uploader.destroy(publicId, {
        ...auth,
        resource_type: resourceType,
        type,
        invalidate: true,
      });
    },
  };
}

/** Cloudinary storage from the env, or one that answers 503 when the keys are not set. */
export function storageConfigFromEnv(
  env: Pick<
    Env,
    'CLOUDINARY_CLOUD_NAME' | 'CLOUDINARY_API_KEY' | 'CLOUDINARY_API_SECRET' | 'CLOUDINARY_FOLDER'
  >,
): StorageConfig | null {
  if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
    return null;
  }
  return {
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    apiSecret: env.CLOUDINARY_API_SECRET,
    folder: env.CLOUDINARY_FOLDER,
  };
}

/**
 * File storage on Cloudinary (docs/STORAGE.md). The DB and clients only know keys
 * (`<prefix>/<userId>/<fileId>`); the folder is added here and nowhere else.
 */
export function createStorage(config: StorageConfig | null, admin?: CloudinaryAdmin) {
  function requireConfig(): StorageConfig {
    if (!config) throw notConfigured();
    return config;
  }
  const getAdmin = (): CloudinaryAdmin => admin ?? sdkAdmin(requireConfig());
  const publicIdOf = (key: string) => `${requireConfig().folder}/${key}`;

  /** Permanent CDN URL of a public file (avatars, portfolio). */
  function publicUrl(key: string, resourceType: UploadResourceType = 'image'): string {
    const { cloudName } = requireConfig();
    return cloudinary.url(publicIdOf(key), {
      cloud_name: cloudName,
      resource_type: resourceType,
      type: 'upload',
      secure: true,
      // A clean, stable URL: no "/v1/" segment and no SDK analytics query.
      force_version: false,
      urlAnalytics: false,
    });
  }

  /**
   * Short-lived download URL of a private image (NID, booking photos, payment proof), valid for
   * the purpose's readUrlTtlSeconds. Never log or store it. Delivered as JPEG whatever the
   * uploaded format, because the DB keeps only the key.
   */
  function privateUrl(key: string, purpose: UploadPurpose, now: Date = new Date()) {
    const { cloudName, apiKey, apiSecret } = requireConfig();
    const ttl = UPLOAD_RULES[purpose].readUrlTtlSeconds;
    if (ttl === null) throw new Error(`${purpose} files are public: use publicUrl`);
    const expiresAt = Math.floor(now.getTime() / 1000) + ttl;
    // The SDK reads the credentials from these options, though its typings leave them out.
    const options = {
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      resource_type: 'image' as const,
      type: 'authenticated' as const,
      expires_at: expiresAt,
    };
    const url = cloudinary.utils.private_download_url(publicIdOf(key), 'jpg', options);
    return { url, expiresAt: new Date(expiresAt * 1000).toISOString() };
  }

  return {
    /** Signed multipart fields for a direct upload; the bytes never pass through the API. */
    signUpload(
      userId: string,
      purpose: UploadPurpose,
      contentType: UploadContentType,
      now: Date = new Date(),
    ): SignUploadResponse {
      const { cloudName, apiKey, apiSecret } = requireConfig();
      const key = buildUploadKey(purpose, userId, randomUUID());
      const resourceType = uploadResourceType(contentType);
      const formats = UPLOAD_RULES[purpose].contentTypes
        .filter((type) => uploadResourceType(type) === resourceType)
        .map((type) => CLOUDINARY_FORMATS[type]);
      const timestamp = Math.floor(now.getTime() / 1000);

      const toSign = {
        timestamp: String(timestamp),
        public_id: publicIdOf(key),
        type: cloudinaryDeliveryType(purpose),
        allowed_formats: formats.join(','),
        overwrite: 'false' as const,
        ...(resourceType === 'image' ? { transformation: CLOUDINARY_IMAGE_TRANSFORMATION } : {}),
      };
      const fields: CloudinaryUploadFields = {
        ...toSign,
        api_key: apiKey,
        signature: cloudinary.utils.api_sign_request(toSign, apiSecret),
      };
      return {
        key,
        uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`,
        method: 'POST',
        fields,
        expiresAt: new Date((timestamp + UPLOAD_URL_TTL_SECONDS) * 1000).toISOString(),
      };
    },

    /**
     * Check a key a client sent back: theirs, for this purpose, really uploaded, and within the
     * type and size limits (Cloudinary cannot enforce the size at upload). A file that breaks the
     * limits is deleted. Throws 400 VALIDATION_ERROR naming `path`.
     */
    async verifyUpload(
      key: string,
      purpose: UploadPurpose,
      userId: string,
      path: string,
    ): Promise<VerifiedUpload> {
      if (!isUploadKeyOwnedBy(key, purpose, userId)) throw badFile(path, 'সঠিক ফাইল নয়');
      const type = cloudinaryDeliveryType(purpose);
      const resourceTypes = [
        ...new Set(UPLOAD_RULES[purpose].contentTypes.map((t) => uploadResourceType(t))),
      ];

      for (const resourceType of resourceTypes) {
        const file = await getAdmin().resource(publicIdOf(key), { resourceType, type });
        if (!file) continue;
        const contentType = CONTENT_TYPE_BY_FORMAT.get(file.format);
        const max = contentType ? maxUploadBytes(purpose, contentType) : null;
        if (!contentType || max === null || file.bytes > max) {
          await getAdmin().destroy(publicIdOf(key), { resourceType, type });
          throw badFile(path, max === null ? 'এই ধরনের ফাইল এখানে দেওয়া যাবে না' : 'ফাইল অনেক বড়');
        }
        return { key, resourceType, contentType, bytes: file.bytes };
      }
      throw badFile(path, 'ফাইল আপলোড হয়নি, আবার চেষ্টা করুন');
    },

    /** Delete a file (an old avatar, a removed portfolio item). Missing files are ignored. */
    async destroy(key: string, purpose: UploadPurpose, resourceType: UploadResourceType = 'image') {
      await getAdmin().destroy(publicIdOf(key), {
        resourceType,
        type: cloudinaryDeliveryType(purpose),
      });
    },

    /** Permanent CDN URL of a public file (avatars, portfolio). */
    publicUrl,

    /** publicUrl, or null without a key or when Cloudinary is not configured (never throws). */
    tryPublicUrl(key: string | null, resourceType: UploadResourceType = 'image'): string | null {
      if (!key || !config) return null;
      return publicUrl(key, resourceType);
    },

    privateUrl,

    /** privateUrl's link, or null when Cloudinary is not configured (never throws for that). */
    tryPrivateUrl(key: string, purpose: UploadPurpose, now: Date = new Date()): string | null {
      if (!config) return null;
      return privateUrl(key, purpose, now).url;
    },
  };
}

export type Storage = ReturnType<typeof createStorage>;
