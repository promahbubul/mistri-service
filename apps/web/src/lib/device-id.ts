import { DEVICE_ID_HEADER } from '@/contracts';

const STORAGE_KEY = 'mistri.device-id';

/**
 * A random id for this browser, kept in localStorage and sent as X-Device-Id. The API counts
 * sign-ups per device with it (sign-up guard); it is easy to clear, so the API also counts per IP.
 * Null outside the browser or when storage is blocked.
 */
export function deviceId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored) return stored;
    const created = `web-${crypto.randomUUID()}`;
    window.localStorage.setItem(STORAGE_KEY, created);
    return created;
  } catch {
    return null;
  }
}

export { DEVICE_ID_HEADER };
