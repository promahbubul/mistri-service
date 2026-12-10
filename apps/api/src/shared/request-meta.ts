import type { Request } from 'express';

/** Who made the request, stored with refresh tokens and audit logs. */
export interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
}

export function requestMeta(req: Request): RequestMeta {
  return {
    ip: req.ip?.slice(0, 45) ?? null,
    userAgent: req.get('user-agent')?.slice(0, 255) ?? null,
  };
}
