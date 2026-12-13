import type { PrismaClient } from '../db/index.ts';
import {
  COMMISSION_SETTING_KEYS,
  commissionSettingsSchema,
  DEFAULT_COMMISSION_SETTINGS,
  type CommissionSettings,
} from '../contracts/index.ts';

type Field = keyof CommissionSettings;
const FIELDS = Object.keys(COMMISSION_SETTING_KEYS) as Field[];

/**
 * Commission settings from app_settings. A missing or invalid key falls back to its default
 * (DEFAULT_COMMISSION_SETTINGS, the same values as the seed), so a bad row never breaks a request.
 */
export async function loadCommissionSettings(
  prisma: Pick<PrismaClient, 'appSetting'>,
): Promise<CommissionSettings> {
  const rows = await prisma.appSetting.findMany({
    where: { key: { in: Object.values(COMMISSION_SETTING_KEYS) } },
  });
  const byKey = new Map(rows.map((row) => [row.key, row.value]));
  const settings = { ...DEFAULT_COMMISSION_SETTINGS };
  for (const field of FIELDS) {
    const parsed = commissionSettingsSchema.shape[field].safeParse(
      byKey.get(COMMISSION_SETTING_KEYS[field]),
    );
    if (parsed.success) settings[field] = parsed.data;
  }
  return settings;
}
