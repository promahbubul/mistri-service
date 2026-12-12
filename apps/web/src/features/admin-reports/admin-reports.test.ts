import { REPORT_CONTENT_TYPES, REPORT_ERROR_MESSAGES } from '@mistri/shared';
import { http, HttpResponse } from 'msw/http';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { createApiClient } from '@/lib/api-client';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';

import { downloadReport } from './api';
import { checkRange, periodRange } from './ranges';

describe('report dates', () => {
  it('counts months in Dhaka, over the new year too', () => {
    // 00:30 on 1 January in Dhaka, still December in UTC.
    const now = new Date('2026-12-31T18:30:00.000Z');
    expect(periodRange('THIS_MONTH', now)).toEqual({ from: '2027-01-01', to: '2027-01-31' });
    expect(periodRange('LAST_MONTH', now)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    const march = new Date('2026-03-31T10:00:00.000Z');
    expect(periodRange('LAST_MONTH', march)).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(periodRange('THIS_YEAR', march)).toEqual({ from: '2026-01-01', to: '2026-03-31' });
  });

  it('says which date is wrong', () => {
    expect(checkRange({ from: '2026-12-01', to: '2026-12-01' }).query?.format).toBe('xlsx');
    expect(checkRange({ from: '', to: '2026-12-01' }).errors).toEqual({ from: 'শুরুর তারিখ দিন' });
    expect(checkRange({ from: '2026-12-02', to: '2026-12-01' }).errors.to).toContain('শেষের তারিখ');
    const long = checkRange({ from: '2025-01-01', to: '2026-12-01' });
    expect(long.query).toBeUndefined();
    expect(long.errors.to).toContain('৩৬৬');
  });
});

describe('report download (fake api)', () => {
  const BASE = 'http://localhost/api/v1';
  const server = setupServer(...createHandlers(BASE));
  const client = createApiClient({ baseURL: BASE });
  const signIn = (phone: string) => client.post('/auth/login', { phone, password: MOCK_PASSWORD });
  const query = { from: '2026-12-01', to: '2026-12-31', format: 'xlsx' as const };

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  afterEach(() => {
    server.resetHandlers();
    resetMockDb();
  });
  afterAll(() => server.close());

  it('gives an Excel file with the contract’s name', async () => {
    await signIn('01300000100');
    const { file, fileName } = await downloadReport({ type: 'workers', query }, client);
    expect(fileName).toBe('mistri247-workers-2026-12-01_2026-12-31.xlsx');
    expect(file.type).toBe(REPORT_CONTENT_TYPES.xlsx);
    // Every .xlsx is a zip.
    expect(new TextDecoder().decode((await file.arrayBuffer()).slice(0, 2))).toBe('PK');
  });

  it('shows the api’s own message when it refuses', async () => {
    const message = REPORT_ERROR_MESSAGES.REPORT_TOO_LARGE;
    server.use(
      http.get(`${BASE}/admin/reports/:type`, () =>
        HttpResponse.json({ error: { code: 'REPORT_TOO_LARGE', message } }, { status: 400 }),
      ),
    );
    await expect(downloadReport({ type: 'bookings', query }, client)).rejects.toMatchObject({
      code: 'REPORT_TOO_LARGE',
      message,
    });
  });

  it('does not save a web page as a report', async () => {
    server.use(
      http.get(`${BASE}/admin/reports/:type`, () => HttpResponse.html('<p>রক্ষণাবেক্ষণ</p>')),
    );
    await expect(downloadReport({ type: 'bookings', query }, client)).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });

  it('keeps everyone else out', async () => {
    await signIn('01300000102');
    await expect(downloadReport({ type: 'bookings', query }, client)).rejects.toMatchObject({
      status: 403,
    });
  });
});
