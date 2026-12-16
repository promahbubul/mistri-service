import {
  adminAreaSchema,
  adminSkillSchema,
  areaSchema,
  bookingSummarySchema,
  commissionsResponseSchema,
  paginatedResponse,
  skillSchema,
  type AdminArea,
  type AdminSkill,
} from '@/contracts';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { apiRequest, createApiClient } from '@/lib/api-client';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';

import { adminAreaRows, parentChoices } from './areas';
import {
  areaFormSchema,
  changedSkill,
  newSkill,
  newSkillBody,
  skillFormSchema,
  slugFrom,
  toSkillForm,
} from './schemas';

const SKILL: AdminSkill = {
  id: 1,
  slug: 'plumber',
  nameBn: 'প্লাম্বার',
  nameEn: 'Plumber',
  icon: 'droplets',
  imageUrl: null,
  imageKey: null,
  group: 'MISTRI',
  isRemote: false,
  commissionRateBps: null,
  isActive: true,
  sortOrder: 4,
};

describe('skill form', () => {
  it('reads an empty rate as the default and a typed one as percent', () => {
    const rate = (commissionRateBps: string) =>
      skillFormSchema.safeParse({ ...toSkillForm(SKILL), commissionRateBps });
    expect(rate(' ').data?.commissionRateBps).toBeNull();
    expect(rate('১২.৫').data?.commissionRateBps).toBe(1_250);
    expect(rate('0').data?.commissionRateBps).toBe(0);
    for (const wrong of ['দশ', '51', '-1']) {
      expect(rate(wrong).error?.issues[0]?.path).toEqual(['commissionRateBps']);
    }
  });

  it('makes the slug from the English name', () => {
    expect(slugFrom(' AC & Fridge ')).toBe('ac-fridge');
    expect(slugFrom('টিভি')).toBe('');
  });

  it('puts a new one at the end and sends only what changed', () => {
    expect(newSkill([SKILL]).sortOrder).toBe('5');
    expect(newSkill([]).sortOrder).toBe('0');
    const same = skillFormSchema.parse(toSkillForm(SKILL));
    expect(changedSkill(SKILL, same)).toBeNull();
    expect(changedSkill(SKILL, { ...same, commissionRateBps: 0 })).toEqual({
      commissionRateBps: 0,
    });
  });
});

describe('skill sections and pictures', () => {
  const KEY = 'skills/0193b3c4-0000-7000-8000-000000000001/0193b3c4-0000-7000-8000-000000000002';

  it('starts a new one in the chosen section, without a picture', () => {
    expect(newSkill([], 'ENGINEER')).toMatchObject({
      group: 'ENGINEER',
      isRemote: false,
      image: null,
    });
    expect(newSkill([]).group).toBe('MISTRI');
  });

  it('sends the picture as a key, never the preview URL', () => {
    const data = skillFormSchema.parse({
      ...newSkill([], 'ENGINEER'),
      nameBn: 'সফটওয়্যার',
      nameEn: 'Software',
      slug: 'software',
      isRemote: true,
      image: { key: KEY, url: 'blob:preview' },
    });
    const body = newSkillBody(data);
    expect(body).toMatchObject({ group: 'ENGINEER', isRemote: true, imageKey: KEY });
    expect(body).not.toHaveProperty('image');
    expect(newSkillBody({ ...data, image: null }).imageKey).toBeNull();
  });

  it('sends a changed section, online flag or picture, and null to remove the picture', () => {
    const withPicture = { ...SKILL, imageKey: KEY, imageUrl: 'https://cdn/x.jpg' };
    const same = skillFormSchema.parse(toSkillForm(withPicture));
    expect(changedSkill(withPicture, same)).toBeNull();
    expect(changedSkill(withPicture, { ...same, group: 'ENGINEER', isRemote: true })).toEqual({
      group: 'ENGINEER',
      isRemote: true,
    });
    expect(changedSkill(withPicture, { ...same, image: null })).toEqual({ imageKey: null });
  });
});

