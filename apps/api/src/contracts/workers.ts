/**
 * Worker contract (Phase D, M10 part 2): apply, own profile, availability, portfolio,
 * public search and profile, and the admin list with the NID view.
 * Status changes (approve, reject, …) are in worker-status.ts.
 *
 * NOT checked here (apps/api must do it in the service):
 * - every upload key belongs to the caller and has the right purpose (`isUploadKeyOwnedBy`):
 *   NID for nidFrontKey/nidBackKey, AVATAR for avatarKey, PORTFOLIO for mediaKey
 * - skill and area ids exist and are active
 * - NID: store AES-256-GCM ciphertext + HMAC-SHA256 hash (unique, NID_ALREADY_REGISTERED);
 *   never log it, never return it except from GET /admin/workers/:id/nid (writes audit_logs)
 * - apply: creates the worker (PENDING_VERIFICATION) and sets users.role to WORKER in one
 *   transaction; a REJECTED worker re-applies with the same body (REAPPLY in worker-status.ts)
 * - only APPROVED workers appear in search and public profiles, or change availability
 * - public responses never include the phone number or NID (customers book, the admin assigns)
 * - engineers (decision 0008): `engineer` is required when a chosen skill is in the ENGINEER group
 *   and refused when none is; its certificateKey is the caller's CERTIFICATE upload. The
 *   certificate is private: only GET /admin/workers/:id/certificate shows it (audited).
 */
import { z } from 'zod';

import { passwordSchema } from './auth.ts';
import { catalogIdSchema, areaSchema, skillSchema } from './catalog.ts';
import { bdPhoneSchema, idSchema, paginationQuerySchema, poishaSchema } from './common.ts';
import { availabilitySchema, mediaTypeSchema, workerStatusSchema, type Role } from './enums.ts';
import { uploadKeySchema } from './uploads.ts';

export const WORKER_MAX_SKILLS = 5;
export const WORKER_MAX_AREAS = 10;
export const WORKER_MAX_EXPERIENCE_YEARS = 60;
export const WORKER_BIO_MAX_LENGTH = 1000;
export const WORKER_TRAINING_MAX_LENGTH = 500;
export const WORKER_CONTRACT_NOTE_MAX_LENGTH = 255;
/** ৳50,000 a day: a typo guard, not a business rule. */
export const WORKER_MAX_DAILY_RATE = 50_000 * 100;
export const PORTFOLIO_MAX_ITEMS = 20;
export const PORTFOLIO_CAPTION_MAX_LENGTH = 255;
export const ENGINEER_DEGREE_MAX_LENGTH = 100;
export const ENGINEER_INSTITUTION_MAX_LENGTH = 150;
export const ENGINEER_MEMBERSHIP_MAX_LENGTH = 50;
export const ENGINEER_MIN_PASSING_YEAR = 1960;
/** ৳1,00,000 a consultation: a typo guard, not a business rule. */
export const ENGINEER_MAX_CONSULTATION_FEE = 100_000 * 100;

const timestampSchema = z.iso.datetime({ message: 'সঠিক সময় নয়' });

// ── NID number ──────────────────────────────────────────────────────────

const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';

/**
 * Bangladeshi NID number: 10 (smart card), 13 or 17 digits (old cards).
 * Spaces and dashes are ignored and Bangla digits are accepted; the result is ASCII digits only.
 */
export const nidNumberSchema = z
  .string()
  .transform((value) =>
    value.replace(/[\s-]/g, '').replace(/[০-৯]/g, (digit) => String(BANGLA_DIGITS.indexOf(digit))),
  )
  .pipe(z.string().regex(/^(\d{10}|\d{13}|\d{17})$/, 'সঠিক NID নম্বর দিন (১০, ১৩ বা ১৭ সংখ্যা)'))
  .meta({ id: 'NidNumber', example: '1234567890' });

// ── Shared field rules ──────────────────────────────────────────────────

const uniqueIds = (min: number, max: number, minMessage: string, maxMessage: string) =>
  z
    .array(catalogIdSchema)
    .min(min, minMessage)
    .max(max, maxMessage)
    .refine((ids) => new Set(ids).size === ids.length, 'একই জিনিস দুবার দেওয়া যাবে না');

