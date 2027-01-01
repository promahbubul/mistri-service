/**
 * Staff contract: ADMIN and MANAGER run the admin panel. A MANAGER does the daily work
 * (bookings, workers, customers, complaints, shop, catalog); money, settings, reports, the audit
 * log and the staff list stay with ADMIN.
 *
 * NOT checked here (apps/api must do it in the service):
 * - every /admin route is behind authorize(...STAFF_ROLES) or authorize('ADMIN'), matching
 *   ADMIN_SECTION_ROLES below; a MANAGER acts as the "ADMIN" side of the booking, worker and order
 *   transitions (`actingRole`).
 * - POST /admin/staff: a new phone gets an account with the typed `password`, or a generated one
 *   when it is left out (shown once, mustChangePassword); an existing CUSTOMER is promoted and
 *   keeps their password unless one is typed; a WORKER or a staff member is 409
 *   PHONE_ALREADY_REGISTERED. Audit STAFF_CREATED (never the password itself).
 * - PATCH /admin/staff/:id: change the role (back to CUSTOMER removes staff access) or block.
 *   Not yourself, and never the last active ADMIN (409 CONFLICT). Blocking or a new role revokes
 *   the refresh tokens. Audit STAFF_UPDATED.
 * - a MANAGER cannot reset an ADMIN's or another staff member's password (403).
 */
import { z } from 'zod';

import { passwordSchema } from './auth.ts';
import { bdPhoneSchema, idSchema } from './common.ts';
import { userStatusSchema, type Role } from './enums.ts';
import { uploadKeySchema } from './uploads.ts';

export const STAFF_ROLES = ['ADMIN', 'MANAGER'] as const satisfies readonly Role[];
export type StaffRole = (typeof STAFF_ROLES)[number];
export const staffRoleSchema = z.enum(STAFF_ROLES).meta({ id: 'StaffRole' });

export function isStaff(role: Role | null | undefined): role is StaffRole {
  return role === 'ADMIN' || role === 'MANAGER';
}

/** The admin panel's sections and who may open each. */
export const ADMIN_SECTIONS = [
  'dashboard',
  'bookings',
  'workers',
  'customers',
  'complaints',
  'contact-messages',
  'reviews',
  'orders',
  'products',
  'stores',
  'store-sales',
  'catalog',
  'notifications',
  'commissions',
  'settlements',
  'reports',
  'sms',
  'settings',
  'audit-logs',
  'staff',
] as const;
export type AdminSection = (typeof ADMIN_SECTIONS)[number];

const ADMIN_ONLY: readonly AdminSection[] = [
  'commissions',
  'settlements',
  'reports',
  'store-sales',
  'sms',
  'settings',
  'audit-logs',
  'staff',
];

export function canOpenAdminSection(role: Role | null | undefined, section: AdminSection): boolean {
  if (role === 'ADMIN') return true;
  return role === 'MANAGER' && !ADMIN_ONLY.includes(section);
}

const nameSchema = z
  .string()
  .trim()
  .min(2, 'নাম কমপক্ষে ২ অক্ষরের হতে হবে')
  .max(100, 'নাম ১০০ অক্ষরের বেশি হতে পারবে না');

export const staffMemberSchema = z
  .object({
    id: idSchema,
    phone: z.string(),
    name: z.string().nullable(),
    role: staffRoleSchema,
    status: userStatusSchema,
    lastLoginAt: z.iso.datetime().nullable(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'StaffMember' });
export type StaffMember = z.infer<typeof staffMemberSchema>;

export const createStaffBodySchema = z
  .object({
    phone: bdPhoneSchema,
    name: nameSchema,
    role: staffRoleSchema,
    /** Left out: a generated temporary password (a new account) or the old one (a customer). */
    password: passwordSchema.optional(),
  })
  .meta({ id: 'CreateStaffBody' });
export type CreateStaffBody = z.infer<typeof createStaffBodySchema>;

export const createStaffResponseSchema = z
  .object({
    staff: staffMemberSchema,
    /** The password now set (typed or generated); null when a promoted customer keeps theirs. */
    temporaryPassword: z.string().nullable(),
  })
  .meta({ id: 'CreateStaffResponse' });
export type CreateStaffResponse = z.infer<typeof createStaffResponseSchema>;

/** Staff can block and unblock; only the person can delete their own account (DELETE /me). */
export const STAFF_SETTABLE_STATUSES = ['ACTIVE', 'BLOCKED'] as const;

/** CUSTOMER takes staff access away; the account stays. */
export const STAFF_ROLE_CHOICES = ['ADMIN', 'MANAGER', 'CUSTOMER'] as const;

export const updateStaffBodySchema = z
  .object({
    role: z.enum(STAFF_ROLE_CHOICES).optional(),
    status: z.enum(STAFF_SETTABLE_STATUSES).optional(),
    name: nameSchema.optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'অন্তত একটা তথ্য বদলান',
  })
  .meta({ id: 'UpdateStaffBody' });
export type UpdateStaffBody = z.infer<typeof updateStaffBodySchema>;

/**
 * PATCH /admin/users/:id: a customer's account. The phone number is the login, so only an ADMIN
 * changes it (403 for a MANAGER; 409 PHONE_ALREADY_REGISTERED when taken). A new phone number or
 * a block signs the customer out everywhere. `avatarKey` is the staff member's own AVATAR upload.
 */
export const adminUpdateCustomerBodySchema = z
  .object({
    name: nameSchema.optional(),
    phone: bdPhoneSchema.optional(),
    avatarKey: uploadKeySchema.optional(),
    status: z.enum(STAFF_SETTABLE_STATUSES).optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'অন্তত একটা তথ্য বদলান',
  })
  .meta({ id: 'AdminUpdateCustomerBody' });
export type AdminUpdateCustomerBody = z.infer<typeof adminUpdateCustomerBodySchema>;
