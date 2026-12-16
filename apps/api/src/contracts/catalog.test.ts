import { describe, expect, it } from 'vitest';

import {
  AREA_PARENT_TYPES,
  AREA_TYPES,
  type Area,
  adminSkillSchema,
  areaWithDescendants,
  buildAreaTree,
  buildUploadKey,
  catalogIdSchema,
  createAreaBodySchema,
  createSkillBodySchema,
  skillSchema,
  updateAreaBodySchema,
  updateSkillBodySchema,
} from './index.ts';
import { createApiRegistry, generateOpenApiDocument } from './openapi.ts';

const area = (id: number, parentId: number | null, type: Area['type'] = 'WARD'): Area => ({
  id,
  nameBn: `এলাকা ${id}`,
  nameEn: null,
  type,
  parentId,
});

// Pourashava (1) → wards 2, 3; ward 3 → bazar 4. Union 5 → village 6.
const AREAS: Area[] = [
  area(1, null, 'MUNICIPALITY'),
  area(2, 1),
  area(3, 1),
  area(4, 3, 'BAZAR'),
  area(5, null, 'UNION'),
  area(6, 5, 'VILLAGE'),
];

describe('catalogIdSchema', () => {
  it('coerces path params', () => {
    expect(catalogIdSchema.parse('7')).toBe(7);
  });

  it.each(['0', '-1', '1.5', 'abc'])('rejects %s', (value) => {
    expect(catalogIdSchema.safeParse(value).success).toBe(false);
  });
});

describe('skills', () => {
  const skill = {
    id: 1,
    slug: 'electrician',
    nameBn: 'ইলেকট্রিশিয়ান',
    nameEn: 'Electrician',
    imageUrl: null,
    group: 'MISTRI',
    isRemote: false,
  };

  it('keeps the commission rate out of the public schema', () => {
    const parsed = skillSchema.parse({
      ...skill,
      icon: 'zap',
      commissionRateBps: 1500,
      isActive: true,
      sortOrder: 0,
    });
    expect(parsed).not.toHaveProperty('commissionRateBps');
    expect(
      adminSkillSchema.parse({
        ...skill,
        icon: null,
        imageKey: null,
        commissionRateBps: null,
        isActive: false,
        sortOrder: 2,
      }),
    ).toHaveProperty('commissionRateBps', null);
  });

  it('takes a group, the online flag and a SKILL picture key', () => {
    const key = buildUploadKey(
      'SKILL',
      '0193b3c4-0000-7000-8000-000000000001',
      '0193b3c4-0000-7000-8000-000000000002',
    );
    const body = createSkillBodySchema.parse({
      slug: 'software-engineer',
      nameBn: 'সফটওয়্যার ইঞ্জিনিয়ার',
      nameEn: 'Software Engineer',
      group: 'ENGINEER',
      isRemote: true,
      imageKey: key,
    });
    expect(body).toMatchObject({ group: 'ENGINEER', isRemote: true, imageKey: key });
    expect(
      createSkillBodySchema.safeParse({ slug: 'x', nameBn: 'x', nameEn: 'x', group: 'DOCTOR' })
        .success,
    ).toBe(false);
    expect(
      createSkillBodySchema.safeParse({
        slug: 'x',
        nameBn: 'x',
        nameEn: 'x',
        imageKey: 'not-a-key',
      }).success,
    ).toBe(false);
    expect(updateSkillBodySchema.parse({ imageKey: null })).toEqual({ imageKey: null });
  });

  it('creates a skill with a kebab-case slug', () => {
    expect(
      createSkillBodySchema.safeParse({ slug: 'ac-fridge', nameBn: 'এসি/ফ্রিজ', nameEn: 'AC' })
        .success,
    ).toBe(true);
  });

  it.each([
    { slug: 'AC Fridge' },
    { slug: 'ac--fridge' },
    { slug: '' },
    { nameBn: ' ' },
    { commissionRateBps: 10_001 },
    { icon: 'Zap Icon' },
  ])('rejects %j', (change) => {
    const body = { slug: 'mason', nameBn: 'রাজমিস্ত্রী', nameEn: 'Mason', ...change };
    expect(createSkillBodySchema.safeParse(body).success).toBe(false);
  });

  it('never changes the slug and needs at least one field', () => {
    expect(updateSkillBodySchema.parse({ slug: 'x', isActive: false })).toEqual({
      isActive: false,
    });
    expect(updateSkillBodySchema.safeParse({}).success).toBe(false);
  });
});

describe('areas', () => {
  it('lets only municipalities and unions be top-level', () => {
    const topLevel = AREA_TYPES.filter((type) => AREA_PARENT_TYPES[type].length === 0);
    expect(topLevel).toEqual(['MUNICIPALITY', 'UNION']);
  });

  it.each([
    [{ nameBn: 'ফুলবাড়িয়া পৌরসভা', type: 'MUNICIPALITY' }, true],
    [{ nameBn: 'ওয়ার্ড ১০', type: 'WARD', parentId: 1 }, true],
    [{ nameBn: 'ভুল', type: 'UNION', parentId: 1 }, false],
    [{ nameBn: 'ভুল', type: 'VILLAGE' }, false],
    [{ nameBn: 'ভুল', type: 'VILLAGE', parentId: null }, false],
  ])('create %j → %s', (body, ok) => {
    expect(createAreaBodySchema.safeParse(body).success).toBe(ok);
  });

  it('cannot change type or parent after creation', () => {
    expect(updateAreaBodySchema.parse({ type: 'UNION', parentId: 9, isActive: false })).toEqual({
      isActive: false,
    });
  });

  it('builds a tree from the flat list', () => {
    const tree = buildAreaTree(AREAS);
    expect(tree.map((n) => n.id)).toEqual([1, 5]);
    expect(tree[0]?.children.map((n) => n.id)).toEqual([2, 3]);
    expect(tree[0]?.children[1]?.children.map((n) => n.id)).toEqual([4]);
  });

  it('treats an area whose parent is missing as a root', () => {
    expect(buildAreaTree([area(9, 99)]).map((n) => n.id)).toEqual([9]);
  });

  it('finds an area and everything inside it', () => {
    expect(areaWithDescendants(AREAS, 1)).toEqual([1, 2, 3, 4]);
    expect(areaWithDescendants(AREAS, 3)).toEqual([3, 4]);
    expect(areaWithDescendants(AREAS, 6)).toEqual([6]);
  });

  it('does not loop on a cycle in bad data', () => {
    expect(areaWithDescendants([area(1, 2), area(2, 1)], 1)).toEqual([1, 2]);
  });
});

describe('OpenAPI', () => {
  it('exposes the catalog schemas as components', () => {
    const registry = createApiRegistry();
    registry.registerPath({
      method: 'post',
      path: '/admin/areas',
      request: { body: { content: { 'application/json': { schema: createAreaBodySchema } } } },
      responses: {
        200: { description: 'OK', content: { 'application/json': { schema: skillSchema } } },
      },
    });
    const schemas = Object.keys(generateOpenApiDocument(registry).components?.schemas ?? {});
    expect(schemas).toEqual(expect.arrayContaining(['CreateAreaBody', 'Skill', 'AreaType']));
  });
});
