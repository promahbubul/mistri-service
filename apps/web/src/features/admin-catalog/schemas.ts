import {
  areaTypeSchema,
  createAreaBodySchema,
  createSkillBodySchema,
  skillGroupSchema,
  toBanglaDigits,
  type AdminSkill,
  type CreateSkillBody,
  type SkillGroup,
  type UpdateSkillBody,
} from '@/contracts';
import { z } from 'zod';

import { commissionSettingsFormSchema, typed } from '@/features/admin-settings/schemas';

const api = createSkillBodySchema.shape;
export const SORT_ORDER_MAX = 1000;

/** Empty = the default rate. Otherwise the same percent, with the same limit, as in the settings. */
const rate = z.string().transform((value, ctx) => {
  if (value.trim() === '') return null;
  const parsed = commissionSettingsFormSchema.shape.defaultRateBps.safeParse(value);
  if (parsed.success) return parsed.data;
  ctx.addIssue({ code: 'custom', message: parsed.error.issues[0]?.message });
  return z.NEVER;
});

/** The rate and the order are typed; the output is the api's. */
export const skillFormSchema = z.object({
  nameBn: api.nameBn,
  nameEn: api.nameEn,
  slug: api.slug.min(1, 'লিংকের নাম লিখুন'),
  icon: z.string(),
  group: skillGroupSchema,
  isRemote: z.boolean(),
  /** The picture: its key goes to the api, the URL is only for the preview. */
  image: z.object({ key: z.string(), url: z.string() }).nullable(),
  commissionRateBps: rate,
  sortOrder: typed(/^\d{1,9}$/, 'ক্রম পূর্ণ সংখ্যায় লিখুন')
    .transform(Number)
    .pipe(
      z.number().max(SORT_ORDER_MAX, `ক্রম ${toBanglaDigits(SORT_ORDER_MAX)}-এর বেশি দেওয়া যাবে না`),
    ),
});
export type SkillFormValues = z.input<typeof skillFormSchema>;
export type SkillFormData = z.output<typeof skillFormSchema>;

/** A new one goes to the end of the list. */
export const newSkill = (
  skills: readonly AdminSkill[],
  group: SkillGroup = 'MISTRI',
): SkillFormValues => ({
  nameBn: '',
  nameEn: '',
  slug: '',
  icon: 'wrench',
  group,
  isRemote: false,
  image: null,
  commissionRateBps: '',
  sortOrder: String(Math.min(SORT_ORDER_MAX, Math.max(-1, ...skills.map((s) => s.sortOrder)) + 1)),
});

export const toSkillForm = (skill: AdminSkill): SkillFormValues => ({
  nameBn: skill.nameBn,
  nameEn: skill.nameEn,
  slug: skill.slug,
  icon: skill.icon ?? '',
  group: skill.group,
  isRemote: skill.isRemote,
  image: skill.imageKey && skill.imageUrl ? { key: skill.imageKey, url: skill.imageUrl } : null,
  commissionRateBps: skill.commissionRateBps === null ? '' : String(skill.commissionRateBps / 100),
  sortOrder: String(skill.sortOrder),
});

/** POST /admin/skills: the form without the preview URL. */
export const newSkillBody = ({ image, ...rest }: SkillFormData): CreateSkillBody => ({
  ...rest,
  imageKey: image?.key ?? null,
});

/** Only what differs, so another admin's change to the rest is kept. Null when nothing. */
export function changedSkill(saved: AdminSkill, next: SkillFormData): UpdateSkillBody | null {
  const body: UpdateSkillBody = {
    ...(next.nameBn !== saved.nameBn && { nameBn: next.nameBn }),
    ...(next.nameEn !== saved.nameEn && { nameEn: next.nameEn }),
    ...(next.icon !== (saved.icon ?? '') && { icon: next.icon }),
    ...(next.group !== saved.group && { group: next.group }),
    ...(next.isRemote !== saved.isRemote && { isRemote: next.isRemote }),
    ...((next.image?.key ?? null) !== saved.imageKey && { imageKey: next.image?.key ?? null }),
    ...(next.commissionRateBps !== saved.commissionRateBps && {
      commissionRateBps: next.commissionRateBps,
    }),
    ...(next.sortOrder !== saved.sortOrder && { sortOrder: next.sortOrder }),
  };
  return Object.keys(body).length > 0 ? body : null;
}

/** "AC & Fridge" → "ac-fridge" */
export const slugFrom = (nameEn: string) =>
  nameEn
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** The <select> gives text, and an empty field means "none"; the api's own rules do the rest. */
export const areaFormSchema = z
  .object({ type: areaTypeSchema, parentId: z.string(), nameBn: z.string(), nameEn: z.string() })
  .transform(({ parentId, nameEn, ...rest }): z.input<typeof createAreaBodySchema> => ({
    ...rest,
    parentId: parentId === '' ? null : parentId,
    nameEn: nameEn.trim() || null,
  }))
  .pipe(createAreaBodySchema);
export type AreaFormValues = z.input<typeof areaFormSchema>;
export type AreaFormData = z.output<typeof areaFormSchema>;