describe('area form', () => {
  const area = (id: number, type: AdminArea['type'], parentId: number | null): AdminArea => ({
    id,
    type,
    parentId,
    nameBn: `এলাকা ${id}`,
    nameEn: null,
    isActive: true,
  });
  const areas = [
    area(1, 'MUNICIPALITY', null),
    area(2, 'UNION', null),
    area(3, 'WARD', 1),
    area(4, 'VILLAGE', 3),
  ];

  it('lists each area below the one it is in', () => {
    expect(adminAreaRows(areas).map(({ area: { id }, depth }) => [id, depth])).toEqual([
      [1, 0],
      [3, 1],
      [4, 2],
      [2, 0],
    ]);
  });

  it('offers only the places the type may be in', () => {
    expect(parentChoices(areas, 'UNION')).toEqual([]);
    expect(parentChoices(areas, 'WARD').map(({ id }) => id)).toEqual([1]);
    expect(parentChoices(areas, 'VILLAGE')).toEqual([
      { id: 3, label: 'এলাকা 3 (এলাকা 1)' },
      { id: 2, label: 'এলাকা 2' },
    ]);
  });

  it('needs a place for a ward, and none for a union', () => {
    const form = { nameBn: 'ওয়ার্ড ৩', nameEn: ' ' };
    const ward = areaFormSchema.safeParse({ ...form, type: 'WARD', parentId: '' });
    expect(ward.error?.issues[0]?.path).toEqual(['parentId']);
    expect(areaFormSchema.parse({ ...form, type: 'UNION', parentId: '' })).toMatchObject({
      parentId: null,
      nameEn: null,
    });
  });
});

describe('skills and areas (fake api)', () => {
  const BASE = 'http://localhost/api/v1';
  const server = setupServer(...createHandlers(BASE));
  const client = createApiClient({ baseURL: BASE });
  const signIn = (phone: string) => client.post('/auth/login', { phone, password: MOCK_PASSWORD });
  const send = async <T>(
    schema: z.ZodType<T>,
    url: string,
    data?: unknown,
    method = 'GET',
  ): Promise<T> =>
    (await apiRequest({ url, method, data }, z.object({ data: schema }), client)).data;
  const publicSkills = async () =>
    (await send(z.array(skillSchema), '/skills')).map((skill) => skill.slug);

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => signIn('01300000100'));
  afterEach(() => resetMockDb());
  afterAll(() => server.close());

  it('shows a new category to everyone, in its place, until it is switched off', async () => {
    const body = { slug: 'tv', nameBn: 'টিভি মিস্ত্রী', nameEn: 'TV', sortOrder: 0 };
    const tv = await send(adminSkillSchema, '/admin/skills', body, 'POST');
    expect(tv).toMatchObject({ isActive: true, commissionRateBps: null });
    expect((await publicSkills()).slice(0, 2)).toEqual(['electrician', 'tv']);
    await expect(send(adminSkillSchema, '/admin/skills', body, 'POST')).rejects.toMatchObject({
      status: 409,
      details: [{ path: 'body.slug' }],
    });

    await send(adminSkillSchema, `/admin/skills/${tv.id}`, { isActive: false }, 'PATCH');
    expect(await publicSkills()).not.toContain('tv');
    const all = await send(z.array(adminSkillSchema), '/admin/skills');
    expect(all.find((skill) => skill.id === tv.id)?.isActive).toBe(false);
  });

  it('uses the category’s own commission rate for jobs confirmed later', async () => {
    await signIn('01300000101');
    const { data } = await apiRequest(
      { url: '/bookings', params: { status: 'COMPLETED' } },
      paginatedResponse(bookingSummarySchema),
      client,
    );
    const job = data[0]!;
    await signIn('01300000100');
    const change = { commissionRateBps: 2_000, nameBn: 'নতুন নাম' };
    await send(adminSkillSchema, `/admin/skills/${job.skill.id}`, change, 'PATCH');
    await signIn('01300000101');
    await client.post(`/bookings/${job.id}/confirm`, { paymentMethod: 'CASH' });
    await signIn('01300000102');
    const mine = await apiRequest({ url: '/commissions' }, commissionsResponseSchema, client);
    expect(mine.data[0]).toMatchObject({ rateBps: 2_000, skill: { nameBn: 'নতুন নাম' } });
  });

  it('adds an area once in each place, and only where it belongs', async () => {
    const add = (data: object) => send(adminAreaSchema, '/admin/areas', data, 'POST');
    const ward = { nameBn: 'ওয়ার্ড ৩', type: 'WARD', parentId: 1 };
    const { id } = await add(ward);
    await expect(add(ward)).rejects.toMatchObject({ details: [{ path: 'body.nameBn' }] });
    await expect(add({ ...ward, parentId: 5 })).rejects.toMatchObject({
      details: [{ path: 'body.parentId' }],
    });
    const listed = async () => (await send(z.array(areaSchema), '/areas')).map((a) => a.id);
    expect(await listed()).toContain(id);
    await send(adminAreaSchema, `/admin/areas/${id}`, { isActive: false }, 'PATCH');
    expect(await listed()).not.toContain(id);
  });

  it('keeps everyone else out', async () => {
    await signIn('01300000102');
    await expect(send(z.array(adminSkillSchema), '/admin/skills')).rejects.toMatchObject({
      status: 403,
    });
  });
});
