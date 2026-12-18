/**
 * Upload contract (Phase D): the client asks the api to sign an upload, then POSTs the file straight
 * to Cloudinary. The api never sees the bytes, so the rules here are the single source for allowed
 * types, size limits, privacy and key format. See docs/STORAGE.md and docs/decisions/0005.
 */
import { z } from 'zod';

import { actingRole, type Role } from './enums.ts';

export const UPLOAD_PURPOSES = [
  'AVATAR',
  'PORTFOLIO',
  'NID',
  'BOOKING_REQUEST',
  'BOOKING_BEFORE',
  'BOOKING_AFTER',
  'PAYMENT_PROOF',
  'PRODUCT',
  'SKILL',
  'CERTIFICATE',
] as const;
export type UploadPurpose = (typeof UPLOAD_PURPOSES)[number];
export const uploadPurposeSchema = z.enum(UPLOAD_PURPOSES).meta({ id: 'UploadPurpose' });

export const IMAGE_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const VIDEO_CONTENT_TYPES = ['video/mp4'] as const;
export const UPLOAD_CONTENT_TYPES = [...IMAGE_CONTENT_TYPES, ...VIDEO_CONTENT_TYPES] as const;
export type UploadContentType = (typeof UPLOAD_CONTENT_TYPES)[number];
export const uploadContentTypeSchema = z
  .enum(UPLOAD_CONTENT_TYPES)
  .meta({ id: 'UploadContentType' });

/** Cloudinary format name for each content type (used in `allowed_formats`). */
export const CLOUDINARY_FORMATS: Record<UploadContentType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
};

export type UploadResourceType = 'image' | 'video';

/** Cloudinary resource type: decides the upload URL (`/image/upload` or `/video/upload`). */
export function uploadResourceType(contentType: UploadContentType): UploadResourceType {
  return contentType.startsWith('video/') ? 'video' : 'image';
}

const MB = 1024 * 1024;

export interface UploadRule {
  /**
   * public: Cloudinary `type=upload`, permanent CDN URL.
   * private: Cloudinary `type=authenticated`, only through short-lived download URLs.
   */
  access: 'public' | 'private';
  /** First segment of the storage key. */
  prefix: string;
  contentTypes: readonly UploadContentType[];
  maxImageBytes: number;
  /** null when videos are not allowed for this purpose. */
  maxVideoBytes: number | null;
  /** Lifetime of a download URL for private files; null for public files. */
  readUrlTtlSeconds: number | null;
}

const privateImage = (prefix: string, readUrlTtlSeconds: number): UploadRule => ({
  access: 'private',
  prefix,
  contentTypes: IMAGE_CONTENT_TYPES,
  maxImageBytes: 5 * MB,
  maxVideoBytes: null,
  readUrlTtlSeconds,
});

export const UPLOAD_RULES: Record<UploadPurpose, UploadRule> = {
  AVATAR: {
    access: 'public',
    prefix: 'avatars',
    contentTypes: IMAGE_CONTENT_TYPES,
    maxImageBytes: 5 * MB,
    maxVideoBytes: null,
    readUrlTtlSeconds: null,
  },
  PORTFOLIO: {
    access: 'public',
    prefix: 'portfolio',
    contentTypes: UPLOAD_CONTENT_TYPES,
    maxImageBytes: 5 * MB,
    maxVideoBytes: 50 * MB,
    readUrlTtlSeconds: null,
  },
  NID: privateImage('nid', 5 * 60),
  BOOKING_REQUEST: privateImage('booking-request', 15 * 60),
  BOOKING_BEFORE: privateImage('booking-before', 15 * 60),
  BOOKING_AFTER: privateImage('booking-after', 15 * 60),
  PAYMENT_PROOF: privateImage('payment-proof', 15 * 60),
  // Shop product photos (decision 0006): uploaded by admins only, shown to everyone.
  PRODUCT: {
    access: 'public',
    prefix: 'products',
    contentTypes: IMAGE_CONTENT_TYPES,
    maxImageBytes: 5 * MB,
    maxVideoBytes: null,
    readUrlTtlSeconds: null,
  },
  // Engineers' degree certificates (decision 0008): private like the NID, only admins look.
  CERTIFICATE: privateImage('certificate', 5 * 60),
  // Category pictures (decision 0008): admins only, shown to everyone instead of the icon.
  SKILL: {
    access: 'public',
    prefix: 'skills',
    contentTypes: IMAGE_CONTENT_TYPES,
    maxImageBytes: 2 * MB,
    maxVideoBytes: null,
    readUrlTtlSeconds: null,
  },
};

/** Purposes only an admin may upload (product photos). Everything else: any signed-in user. */
export const ADMIN_ONLY_UPLOAD_PURPOSES = [
  'PRODUCT',
  'SKILL',
] as const satisfies readonly UploadPurpose[];

/** POST /uploads/sign: false → 403 FORBIDDEN. */
export function canUploadPurpose(purpose: UploadPurpose, role: Role): boolean {
  return (
    actingRole(role) === 'ADMIN' ||
    !(ADMIN_ONLY_UPLOAD_PURPOSES as readonly UploadPurpose[]).includes(purpose)
  );
}

/** Cloudinary delivery type for a purpose. */
export function cloudinaryDeliveryType(purpose: UploadPurpose): 'upload' | 'authenticated' {
  return UPLOAD_RULES[purpose].access === 'public' ? 'upload' : 'authenticated';
}

