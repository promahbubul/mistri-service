/**
 * Upload contract (Phase D): the client asks for a presigned URL, then PUTs the file straight to
 * Cloudflare R2. The api never sees the bytes, so the rules here are the single source for
 * allowed types, size limits, buckets and key format. See docs/STORAGE.md.
 */
import { z } from 'zod';

export const UPLOAD_PURPOSES = [
  'AVATAR',
  'PORTFOLIO',
  'NID',
  'BOOKING_REQUEST',
  'BOOKING_BEFORE',
  'BOOKING_AFTER',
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

/** File extension used in the storage key for each content type. */
export const UPLOAD_EXTENSIONS: Record<UploadContentType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
};

const MB = 1024 * 1024;

export interface UploadRule {
  /** public: served from the public bucket/CDN. private: only through short signed URLs. */
  bucket: 'public' | 'private';
  /** First segment of the storage key. */
  prefix: string;
  contentTypes: readonly UploadContentType[];
  maxImageBytes: number;
  /** null when videos are not allowed for this purpose. */
  maxVideoBytes: number | null;
  /** Lifetime of a signed GET URL for private files; null for public files. */
  readUrlTtlSeconds: number | null;
}

export const UPLOAD_RULES: Record<UploadPurpose, UploadRule> = {
  AVATAR: {
    bucket: 'public',
    prefix: 'avatars',
    contentTypes: IMAGE_CONTENT_TYPES,
    maxImageBytes: 5 * MB,
    maxVideoBytes: null,
    readUrlTtlSeconds: null,
  },
  PORTFOLIO: {
    bucket: 'public',
    prefix: 'portfolio',
    contentTypes: UPLOAD_CONTENT_TYPES,
    maxImageBytes: 5 * MB,
    maxVideoBytes: 50 * MB,
    readUrlTtlSeconds: null,
  },
  NID: {
    bucket: 'private',
    prefix: 'nid',
    contentTypes: IMAGE_CONTENT_TYPES,
    maxImageBytes: 5 * MB,
    maxVideoBytes: null,
    readUrlTtlSeconds: 5 * 60,
  },
  BOOKING_REQUEST: {
    bucket: 'private',
    prefix: 'booking-request',
    contentTypes: IMAGE_CONTENT_TYPES,
    maxImageBytes: 5 * MB,
    maxVideoBytes: null,
    readUrlTtlSeconds: 15 * 60,
  },
  BOOKING_BEFORE: {
    bucket: 'private',
    prefix: 'booking-before',
    contentTypes: IMAGE_CONTENT_TYPES,
    maxImageBytes: 5 * MB,
    maxVideoBytes: null,
    readUrlTtlSeconds: 15 * 60,
  },
  BOOKING_AFTER: {
    bucket: 'private',
    prefix: 'booking-after',
    contentTypes: IMAGE_CONTENT_TYPES,
    maxImageBytes: 5 * MB,
    maxVideoBytes: null,
    readUrlTtlSeconds: 15 * 60,
  },
};

/** How long a presigned PUT URL stays valid. */
export const UPLOAD_URL_TTL_SECONDS = 5 * 60;
/** Clients resize images to this longest side and re-encode (which also strips EXIF/GPS). */
export const CLIENT_IMAGE_MAX_DIMENSION = 1600;
export const CLIENT_IMAGE_QUALITY = 0.8;

const isVideo = (contentType: UploadContentType) => contentType.startsWith('video/');

/** Largest allowed size for this purpose and content type, or null when the type is not allowed. */
export function maxUploadBytes(purpose: UploadPurpose, contentType: UploadContentType) {
  const rule = UPLOAD_RULES[purpose];
  if (!rule.contentTypes.includes(contentType)) return null;
  return isVideo(contentType) ? rule.maxVideoBytes : rule.maxImageBytes;
}

// ── POST /uploads/presign ───────────────────────────────────────────────

export const presignUploadBodySchema = z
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
  .meta({ id: 'PresignUploadBody' });
export type PresignUploadBody = z.infer<typeof presignUploadBodySchema>;

export const presignUploadResponseSchema = z
  .object({
    key: z.string().meta({ description: 'Send this key to the endpoint that uses the file.' }),
    uploadUrl: z.url(),
    method: z.literal('PUT'),
    headers: z.record(z.string(), z.string()).meta({
      description: 'Send exactly these headers with the PUT (Content-Type, Content-Length).',
    }),
    expiresAt: z.iso.datetime(),
  })
  .meta({ id: 'PresignUploadResponse' });
export type PresignUploadResponse = z.infer<typeof presignUploadResponseSchema>;

// ── Storage keys: <prefix>/<userId>/<fileId>.<ext> ─────────────────────

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const PREFIXES = UPLOAD_PURPOSES.map((purpose) => UPLOAD_RULES[purpose].prefix).join('|');
const EXTENSIONS = [...new Set(Object.values(UPLOAD_EXTENSIONS))].join('|');
const KEY_PATTERN = new RegExp(`^(${PREFIXES})/(${UUID})/(${UUID})\\.(${EXTENSIONS})$`);

/** A storage key sent back by a client (e.g. avatarKey). The api must still check ownership. */
export const uploadKeySchema = z
  .string()
  .regex(KEY_PATTERN, 'সঠিক ফাইল নয়')
  .meta({ id: 'UploadKey', example: 'avatars/0193b3c4-…/0194a1b2-….webp' });

/** Build the key for a new upload. `fileId` is a fresh random UUID (never user data). */
export function buildUploadKey(
  purpose: UploadPurpose,
  userId: string,
  fileId: string,
  contentType: UploadContentType,
): string {
  return `${UPLOAD_RULES[purpose].prefix}/${userId}/${fileId}.${UPLOAD_EXTENSIONS[contentType]}`;
}

/** Split a key into its parts, or null when it is not a valid upload key. */
export function parseUploadKey(
  key: string,
): { purpose: UploadPurpose; userId: string; fileId: string; extension: string } | null {
  const match = KEY_PATTERN.exec(key);
  if (!match) return null;
  const [, prefix, userId, fileId, extension] = match;
  const purpose = UPLOAD_PURPOSES.find((p) => UPLOAD_RULES[p].prefix === prefix);
  if (!purpose || !userId || !fileId || !extension) return null;
  return { purpose, userId, fileId, extension };
}

/** True when `key` is a `purpose` upload made by `userId`: use before saving any client-sent key. */
export function isUploadKeyOwnedBy(key: string, purpose: UploadPurpose, userId: string): boolean {
  const parsed = parseUploadKey(key);
  return parsed !== null && parsed.purpose === purpose && parsed.userId === userId.toLowerCase();
}
