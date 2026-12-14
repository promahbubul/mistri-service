import {
  BrickWall,
  Car,
  Cctv,
  Droplets,
  Fan,
  Flame,
  Grid3x3,
  Hammer,
  KeyRound,
  Leaf,
  PaintRoller,
  Shovel,
  Snowflake,
  Sparkles,
  Tv,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react-native';

/**
 * The API sends a lucide icon name per skill (admins pick it from the same list on the web). Only these are bundled, so the
 * app does not ship every lucide icon; anything else shows a wrench.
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
  fan: Fan,
  tv: Tv,
  car: Car,
  cctv: Cctv,
  'key-round': KeyRound,
  shovel: Shovel,
  leaf: Leaf,
  sparkles: Sparkles,
};

export function SkillIcon({
  name,
  size = 24,
  color,
}: {
  name: string | null;
  size?: number;
  color: string;
}) {
  const Icon = (name && ICONS[name]) || Wrench;
  return <Icon size={size} color={color} />;
}