const skillIdsSchema = uniqueIds(
  1,
  WORKER_MAX_SKILLS,
  'অন্তত একটা কাজের বিভাগ বাছুন',
  `সর্বোচ্চ ${WORKER_MAX_SKILLS}টা বিভাগ বাছা যাবে`,
);
const areaIdsSchema = uniqueIds(
  1,
  WORKER_MAX_AREAS,
  'অন্তত একটা কাজের এলাকা বাছুন',
  `সর্বোচ্চ ${WORKER_MAX_AREAS}টা এলাকা বাছা যাবে`,
);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `${max} অক্ষরের বেশি লেখা যাবে না`)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional();

const profileFields = {
  skillIds: skillIdsSchema,
  areaIds: areaIdsSchema,
  experienceYears: z
    .number()
    .int('পূর্ণ বছর লিখুন')
    .min(0)
    .max(WORKER_MAX_EXPERIENCE_YEARS, 'সঠিক অভিজ্ঞতা লিখুন'),
  training: optionalText(WORKER_TRAINING_MAX_LENGTH),
  bio: optionalText(WORKER_BIO_MAX_LENGTH),
  dailyRate: poishaSchema
    .refine((value) => value > 0, 'দৈনিক মজুরি লিখুন')
    .refine((value) => value <= WORKER_MAX_DAILY_RATE, 'দৈনিক মজুরি ঠিক আছে কিনা দেখুন')
    .nullable()
    .optional()
    .meta({ description: 'Poisha. null = "আলোচনা সাপেক্ষে".' }),
  contractNote: optionalText(WORKER_CONTRACT_NOTE_MAX_LENGTH).meta({
    description: 'চুক্তিভিত্তিক কাজের দামের বিবরণ',
  }),
};

// ── Engineers (decision 0008) ───────────────────────────────────────────

const requiredText = (max: number, message: string) =>
  z.string().trim().min(2, message).max(max, `${max} অক্ষরের বেশি লেখা যাবে না`);

/** What an engineer tells about themselves; everything here is shown on the public profile. */
export const engineerDetailsSchema = z
  .object({
    degree: requiredText(ENGINEER_DEGREE_MAX_LENGTH, 'ডিগ্রির নাম লিখুন').meta({
      example: 'BSc in Civil Engineering',
    }),
    institution: requiredText(ENGINEER_INSTITUTION_MAX_LENGTH, 'প্রতিষ্ঠানের নাম লিখুন'),
    passingYear: z
      .number()
      .int('সঠিক বছর লিখুন')
      .min(ENGINEER_MIN_PASSING_YEAR, 'সঠিক বছর লিখুন')
      .refine((year) => year <= new Date().getUTCFullYear(), 'সঠিক বছর লিখুন'),
    membershipNo: optionalText(ENGINEER_MEMBERSHIP_MAX_LENGTH).meta({
      description: 'IEB or another professional body, optional',
    }),
    consultationFee: poishaSchema
      .refine((value) => value > 0, 'পরামর্শ ফি লিখুন')
      .refine((value) => value <= ENGINEER_MAX_CONSULTATION_FEE, 'পরামর্শ ফি ঠিক আছে কিনা দেখুন')
      .nullable()
      .optional()
      .meta({ description: 'Poisha. null = "আলোচনা সাপেক্ষে".' }),
  })
  .meta({ id: 'EngineerDetails' });
export type EngineerDetails = z.input<typeof engineerDetailsSchema>;

/** At application time the degree certificate is needed too. */
export const engineerApplicationSchema = engineerDetailsSchema
  .extend({
    certificateKey: uploadKeySchema.meta({ description: 'CERTIFICATE upload key.' }),
  })
  .meta({ id: 'EngineerApplication' });

/** The public view: no certificate. */
export const engineerInfoSchema = z
  .object({
    degree: z.string(),
    institution: z.string(),
    passingYear: z.number().int(),
    membershipNo: z.string().nullable(),
    consultationFee: poishaSchema.nullable(),
  })
  .meta({ id: 'EngineerInfo' });