/** How long the client may use a signature (Cloudinary itself accepts it for 1 hour). */
export const UPLOAD_URL_TTL_SECONDS = 5 * 60;
/** Clients resize images to this longest side before upload (saves data on slow networks). */
export const CLIENT_IMAGE_MAX_DIMENSION = 1600;
export const CLIENT_IMAGE_QUALITY = 0.8;
/**
 * Incoming transformation signed into every image upload: Cloudinary limits the size and strips
 * all metadata (EXIF/GPS) before storing, even if the client forgot to.
 */
export const CLOUDINARY_IMAGE_TRANSFORMATION = `c_limit,w_${CLIENT_IMAGE_MAX_DIMENSION},h_${CLIENT_IMAGE_MAX_DIMENSION}/fl_force_strip`;

/** Largest allowed size for this purpose and content type, or null when the type is not allowed. */
export function maxUploadBytes(purpose: UploadPurpose, contentType: UploadContentType) {
  const rule = UPLOAD_RULES[purpose];
  if (!rule.contentTypes.includes(contentType)) return null;
  return uploadResourceType(contentType) === 'video' ? rule.maxVideoBytes : rule.maxImageBytes;
}

// ── POST /uploads/sign ──────────────────────────────────────────────────

export const signUploadBodySchema = z
  .object({
    purpose: uploadPurposeSchema,
    contentType: uploadContentTypeSchema,
    sizeBytes: z.number().int().positive('ফাইল খালি'),
  })
  .superRefine((body, ctx) => {
    const max = maxUploadBytes(body.purpose, body.contentType);
    if (max === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['contentType'],
        message: 'এই ধরনের ফাইল এখানে দেওয়া যাবে না',
      });
    } else if (body.sizeBytes > max) {
      ctx.addIssue({
        code: 'custom',
        path: ['sizeBytes'],
        message: `ফাইল অনেক বড় (সর্বোচ্চ ${Math.round(max / MB)} MB)`,
      });
    }
  })
  .meta({ id: 'SignUploadBody' });
export type SignUploadBody = z.infer<typeof signUploadBodySchema>;

/** Multipart fields the client sends to Cloudinary unchanged, followed by `file`. */
export const cloudinaryUploadFieldsSchema = z
  .object({
    api_key: z.string(),
    timestamp: z.string().regex(/^\d+$/),
    public_id: z.string(),
    type: z.enum(['upload', 'authenticated']),
    allowed_formats: z.string(),
    overwrite: z.literal('false'),
    transformation: z.string().optional().meta({ description: 'Images only.' }),
    signature: z.string(),
  })
  .meta({ id: 'CloudinaryUploadFields' });
export type CloudinaryUploadFields = z.infer<typeof cloudinaryUploadFieldsSchema>;

export const signUploadResponseSchema = z
  .object({
    key: z.string().meta({ description: 'Send this key to the endpoint that uses the file.' }),
    uploadUrl: z.url().meta({
      description: 'https://api.cloudinary.com/v1_1/<cloud>/<image|video>/upload',
    }),
    method: z.literal('POST'),
    fields: cloudinaryUploadFieldsSchema,
    expiresAt: z.iso.datetime(),
  })
  .meta({ id: 'SignUploadResponse' });
export type SignUploadResponse = z.infer<typeof signUploadResponseSchema>;

// ── Storage keys: <prefix>/<userId>/<fileId> ───────────────────────────
// Cloudinary public_id = <CLOUDINARY_FOLDER>/<key>; only the api adds the folder.

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const PREFIXES = UPLOAD_PURPOSES.map((purpose) => UPLOAD_RULES[purpose].prefix).join('|');
const KEY_PATTERN = new RegExp(`^(${PREFIXES})/(${UUID})/(${UUID})$`);

/** A storage key sent back by a client (e.g. avatarKey). The api must still check ownership. */
export const uploadKeySchema = z
  .string()
  .regex(KEY_PATTERN, 'সঠিক ফাইল নয়')
  .meta({ id: 'UploadKey', example: 'avatars/0193b3c4-…/0194a1b2-…' });

/** Build the key for a new upload. `fileId` is a fresh random UUID (never user data). */
export function buildUploadKey(purpose: UploadPurpose, userId: string, fileId: string): string {
  return `${UPLOAD_RULES[purpose].prefix}/${userId}/${fileId}`;
}

/** Split a key into its parts, or null when it is not a valid upload key. */
export function parseUploadKey(
  key: string,
): { purpose: UploadPurpose; userId: string; fileId: string } | null {
  const match = KEY_PATTERN.exec(key);
  if (!match) return null;
  const [, prefix, userId, fileId] = match;
  const purpose = UPLOAD_PURPOSES.find((p) => UPLOAD_RULES[p].prefix === prefix);
  if (!purpose || !userId || !fileId) return null;
  return { purpose, userId, fileId };
}

/** True when `key` is a `purpose` upload made by `userId`: use before saving any client-sent key. */
export function isUploadKeyOwnedBy(key: string, purpose: UploadPurpose, userId: string): boolean {
  const parsed = parseUploadKey(key);
  return parsed !== null && parsed.purpose === purpose && parsed.userId === userId.toLowerCase();
}
