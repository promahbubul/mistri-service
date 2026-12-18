import { DEVICE_ID_HEADER, deviceIdSchema } from '../contracts/index.ts';
import type { Request } from 'express';

/** Who made the request, stored with refresh tokens and audit logs. */
export interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
  /** The apps' X-Device-Id (sign-up guard); null when missing or malformed. */
  deviceId?: string | null;
}

export function requestMeta(req: Request): RequestMeta {
  const device = deviceIdSchema.safeParse(req.get(DEVICE_ID_HEADER));
  return {
    ip: req.ip?.slice(0, 45) ?? null,
    userAgent: req.get('user-agent')?.slice(0, 255) ?? null,
    deviceId: device.success ? device.data : null,
  };
}