export type EngineerInfo = z.infer<typeof engineerInfoSchema>;

// ── POST /workers/apply (signed-in customer, or a REJECTED worker) ──────

export const applyWorkerBodySchema = z
  .object({
    nidNumber: nidNumberSchema,
    nidFrontKey: uploadKeySchema.meta({ description: 'NID upload key (front side).' }),
    nidBackKey: uploadKeySchema.meta({ description: 'NID upload key (back side).' }),
    avatarKey: uploadKeySchema
      .optional()
      .meta({ description: 'AVATAR key; saved to the user like PATCH /me.' }),
    ...profileFields,
    engineer: engineerApplicationSchema
      .optional()
      .meta({ description: 'Required when a chosen skill is in the ENGINEER group.' }),
  })
  .refine((body) => body.nidFrontKey !== body.nidBackKey, {
    path: ['nidBackKey'],
    message: 'NID-এর পেছনের ছবি আলাদা দিন',
  })
  .meta({ id: 'ApplyWorkerBody' });
export type ApplyWorkerBody = z.input<typeof applyWorkerBodySchema>;
export type ApplyWorkerData = z.output<typeof applyWorkerBodySchema>;

// ── PATCH /workers/me ───────────────────────────────────────────────────

/** Profile edits do not need a new review. The NID can only change by re-applying. */
export const updateWorkerProfileBodySchema = z
  .object({
    ...profileFields,
    /** The certificate can only change by re-applying, like the NID. */
    engineer: engineerDetailsSchema.partial(),
  })
  .partial()
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'অন্তত একটা তথ্য বদলান',
  })
  .meta({ id: 'UpdateWorkerProfileBody' });
export type UpdateWorkerProfileBody = z.input<typeof updateWorkerProfileBodySchema>;
export type UpdateWorkerProfileData = z.output<typeof updateWorkerProfileBodySchema>;

// ── PATCH /admin/workers/:id (staff) ────────────────────────────────────

/**
 * The staff edit a worker's profile with the same rules as the worker, plus the name, the photo
 * and the certificate. The phone number and the NID are for an ADMIN only (403 for a MANAGER).
 * Upload keys are the staff member's own uploads. A new phone number signs the worker out
 * everywhere; a taken one is 409 PHONE_ALREADY_REGISTERED, a taken NID 409 NID_ALREADY_REGISTERED.
 * Audit WORKER_UPDATED with the names of the changed fields, never the NID.
 */
export const ADMIN_ONLY_WORKER_FIELDS = [
  'phone',
  'nidNumber',
  'nidFrontKey',
  'nidBackKey',
] as const;

/** May `role` send this PATCH /admin/workers/:id body? False → 403 FORBIDDEN. */
export function canUpdateWorkerFields(role: Role, body: object): boolean {
  return role === 'ADMIN' || !ADMIN_ONLY_WORKER_FIELDS.some((field) => field in body);
}

const workerNameSchema = z
  .string()
  .trim()
  .min(2, 'নাম কমপক্ষে ২ অক্ষরের হতে হবে')
  .max(100, 'নাম ১০০ অক্ষরের বেশি হতে পারবে না');

export const adminUpdateWorkerBodySchema = z
  .object({
    name: workerNameSchema,
    phone: bdPhoneSchema,
    avatarKey: uploadKeySchema.meta({ description: 'AVATAR upload key.' }),
    nidNumber: nidNumberSchema,
    nidFrontKey: uploadKeySchema.meta({ description: 'NID upload key (front side).' }),
    nidBackKey: uploadKeySchema.meta({ description: 'NID upload key (back side).' }),
    ...profileFields,
    engineer: engineerApplicationSchema.partial(),
  })
  .partial()
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'অন্তত একটা তথ্য বদলান',
  })
  .meta({ id: 'AdminUpdateWorkerBody' });
export type AdminUpdateWorkerBody = z.input<typeof adminUpdateWorkerBodySchema>;
export type AdminUpdateWorkerData = z.output<typeof adminUpdateWorkerBodySchema>;

