import {
  BrickWall,
  Droplets,
  Flame,
  Grid3x3,
  Hammer,
  PaintRoller,
  Snowflake,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react';

/**
 * The API sends a lucide icon name per skill (admins pick it). Only these are bundled, so the
 * site does not ship every lucide icon; anything else shows a wrench.
 */
const ICONS: Record<string, LucideIcon> = {
  zap: Zap,
  droplets: Droplets,
  'brick-wall': BrickWall,
  hammer: Hammer,
  'paint-roller': PaintRoller,
  snowflake: Snowflake,
  flame: Flame,
  'grid-3x3': Grid3x3,
  wrench: Wrench,
};

export function SkillIcon({ name, className }: { name: string | null; className?: string }) {
  const Icon = (name && ICONS[name]) || Wrench;
  return <Icon className={className} aria-hidden />;
}
