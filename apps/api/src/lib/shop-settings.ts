import type { PrismaClient } from '../db/index.ts';
import {
  DEFAULT_SHOP_DELIVERY_FEE,
  SHOP_DELIVERY_FEE_SETTING_KEY,
  shopSettingsSchema,
  type ShopSettings,
} from '../contracts/index.ts';

/**
 * Shop settings from app_settings. A missing or invalid value falls back to the default (the same
 * as the seed), so a bad row never breaks the cart or an order.
 */
export async function loadShopSettings(
  prisma: Pick<PrismaClient, 'appSetting'>,
): Promise<ShopSettings> {
  const row = await prisma.appSetting.findUnique({ where: { key: SHOP_DELIVERY_FEE_SETTING_KEY } });
  const fee = shopSettingsSchema.shape.homeDeliveryFee.safeParse(row?.value);
  return { homeDeliveryFee: fee.success ? fee.data : DEFAULT_SHOP_DELIVERY_FEE };
}
