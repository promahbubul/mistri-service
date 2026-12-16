import {
  BrickWall,
  Building2,
  Car,
  Cctv,
  Code,
  Cog,
  DraftingCompass,
  Droplets,
  Fan,
  Flame,
  Grid3x3,
  Hammer,
  KeyRound,
  Leaf,
  PaintRoller,
  PlugZap,
  Shovel,
  Snowflake,
  Sparkles,
  Tv,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react-native';

/**
 * The API sends a lucide icon name per skill. Only these are bundled, so the app does not ship
 * every lucide icon; anything else shows a wrench. The admin picks from them by `label`. Same
 * set as the website.
 */
export const SKILL_ICONS: Record<string, { icon: LucideIcon; label: string }> = {
  wrench: { icon: Wrench, label: 'রেঞ্চ' },
  zap: { icon: Zap, label: 'বিদ্যুৎ' },
  droplets: { icon: Droplets, label: 'পানি' },
  'brick-wall': { icon: BrickWall, label: 'ইটের দেয়াল' },
  hammer: { icon: Hammer, label: 'হাতুড়ি' },
  'paint-roller': { icon: PaintRoller, label: 'রঙের রোলার' },
  snowflake: { icon: Snowflake, label: 'বরফ' },
  flame: { icon: Flame, label: 'আগুন' },
  'grid-3x3': { icon: Grid3x3, label: 'টাইলস' },
  fan: { icon: Fan, label: 'ফ্যান' },
  tv: { icon: Tv, label: 'টিভি' },
  car: { icon: Car, label: 'গাড়ি' },
  cctv: { icon: Cctv, label: 'সিসি ক্যামেরা' },
  'key-round': { icon: KeyRound, label: 'চাবি' },
  shovel: { icon: Shovel, label: 'কোদাল' },
  leaf: { icon: Leaf, label: 'বাগান' },
  sparkles: { icon: Sparkles, label: 'পরিষ্কার' },
  // engineers (decision 0008)
  'building-2': { icon: Building2, label: 'ভবন' },
  'plug-zap': { icon: PlugZap, label: 'বিদ্যুৎ সংযোগ' },
  cog: { icon: Cog, label: 'যন্ত্র' },
  'drafting-compass': { icon: DraftingCompass, label: 'নকশা' },
  code: { icon: Code, label: 'কোড' },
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
  const Icon = (name && SKILL_ICONS[name]?.icon) || Wrench;
  return <Icon size={size} color={color} />;
}
