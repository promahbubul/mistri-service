/**
 * Fake /admin/skills and /admin/areas for the MSW handlers. They change the rows of catalog-data.ts
 * in place: bookings, workers and products point at those rows, as the api's joins do.
 */
import {
  adminAreaSchema,
  adminSkillSchema,
  AREA_PARENT_TYPES,
  createAreaBodySchema,
  createSkillBodySchema,
  dataResponse,
  errorResponseSchema,
  updateAreaBodySchema,
  updateSkillBodySchema,
  type AdminArea,
  type AdminSkill,
} from '@/contracts';
import { z } from 'zod';

import { fail, ok, validationError, type MockResult } from './bookings';
import { bySortOrder, MOCK_AREAS, MOCK_SKILLS } from './catalog-data';
import { mockUploadUrl } from './uploads';

const nextId = (rows: readonly { id: number }[]) => Math.max(0, ...rows.map((row) => row.id)) + 1;

/** One field is wrong; the api puts the part of the request in front of its name. */
const fieldError = (
  status: number,
  code: 'CONFLICT' | 'VALIDATION_ERROR',
  path: string,
  message: string,
) => ok(errorResponseSchema, { error: { code, message, details: [{ path, message }] } }, status);

const skillAnswer = (data: AdminSkill, status?: number) =>
  ok(dataResponse(adminSkillSchema), { data }, status);
const areaAnswer = (data: AdminArea, status?: number) =>
  ok(dataResponse(adminAreaSchema), { data }, status);

/** The picture the admin uploaded in this session (no Cloudinary while mocking). */
const pictureUrl = (key: string | null) =>
  key ? (mockUploadUrl(key) ?? `https://res.cloudinary.com/mock/${key}`) : null;

function createSkill(body: unknown): MockResult {
  const parsed = createSkillBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  if (MOCK_SKILLS.some((skill) => skill.slug === parsed.data.slug)) {
    return fieldError(409, 'CONFLICT', 'body.slug', 'এই slug আগেই আছে');
  }
  const {
    icon = null,
    imageKey = null,
    group = 'MISTRI',
    isRemote = false,
    commissionRateBps = null,
    isActive = true,
    sortOrder = 0,
  } = parsed.data;
  const skill: AdminSkill = {
    ...parsed.data,
    id: nextId(MOCK_SKILLS),
    icon,
    imageKey,
    imageUrl: pictureUrl(imageKey),
    group,
    isRemote,
    commissionRateBps,
    isActive,
    sortOrder,
  };
  MOCK_SKILLS.push(skill);
  return skillAnswer(skill, 201);
}

function updateSkill(id: number, body: unknown): MockResult {
  const parsed = updateSkillBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const skill = MOCK_SKILLS.find((row) => row.id === id);
  if (!skill) return fail(404, 'NOT_FOUND', 'বিভাগ পাওয়া যায়নি');
  Object.assign(skill, parsed.data);
  if (parsed.data.imageKey !== undefined) skill.imageUrl = pictureUrl(parsed.data.imageKey);
  return skillAnswer(skill);
}

const nameTaken = (nameBn: string, parentId: number | null, exceptId?: number) =>
  MOCK_AREAS.some(
    (area) => area.nameBn === nameBn && area.parentId === parentId && area.id !== exceptId,
  );
const NAME_TAKEN = () => fieldError(409, 'CONFLICT', 'body.nameBn', 'এই নাম আগেই আছে');

function createArea(body: unknown): MockResult {
  const parsed = createAreaBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const { nameBn, nameEn = null, type, parentId = null } = parsed.data;
  const parent = MOCK_AREAS.find((area) => area.id === parentId);
  if (parentId !== null && (!parent || !AREA_PARENT_TYPES[type].includes(parent.type))) {
    const message = parent ? 'এই ধরনের এলাকা এর ভেতরে হয় না' : 'এলাকা পাওয়া যায়নি';
    return fieldError(400, 'VALIDATION_ERROR', 'body.parentId', message);
  }
  if (nameTaken(nameBn, parentId)) return NAME_TAKEN();
  const area: AdminArea = {
    id: nextId(MOCK_AREAS),
    nameBn,
    nameEn,
    type,
    parentId,
    isActive: true,
  };
  MOCK_AREAS.push(area);
  return areaAnswer(area, 201);
}

function updateArea(id: number, body: unknown): MockResult {
  const parsed = updateAreaBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const area = MOCK_AREAS.find((row) => row.id === id);
  if (!area) return fail(404, 'NOT_FOUND', 'এলাকা পাওয়া যায়নি');
  if (parsed.data.nameBn && nameTaken(parsed.data.nameBn, area.parentId, id)) return NAME_TAKEN();
  return areaAnswer(Object.assign(area, parsed.data));
}

function remove(kind: 'skills' | 'areas', id: number, used: boolean): MockResult {
  const rows: { id: number; parentId?: number | null }[] =
    kind === 'skills' ? MOCK_SKILLS : MOCK_AREAS;
  const index = rows.findIndex((row) => row.id === id);
  if (index < 0) return fail(404, 'NOT_FOUND', 'পাওয়া যায়নি');
  if (used || rows.some((row) => row.parentId === id)) {
    return fail(409, 'CONFLICT', 'এটা আগে ব্যবহার হয়েছে, তাই মোছা যাবে না। চাইলে বন্ধ রাখুন।');
  }
  rows.splice(index, 1);
  return { status: 204, body: null };
}

/**
 * The caller checks that the user is an admin. `id` is empty for the list and a new row; `used`
 * only matters for DELETE.
 */
export function adminCatalogRoute(
  kind: 'skills' | 'areas',
  method: string,
  id: string,
  body: unknown,
  used: boolean,
): MockResult {
  if (method === 'DELETE') return remove(kind, Number(id), used);
  if (kind === 'skills') {
    if (method === 'POST') return createSkill(body);
    if (method === 'PATCH') return updateSkill(Number(id), body);
    const data = [...MOCK_SKILLS].sort(bySortOrder);
    return ok(dataResponse(z.array(adminSkillSchema)), { data });
  }
  if (method === 'POST') return createArea(body);
  if (method === 'PATCH') return updateArea(Number(id), body);
  return ok(dataResponse(z.array(adminAreaSchema)), { data: MOCK_AREAS });
}
