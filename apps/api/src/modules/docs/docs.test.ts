import type { PrismaClient } from '../../db/index.ts';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../../app.ts';
import { testEnv, testLogger } from '../../test/helpers.ts';

// The docs never touch the database.
const app = createApp({ env: testEnv, logger: testLogger, prisma: {} as PrismaClient });

describe('GET /api/v1/docs', () => {
  it('serves the OpenAPI 3.1 document with every route', async () => {
    const res = await request(app).get('/api/v1/docs/openapi.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.1.0');
    expect(res.body.servers).toEqual([{ url: '/api/v1' }]);
    expect(Object.keys(res.body.paths).sort()).toEqual([
      '/admin/access-blocks',
      '/admin/access-blocks/{id}',
      '/admin/areas',
      '/admin/areas/{id}',
      '/admin/audit-logs',
      '/admin/bookings',
      '/admin/bookings/{id}',
      '/admin/bookings/{id}/accept',
      '/admin/bookings/{id}/assign',
      '/admin/bookings/{id}/candidates',
      '/admin/bookings/{id}/complete',
      '/admin/bookings/{id}/resolve',
      '/admin/bookings/{id}/start',
      '/admin/bookings/{id}/unassign',
      '/admin/commissions',
      '/admin/commissions/{id}/waive',
      '/admin/complaints',
      '/admin/complaints/{id}',
      '/admin/contact-messages',
      '/admin/contact-messages/{id}',
      '/admin/notifications',
      '/admin/orders',
      '/admin/orders/{id}',
      '/admin/orders/{id}/cancel',
      '/admin/orders/{id}/confirm',
      '/admin/orders/{id}/deliver',
      '/admin/orders/{id}/dispatch',
      '/admin/orders/{id}/payment',
      '/admin/orders/{id}/ready',
      '/admin/products',
      '/admin/products/{id}',
      '/admin/reports/{type}',
      '/admin/reviews',
      '/admin/reviews/{id}',
      '/admin/settings/access',
      '/admin/settings/commission',
      '/admin/settings/contact',
      '/admin/settings/payment-accounts',
      '/admin/settlements',
      '/admin/settlements/{id}',
      '/admin/settlements/{id}/review',
      '/admin/shop/settings',
      '/admin/skills',
      '/admin/skills/{id}',
      '/admin/sms/logs',
      '/admin/sms/settings',
      '/admin/sms/settings/api-key',
      '/admin/sms/settings/check',
      '/admin/sms/summary',
      '/admin/sms/test',
      '/admin/staff',
      '/admin/staff/{id}',
      '/admin/stats',
      '/admin/users',
      '/admin/users/{id}',
      '/admin/users/{id}/reset-password',
      '/admin/workers',
      '/admin/workers/{id}',
      '/admin/workers/{id}/approve',
      '/admin/workers/{id}/block',
      '/admin/workers/{id}/certificate',
      '/admin/workers/{id}/nid',
      '/admin/workers/{id}/portfolio',
      '/admin/workers/{id}/portfolio/{itemId}',
      '/admin/workers/{id}/reinstate',
      '/admin/workers/{id}/reject',
      '/admin/workers/{id}/suspend',
      '/admin/workers/{id}/unblock',
      '/areas',
      '/auth/login',
      '/auth/logout',
      '/auth/otp',
      '/auth/password/reset',
      '/auth/refresh',
      '/auth/register',
      '/bookings',
      '/bookings/{id}',
      '/bookings/{id}/accept',
      '/bookings/{id}/cancel',
      '/bookings/{id}/complete',
      '/bookings/{id}/confirm',
      '/bookings/{id}/dispute',
      '/bookings/{id}/reject',
      '/bookings/{id}/review',
      '/bookings/{id}/start',
      '/commissions',
      '/commissions/settlements',
      '/complaints',
      '/contact-messages',
      '/health',
      '/me',
      '/me/password',
      '/notifications',
      '/notifications/read-all',
      '/notifications/unread-count',
      '/notifications/{id}/read',
      '/orders',
      '/orders/{id}',
      '/orders/{id}/cancel',
      '/orders/{id}/payment',
      '/payment-accounts',
      '/products',
      '/products/{id}',
      '/push-tokens',
      '/push-tokens/{token}',
      '/ready',
      '/shop/settings',
      '/skills',
      '/support-contact',
      '/uploads/sign',
      '/workers',
      '/workers/apply',
      '/workers/me',
      '/workers/me/availability',
      '/workers/me/dashboard',
      '/workers/me/earnings',
      '/workers/me/portfolio',
      '/workers/me/portfolio/{id}',
      '/workers/{id}',
      '/workers/{id}/reviews',
    ]);
    expect(res.body.components.securitySchemes.bearerAuth.scheme).toBe('bearer');
    expect(res.body.components.schemas).toHaveProperty('ErrorResponse');
  });

  it('serves the Swagger UI page', async () => {
    const res = await request(app).get('/api/v1/docs/');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.text).toContain('swagger-ui');
  });
});
