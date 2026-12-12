import { bookingSummarySchema, paginatedResponse } from '@mistri/shared';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { apiClient, apiRequest } from '@/lib/api-client';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';

import { bookingsApi } from './api';
import { hiddenPhoneText } from './hidden-phone';

describe('hiddenPhoneText', () => {
  it('promises the number only while the job can still be accepted', () => {
    expect(hiddenPhoneText('ASSIGNED', 'CUSTOMER')).toContain('গ্রহণ করলে');
    expect(hiddenPhoneText('ASSIGNED', 'WORKER')).toContain('গ্রাহকের ফোন নম্বর');
  });

  it('says it is over once the booking is closed', () => {
    for (const viewer of ['CUSTOMER', 'WORKER'] as const) {
      expect(hiddenPhoneText('CONFIRMED', viewer)).toContain('কাজ শেষ');
      expect(hiddenPhoneText('CANCELLED', viewer)).toContain('বাতিল');
    }
  });
});

describe('rejecting a job (fake api)', () => {
  const BASE = 'http://localhost/api/v1';
  const server = setupServer(...createHandlers(BASE));
  const baseURL = apiClient.defaults.baseURL;

  beforeAll(() => {
    server.listen({ onUnhandledFrame: 'error' });
    apiClient.defaults.baseURL = BASE;
  });
  afterEach(() => resetMockDb());
  afterAll(() => {
    server.close();
    apiClient.defaults.baseURL = baseURL;
  });

  it('works although the api sends nothing back, and the job is gone', async () => {
    await apiClient.post('/auth/login', { phone: '01300000102', password: MOCK_PASSWORD });
    const jobs = await apiRequest({ url: '/bookings' }, paginatedResponse(bookingSummarySchema));
    const job = jobs.data.find((booking) => booking.status === 'ASSIGNED');
    if (!job) throw new Error('no assigned seed booking');

    await expect(
      bookingsApi.reject(job.id, { reason: 'ওই সময়ে অন্য কাজ আছে' }),
    ).resolves.toBeUndefined();
    await expect(bookingsApi.get(job.id)).rejects.toMatchObject({ status: 404 });
  });
});
