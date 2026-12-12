import {
  adminComplaintSchema,
  bookingActionPath,
  dataResponse,
  paginatedResponse,
  type AdminComplaint,
  type ComplaintStatus,
} from '@mistri/shared';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { apiRequest, createApiClient } from '@/lib/api-client';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';

import { complaintMoves, toClosingBody } from './actions';

describe('admin complaint helpers', () => {
  it('offers only the allowed moves', () => {
    expect(complaintMoves('OPEN')).toEqual(['IN_REVIEW', 'RESOLVED', 'REJECTED']);
    expect(complaintMoves('IN_REVIEW')).toEqual(['RESOLVED', 'REJECTED']);
    expect(complaintMoves('RESOLVED')).toEqual([]);
    expect(complaintMoves('REJECTED')).toEqual([]);
  });

  it('needs a decision to close', () => {
    expect(toClosingBody('REJECTED', '  ')).toEqual({ error: 'সিদ্ধান্ত লিখুন' });
    expect(toClosingBody('RESOLVED', ' মিটে গেছে ')).toEqual({
      body: { status: 'RESOLVED', resolution: 'মিটে গেছে' },
    });
  });
});

describe('admin complaints (fake api)', () => {
  const BASE = 'http://localhost/api/v1';
  const server = setupServer(...createHandlers(BASE));
  const client = createApiClient({ baseURL: BASE });
  const signIn = (phone: string) => client.post('/auth/login', { phone, password: MOCK_PASSWORD });
  const list = async (status?: ComplaintStatus) =>
    (
      await apiRequest(
        { url: '/admin/complaints', params: { status } },
        paginatedResponse(adminComplaintSchema),
        client,
      )
    ).data;
  const update = async (id: string, data: unknown) =>
    (
      await apiRequest(
        { url: `/admin/complaints/${id}`, method: 'PATCH', data },
        dataResponse(adminComplaintSchema),
        client,
      )
    ).data;
  const dispute = (rows: AdminComplaint[]) =>
    rows.find((c) => c.booking?.bookingNo === 'B26-000098')!;
  const general = (rows: AdminComplaint[]) => rows.find((c) => c.booking === null)!;

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => signIn('01300000100'));
  afterEach(() => resetMockDb());
  afterAll(() => server.close());

  it('lists by status, the dispute of a booking included', async () => {
    const open = await list('OPEN');
    expect(open).toHaveLength(2);
    expect(dispute(open)).toMatchObject({
      raisedBy: { phone: '+8801300000103', role: 'CUSTOMER' },
      against: { phone: '+8801300000102', role: 'WORKER' },
    });
    expect(await list()).toHaveLength(5);
  });

  it('takes a complaint into review and closes it with a decision', async () => {
    const { id } = general(await list('OPEN'));
    expect((await update(id, { status: 'IN_REVIEW' })).status).toBe('IN_REVIEW');
    const closed = await update(id, { status: 'RESOLVED', resolution: 'হিসাব ঠিক আছে' });
    expect(closed).toMatchObject({ status: 'RESOLVED', resolution: 'হিসাব ঠিক আছে' });
    expect(closed.resolvedBy).not.toBeNull();
    await expect(update(id, { status: 'REJECTED', resolution: 'আবার' })).rejects.toMatchObject({
      code: 'COMPLAINT_STATUS_CONFLICT',
    });
  });

  it('closes the complaint of a disputed booking only through the booking', async () => {
    const complaint = dispute(await list('OPEN'));
    await expect(
      update(complaint.id, { status: 'RESOLVED', resolution: 'মিটে গেছে' }),
    ).rejects.toMatchObject({ code: 'COMPLAINT_STATUS_CONFLICT' });
    await client.post(bookingActionPath('RESOLVE', complaint.booking!.id), {
      note: 'লাইট ঠিক হয়েছে',
      paymentMethod: 'CASH',
    });
    expect(dispute(await list('RESOLVED'))).toMatchObject({
      id: complaint.id,
      resolution: 'লাইট ঠিক হয়েছে',
    });
  });

  it('is closed to everyone else', async () => {
    await signIn('01300000102');
    await expect(list()).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