// ── POST /admin/workers (staff) ─────────────────────────────────────────

/**
 * The staff apply for a worker who came to the office: the application of POST /workers/apply plus
 * who it is for. The worker still waits for approval. A new phone gets an account with the typed
 * `password`, or a generated one (shown once, mustChangePassword); an existing CUSTOMER becomes
 * the worker and keeps their password; anyone else is 409 PHONE_ALREADY_REGISTERED.
 */
export const adminCreateWorkerBodySchema = z
  .object({
    phone: bdPhoneSchema,
    name: workerNameSchema,
    password: passwordSchema.optional(),
    ...applyWorkerBodySchema.shape,
  })
  .refine((body) => body.nidFrontKey !== body.nidBackKey, {
    path: ['nidBackKey'],
    message: 'NID-এর পেছনের ছবি আলাদা দিন',
  })
  .meta({ id: 'AdminCreateWorkerBody' });
export type AdminCreateWorkerBody = z.input<typeof adminCreateWorkerBodySchema>;
export type AdminCreateWorkerData = z.output<typeof adminCreateWorkerBodySchema>;

// ── PATCH /workers/me/availability (APPROVED only) ──────────────────────

export const updateAvailabilityBodySchema = z
  .object({ availability: availabilitySchema })
  .meta({ id: 'UpdateAvailabilityBody' });
export type UpdateAvailabilityBody = z.infer<typeof updateAvailabilityBodySchema>;

// ── POST /workers/me/portfolio, DELETE /workers/me/portfolio/:id ────────

export const createPortfolioItemBodySchema = z
  .object({
    mediaKey: uploadKeySchema.meta({ description: 'PORTFOLIO upload key.' }),
    mediaType: mediaTypeSchema,
    caption: optionalText(PORTFOLIO_CAPTION_MAX_LENGTH),
  })
  .meta({ id: 'CreatePortfolioItemBody' });
export type CreatePortfolioItemBody = z.input<typeof createPortfolioItemBodySchema>;
export type CreatePortfolioItemData = z.output<typeof createPortfolioItemBodySchema>;

export const portfolioItemSchema = z
  .object({
    id: idSchema,
    mediaType: mediaTypeSchema,
    url: z.url().meta({ description: 'Public CDN URL.' }),
    caption: z.string().nullable(),
    sortOrder: z.number().int(),
    createdAt: timestampSchema,
  })
  .meta({ id: 'PortfolioItem' });
export type PortfolioItem = z.infer<typeof portfolioItemSchema>;

// ── Public views: GET /workers, GET /workers/:id ────────────────────────

/** One row in the search list. No phone number: customers book, the admin assigns. */
export const workerCardSchema = z
  .object({
    id: idSchema,
    workerCode: z.string().meta({ example: 'M247-001' }),
    name: z.string(),
    avatarUrl: z.url().nullable(),
    skills: z.array(skillSchema),
    areas: z.array(areaSchema),
    availability: availabilitySchema,
    avgRating: z.number().min(0).max(5).meta({ example: 4.8 }),
    ratingCount: z.number().int().nonnegative(),
    totalJobs: z.number().int().nonnegative(),
    experienceYears: z.number().int().nonnegative(),
    dailyRate: poishaSchema.nullable(),
    engineer: engineerInfoSchema
      .nullable()
      .meta({ description: 'Set for a worker who offers ENGINEER skills.' }),
  })
  .meta({ id: 'WorkerCard' });
export type WorkerCard = z.infer<typeof workerCardSchema>;

export const workerProfileSchema = workerCardSchema
  .extend({
    bio: z.string().nullable(),
    training: z.string().nullable(),
    contractNote: z.string().nullable(),
    portfolio: z.array(portfolioItemSchema),
    approvedAt: timestampSchema.meta({ description: '"সদস্য" since' }),
  })
  .meta({ id: 'WorkerProfile' });
export type WorkerProfile = z.infer<typeof workerProfileSchema>;

