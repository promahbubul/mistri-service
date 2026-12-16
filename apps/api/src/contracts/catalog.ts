/**
 * Catalog contract (Phase D): skills (কাজের বিভাগ) and areas (এলাকা).
 * Both lists are small (≈10 skills, ≈25 areas in Fulbaria), so the api returns them whole
 * and the apps cache them. Admins add or edit them from the panel.
 * Skills belong to a group, MISTRI or ENGINEER (decision 0008): the apps show them as two sections.
 */
import { z } from 'zod';

import { basisPointsSchema } from './common.ts';
import { areaTypeSchema, skillGroupSchema, type AreaType } from './enums.ts';
import { uploadKeySchema } from './uploads.ts';

/** Skill and area ids are small auto-increment integers. `coerce` so it also works in paths. */
export const catalogIdSchema = z.coerce
  .number()
  .int()
  .positive('সঠিক আইডি নয়')
  .meta({ id: 'CatalogId', example: 3 });

// ── Skills: GET /skills, admin POST/PATCH /admin/skills ─────────────────

export const skillSchema = z
  .object({
    id: catalogIdSchema,
    slug: z.string().meta({ example: 'electrician' }),
    nameBn: z.string().meta({ example: 'ইলেকট্রিশিয়ান' }),
    nameEn: z.string(),
    icon: z.string().nullable().meta({ description: 'lucide icon name, e.g. "zap"' }),
    imageUrl: z
      .string()
      .nullable()
      .meta({ description: 'Category picture (CDN URL); apps show the icon when null' }),
    group: skillGroupSchema,
    isRemote: z.boolean().meta({ description: 'Can be done online: no area needed' }),
  })
  .meta({ id: 'Skill' });
export type Skill = z.infer<typeof skillSchema>;

/** What admins see: the commission rate and hidden skills too. */
export const adminSkillSchema = skillSchema
  .extend({
    commissionRateBps: basisPointsSchema
      .nullable()
      .meta({ description: 'null = app_settings.default_commission_rate_bps' }),
    imageKey: z.string().nullable(),
    isActive: z.boolean(),
    sortOrder: z.number().int(),
  })
  .meta({ id: 'AdminSkill' });
export type AdminSkill = z.infer<typeof adminSkillSchema>;

const nameBn = z.string().trim().min(1, 'বাংলা নাম লিখুন').max(100);
const nameEn = z.string().trim().min(1, 'ইংরেজি নাম লিখুন').max(100);

export const createSkillBodySchema = z
  .object({
    slug: z
      .string()
      .trim()
      .max(50)
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'শুধু ছোট হাতের ইংরেজি অক্ষর, সংখ্যা আর - (যেমন ac-fridge)'),
    nameBn,
    nameEn,
    icon: z
      .string()
      .trim()
      .max(50)
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'lucide আইকনের নাম (যেমন zap)')
      .nullable()
      .optional(),
    /** A SKILL upload by this admin (POST /uploads/sign); null removes the picture. */
    imageKey: uploadKeySchema.nullable().optional(),
    group: skillGroupSchema.optional(),
    isRemote: z.boolean().optional(),
    commissionRateBps: basisPointsSchema.nullable().optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(1000).optional(),
  })
  .meta({ id: 'CreateSkillBody' });
export type CreateSkillBody = z.infer<typeof createSkillBodySchema>;

/** The slug is a stable identifier (used in URLs and filters), so it cannot be changed. */
export const updateSkillBodySchema = createSkillBodySchema
  .omit({ slug: true })
  .partial()
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'অন্তত একটা তথ্য বদলান',
  })
  .meta({ id: 'UpdateSkillBody' });
export type UpdateSkillBody = z.infer<typeof updateSkillBodySchema>;

// ── Areas: GET /areas, admin POST/PATCH /admin/areas ────────────────────

export const areaSchema = z
  .object({
    id: catalogIdSchema,
    nameBn: z.string().meta({ example: 'ফুলবাড়িয়া পৌরসভা' }),
    nameEn: z.string().nullable(),
    type: areaTypeSchema,
    parentId: catalogIdSchema.nullable(),
  })
  .meta({ id: 'Area' });
export type Area = z.infer<typeof areaSchema>;

export const adminAreaSchema = areaSchema
  .extend({ isActive: z.boolean() })
  .meta({ id: 'AdminArea' });
export type AdminArea = z.infer<typeof adminAreaSchema>;

/**
 * Which parent types each area type may have; an empty list means it is a top-level area.
 * The api checks the parent's type against this (it needs the DB to know the parent).
 */
export const AREA_PARENT_TYPES: Record<AreaType, readonly AreaType[]> = {
  MUNICIPALITY: [],
  UNION: [],
  WARD: ['MUNICIPALITY'],
  VILLAGE: ['UNION', 'WARD'],
  BAZAR: ['UNION', 'WARD', 'MUNICIPALITY'],
};

export const createAreaBodySchema = z
  .object({
    nameBn,
    nameEn: nameEn.nullable().optional(),
    type: areaTypeSchema,
    parentId: catalogIdSchema.nullable().optional(),
  })
  .superRefine((body, ctx) => {
    const topLevel = AREA_PARENT_TYPES[body.type].length === 0;
    const hasParent = body.parentId !== undefined && body.parentId !== null;
    if (topLevel && hasParent) {
      ctx.addIssue({
        code: 'custom',
        path: ['parentId'],
        message: 'পৌরসভা বা ইউনিয়ন অন্য এলাকার ভেতরে হয় না',
      });
    }
    if (!topLevel && !hasParent) {
      ctx.addIssue({ code: 'custom', path: ['parentId'], message: 'কোন এলাকার ভেতরে, বাছুন' });
    }
  })
  .meta({ id: 'CreateAreaBody' });
export type CreateAreaBody = z.infer<typeof createAreaBodySchema>;

/** Type and parent are fixed once created (workers and bookings point at the area). */
export const updateAreaBodySchema = z
  .object({ nameBn, nameEn: nameEn.nullable(), isActive: z.boolean() })
  .partial()
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'অন্তত একটা তথ্য বদলান',
  })
  .meta({ id: 'UpdateAreaBody' });
export type UpdateAreaBody = z.infer<typeof updateAreaBodySchema>;

// ── Helpers for the area list (used by the api filter and the app pickers) ──

export type AreaNode = Area & { children: AreaNode[] };

/** Turn the flat GET /areas list into a tree, keeping the list order. Orphans become roots. */
export function buildAreaTree(areas: readonly Area[]): AreaNode[] {
  const nodes = new Map<number, AreaNode>(areas.map((a) => [a.id, { ...a, children: [] }]));
  const roots: AreaNode[] = [];
  for (const area of areas) {
    const node = nodes.get(area.id);
    if (!node) continue;
    const parent = area.parentId === null ? undefined : nodes.get(area.parentId);
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  return roots;
}

/**
 * `areaId` and every area inside it. Searching by "ফুলবাড়িয়া পৌরসভা" therefore also finds
 * workers who listed only a ward. Safe against cycles in bad data.
 */
export function areaWithDescendants(areas: readonly Area[], areaId: number): number[] {
  const childrenOf = new Map<number, number[]>();
  for (const area of areas) {
    if (area.parentId === null) continue;
    childrenOf.set(area.parentId, [...(childrenOf.get(area.parentId) ?? []), area.id]);
  }
  const result: number[] = [];
  const seen = new Set<number>();
  const queue = [areaId];
  for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
    if (seen.has(id)) continue;
    seen.add(id);
    result.push(id);
    queue.push(...(childrenOf.get(id) ?? []));
  }
  return result;
}
