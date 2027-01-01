import { beforeEach, describe, expect, it } from 'vitest';

import { adminContactMessageRoute, resetMockContactMessages } from '@/mocks/contact-messages';

const actor = { id: '0194a1b2-0000-7000-8000-0000000000aa', name: 'অ্যাডমিন' };

type Page = { data: { id: string; status: string; handledBy: unknown }[] };
const list = (query: Record<string, unknown>) =>
  adminContactMessageRoute('GET', '', {}, query, actor).body as Page;

describe('mock /admin/contact-messages', () => {
  beforeEach(resetMockContactMessages);

  it('filters by status and topic', () => {
    expect(list({ status: 'NEW' }).data.map((m) => m.status)).toEqual(['NEW']);
    expect(list({ topic: 'SHOP_PARTNER' }).data).toHaveLength(1);
    expect(list({}).data).toHaveLength(2);
  });

  it('marks done with who handled it, and clears it when opened again', () => {
    const [first] = list({ status: 'NEW' }).data;
    const id = first?.id ?? '';
    const done = adminContactMessageRoute('PATCH', id, { status: 'DONE' }, {}, actor);
    expect(done.status).toBe(200);
    expect((done.body as { data: { handledBy: unknown } }).data.handledBy).toEqual(actor);
    const reopened = adminContactMessageRoute('PATCH', id, { status: 'READ' }, {}, actor);
    expect((reopened.body as { data: { handledBy: unknown } }).data.handledBy).toBeNull();
  });

  it('404 for an unknown message', () => {
    expect(adminContactMessageRoute('PATCH', 'nope', { status: 'READ' }, {}, actor).status).toBe(
      404,
    );
  });
});
