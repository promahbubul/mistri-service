/**
 * Staff contract: ADMIN and MANAGER run the admin panel. A MANAGER does the daily work
 * (bookings, workers, customers, complaints, shop, catalog); money, settings, reports, the audit
 * log and the staff list stay with ADMIN.
 *
 * NOT checked here (apps/api must do it in the service):
 * - every /admin route is behind authorize(...STAFF_ROLES) or authorize('ADMIN'), matching
 *   ADMIN_SECTION_ROLES below; a MANAGER acts as the "ADMIN" side of the booking, worker and order
 *   transitions (`actingRole`).
 * - POST /admin/staff: a new phone gets an account with a temporary password (shown once,
 *   mustChangePassword); an existing CUSTOMER is promoted (no new password); a WORKER or a staff
 *   member is 409 PHONE_ALREADY_REGISTERED. Audit STAFF_CREATED.
 * - PATCH /admin/staff/:id: change the role (back to CUSTOMER removes staff access) or block.
 *   Not yourself, and never the last active ADMIN (409 CONFLICT). Blocking or a new role revokes
 *   the refresh tokens. Audit STAFF_UPDATED.
 * - a MANAGER cannot reset an ADMIN's or another staff member's password (403).
 */
import { z } from 'zod';

import { bdPhoneSchema, idSchema } from './common.ts';
import { userStatusSchema, type Role } from './enums.ts';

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
  'orders',
  'products',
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
  .object({ phone: bdPhoneSchema, name: nameSchema, role: staffRoleSchema })
  .meta({ id: 'CreateStaffBody' });
export type CreateStaffBody = z.infer<typeof createStaffBodySchema>;

export const createStaffResponseSchema = z
  .object({
    staff: staffMemberSchema,
    /** Null when an existing customer was promoted: they keep their password. */
    temporaryPassword: z.string().nullable(),
  })
  .meta({ id: 'CreateStaffResponse' });
export type CreateStaffResponse = z.infer<typeof createStaffResponseSchema>;

/** CUSTOMER takes staff access away; the account stays. */
export const STAFF_ROLE_CHOICES = ['ADMIN', 'MANAGER', 'CUSTOMER'] as const;

export const updateStaffBodySchema = z
  .object({
    role: z.enum(STAFF_ROLE_CHOICES).optional(),
    status: userStatusSchema.optional(),
    name: nameSchema.optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'অন্তত একটা তথ্য বদলান',
  })
  .meta({ id: 'UpdateStaffBody' });
export type UpdateStaffBody = z.infer<typeof updateStaffBodySchema>;

/** PATCH /admin/users/:id: a customer's own details. */
export const adminUpdateCustomerBodySchema = z
  .object({ name: nameSchema })
  .meta({ id: 'AdminUpdateCustomerBody' });
export type AdminUpdateCustomerBody = z.infer<typeof adminUpdateCustomerBodySchema>;
