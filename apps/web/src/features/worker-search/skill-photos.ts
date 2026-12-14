/** Photos for the seeded skills, by slug. A skill the admin adds later shows its icon instead. */
const SKILL_PHOTOS: Record<string, string> = {
  electrician: '/images/skills/electrician.webp',
  plumber: '/images/skills/plumber.webp',
  mason: '/images/skills/mason.webp',
  painter: '/images/skills/painter.webp',
  carpenter: '/images/skills/carpenter.webp',
  'ac-fridge': '/images/skills/ac-fridge.webp',
  welder: '/images/skills/welder.webp',
  tiles: '/images/skills/tiles.webp',
};

export function skillPhoto(slug: string): string | undefined {
  return SKILL_PHOTOS[slug];
}
