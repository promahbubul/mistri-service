/**
 * Fake sign-up guard for the MSW handlers: the support number, the limits and the block list.
 * Nothing is enforced here; the list only shows what the admin page looks like.
 */
import {
  accessBlockSchema,
  accessSettingsSchema,
  adminListAccessBlocksQuerySchema,
  contactSettingsSchema,
  createAccessBlockBodySchema,
  dataResponse,
  DEFAULT_ACCESS_SETTINGS,
  DEFAULT_CONTACT_SETTINGS,
  paginatedResponse,
  type AccessBlock,
  type AccessSettings,
  type ContactSettings,
  type SupportContact,
} from '@/contracts';

import { fail, ok, page, validationError, type MockResult } from './bookings';

const HOUR = 60 * 60 * 1000;
const uuid = (end: number) => `0193b3c4-0000-7000-8000-${String(end).padStart(12, '0')}`;

// Made-up values (AGENTS.md hard rule 3).
let settings: AccessSettings = { ...DEFAULT_ACCESS_SETTINGS, supportPhone: '+8801300000999' };
let contact: ContactSettings = {
  ...DEFAULT_CONTACT_SETTINGS,
  email: 'support@example.com',
  hours: 'প্রতিদিন সকাল ৯টা থেকে রাত ৯টা',
};
let nextId = 9_800;
let blocks: AccessBlock[] = [
  {
    id: uuid(9_701),
    kind: 'DEVICE',
    value: 'and-7f3a9c2e41d0b5aa',
    effect: 'BLOCK',
    reason: 'TOO_MANY_ACCOUNTS',
    note: null,
    hits: 4,
    expiresAt: null,
    active: true,
    createdBy: null,
    createdAt: new Date(Date.now() - 5 * HOUR).toISOString(),
  },
  {
    id: uuid(9_702),
    kind: 'IP',
    value: '203.0.113.77',
    effect: 'BLOCK',
    reason: 'TOO_MANY_OTP_IP',
    note: null,
    hits: 12,
    expiresAt: new Date(Date.now() + 19 * HOUR).toISOString(),
    active: true,
    createdBy: null,
    createdAt: new Date(Date.now() - 5 * HOUR).toISOString(),
  },
];

export const supportContact = (): SupportContact => ({
  ...contact,
  phone: contact.phone ?? settings.supportPhone,
});

export const adminContactSettings = (): MockResult =>
  ok(dataResponse(contactSettingsSchema), { data: contact });

export function updateAdminContactSettings(body: unknown): MockResult {
  const parsed = contactSettingsSchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  contact = parsed.data;
  return adminContactSettings();
}

export const adminAccessSettings = (): MockResult =>
  ok(dataResponse(accessSettingsSchema), { data: settings });

export function updateAdminAccessSettings(body: unknown): MockResult {
  const parsed = accessSettingsSchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  settings = parsed.data;
  return adminAccessSettings();
}

export function adminAccessBlocks(params: URLSearchParams): MockResult {
  const query = adminListAccessBlocksQuerySchema.safeParse(Object.fromEntries(params));
  if (!query.success) return validationError(query.error.issues);
  const { kind, effect, q } = query.data;
  const rows = blocks
    .filter((row) => (!kind || row.kind === kind) && (!effect || row.effect === effect))
    .filter((row) => !q || row.value.includes(q));
  return ok(paginatedResponse(accessBlockSchema), page(rows, query.data));
}

export function createAdminAccessBlock(
  body: unknown,
  admin: { id: string; name: string },
): MockResult {
  const parsed = createAccessBlockBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const { kind, value, effect, note, hours } = parsed.data;
  nextId += 1;
  const row: AccessBlock = {
    id: uuid(nextId),
    kind,
    value,
    effect,
    reason: 'MANUAL',
    note: note ?? null,
    hits: 0,
    expiresAt: hours ? new Date(Date.now() + hours * HOUR).toISOString() : null,
    active: true,
    createdBy: admin,
    createdAt: new Date().toISOString(),
  };
  blocks = [row, ...blocks.filter((old) => !(old.kind === kind && old.value === value))];
  return ok(dataResponse(accessBlockSchema), { data: row }, 201);
}

export function removeAdminAccessBlock(id: string): MockResult | null {
  if (!blocks.some((row) => row.id === id)) return fail(404, 'NOT_FOUND', 'ব্লকটি পাওয়া যায়নি');
  blocks = blocks.filter((row) => row.id !== id);
  return null;
}