export const WORKER_SORTS = ['rating', 'jobs', 'experience'] as const;
export type WorkerSort = (typeof WORKER_SORTS)[number];

/** The skill groups (MISTRI, ENGINEER), as on the skill. */
const skillGroupSchema = skillSchema.shape.group;

/** `?online=true|false`. Not z.coerce.boolean(), which turns the string "false" into true. */
const booleanQuery = z.enum(['true', 'false']).transform((value) => value === 'true');

/**
 * GET /workers?skill=&area=&online=&sort=&cursor=&limit=. APPROVED workers only.
 * `area` includes the areas inside it (`areaWithDescendants`).
 */
export const listWorkersQuerySchema = paginationQuerySchema
  .extend({
    skill: catalogIdSchema.optional(),
    group: skillGroupSchema
      .optional()
      .meta({ description: 'Only workers with at least one skill in this group.' }),
    area: catalogIdSchema.optional(),
    online: booleanQuery.optional(),
    sort: z.enum(WORKER_SORTS).default('rating'),
  })
  .meta({ id: 'ListWorkersQuery' });
export type ListWorkersQuery = z.output<typeof listWorkersQuerySchema>;

// ── The worker's own view: GET /workers/me ──────────────────────────────

/** Fields that exist before approval are always set; the rest are null until approved. */
export const myWorkerProfileSchema = workerProfileSchema
  .extend({
    workerCode: z.string().nullable(),
    approvedAt: timestampSchema.nullable(),
    status: workerStatusSchema,
    rejectionReason: z.string().nullable().meta({ description: 'Shown when REJECTED.' }),
    createdAt: timestampSchema,
  })
  .meta({ id: 'MyWorkerProfile' });
export type MyWorkerProfile = z.infer<typeof myWorkerProfileSchema>;

// ── Admin: GET /admin/workers, GET /admin/workers/:id, GET /admin/workers/:id/nid ──

export const adminListWorkersQuerySchema = paginationQuerySchema
  .extend({
    status: workerStatusSchema.optional(),
    skill: catalogIdSchema.optional(),
    group: skillGroupSchema.optional(),
    area: catalogIdSchema.optional(),
    q: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .optional()
      .meta({ description: 'Name, phone or worker code.' }),
  })
  .meta({ id: 'AdminListWorkersQuery' });
export type AdminListWorkersQuery = z.output<typeof adminListWorkersQuerySchema>;

/** The admin sees the phone number but never the NID here (that is a separate, audited call). */
export const adminWorkerSchema = myWorkerProfileSchema
  .extend({
    userId: idSchema,
    phone: z.string().meta({ example: '+8801712345678' }),
    approvedById: idSchema.nullable(),
  })
  .meta({ id: 'AdminWorker' });
export type AdminWorker = z.infer<typeof adminWorkerSchema>;

export const adminCreateWorkerResponseSchema = z
  .object({
    worker: adminWorkerSchema,
    temporaryPassword: z
      .string()
      .nullable()
      .meta({ description: 'null when an existing customer kept their own password.' }),
  })
  .meta({ id: 'AdminCreateWorkerResponse' });
export type AdminCreateWorkerResponse = z.infer<typeof adminCreateWorkerResponseSchema>;

/** GET /admin/workers/:id/nid: decrypted number + short-lived image links. Every call is audited. */
export const workerNidResponseSchema = z
  .object({
    nidNumber: z.string(),
    frontUrl: z.url(),
    backUrl: z.url(),
    expiresAt: timestampSchema.meta({ description: 'When the image links stop working.' }),
  })
  .meta({ id: 'WorkerNidResponse' });
export type WorkerNidResponse = z.infer<typeof workerNidResponseSchema>;

/** GET /admin/workers/:id/certificate: a short-lived image link. Every call is audited. */
export const workerCertificateResponseSchema = z
  .object({
    url: z.url(),
    expiresAt: timestampSchema.meta({ description: 'When the link stops working.' }),
  })
  .meta({ id: 'WorkerCertificateResponse' });
export type WorkerCertificateResponse = z.infer<typeof workerCertificateResponseSchema>;
