import type { Skill as SkillRow } from '../../db/index.ts';
import type { Skill } from '../../contracts/index.ts';

import type { Storage } from '../../lib/storage.ts';

export type SkillUrls = Pick<Storage, 'tryPublicUrl'>;

/** The public view of a skill, used everywhere a skill is shown (catalog, bookings, workers…). */
export function toSkill(row: SkillRow, urls: SkillUrls): Skill {
  return {
    id: row.id,
    slug: row.slug,
    nameBn: row.nameBn,
    nameEn: row.nameEn,
    icon: row.icon,
    imageUrl: urls.tryPublicUrl(row.imageKey),
    group: row.group,
    isRemote: row.isRemote,
  };
}
