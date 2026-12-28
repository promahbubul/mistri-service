/**
 * Which pages need a login. proxy.ts enforces it and robots.ts keeps the same pages out of search
 * engines. Like session-cookies.ts, keep this file free of Node-only imports.
 */
import type { Role } from '@/contracts';

/** Pages and the roles allowed on them. `null` = any signed-in user. */
export const PROTECTED: { prefix: string; roles: Role[] | null }[] = [
  { prefix: '/overview', roles: ['CUSTOMER'] },
  { prefix: '/bookings', roles: ['CUSTOMER'] },
  { prefix: '/book', roles: ['CUSTOMER'] },
  // One booking: the customer's own, or a job given to the worker (the api checks which).
  { prefix: '/booking', roles: ['CUSTOMER', 'WORKER'] },
  // Customers apply; a rejected worker applies again (the page checks the rest).
  { prefix: '/become-worker', roles: null },
  // Customers and workers buy from the shop; filling the cart needs no login.
  { prefix: '/checkout', roles: ['CUSTOMER', 'WORKER'] },
  { prefix: '/orders', roles: ['CUSTOMER', 'WORKER'] },
  { prefix: '/complaints', roles: ['CUSTOMER', 'WORKER'] },
  { prefix: '/profile', roles: ['CUSTOMER', 'WORKER'] },
  // The admin's are at /admin/notifications.
  { prefix: '/notifications', roles: ['CUSTOMER', 'WORKER'] },
  { prefix: '/dashboard', roles: ['WORKER'] },
  { prefix: '/my-work', roles: ['WORKER'] },
  { prefix: '/jobs', roles: ['WORKER'] },
  { prefix: '/commissions', roles: ['WORKER'] },
  { prefix: '/earnings', roles: ['WORKER'] },
  // Money, settings, reports, the audit log and the staff: the admin only (contracts/staff.ts).
  ...[
    'commissions',
    'settlements',
    'reports',
    'store-sales',
    'sms',
    'settings',
    'audit-logs',
    'staff',
  ].map((section) => ({ prefix: `/admin/${section}`, roles: ['ADMIN'] as Role[] })),
  { prefix: '/admin', roles: ['ADMIN', 'MANAGER'] },
  { prefix: '/welcome', roles: null },
  { prefix: '/change-password', roles: null },
];

/** Pages for signed-out users only. */
export const GUEST_ONLY = ['/login', '/register'];
