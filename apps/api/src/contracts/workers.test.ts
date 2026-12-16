import { describe, expect, it } from 'vitest';

import {
  API_ERROR_CODES,
  PORTFOLIO_MAX_ITEMS,
  WORKER_MAX_AREAS,
  WORKER_MAX_DAILY_RATE,
  WORKER_MAX_SKILLS,
  WORKER_SORTS,
  WORKER_SORT_LABELS,
  adminListWorkersQuerySchema,
  adminWorkerSchema,
  applyWorkerBodySchema,
  buildUploadKey,
  createPortfolioItemBodySchema,
  listWorkersQuerySchema,
  myWorkerProfileSchema,
  nidNumberSchema,
  updateAvailabilityBodySchema,
  updateWorkerProfileBodySchema,
  workerCardSchema,
  workerNidResponseSchema,
  workerProfileSchema,
  engineerApplicationSchema,
  engineerDetailsSchema,
  engineerInfoSchema,
} from './index.ts';

const USER = '0193b3c4-0000-7000-8000-000000000001';
const key = (purpose: Parameters<typeof buildUploadKey>[0], n: number) =>
  buildUploadKey(purpose, USER, `0194a1b2-0000-7000-8000-00000000000${n}`);

const validApply = {
  nidNumber: '1234567890',
  nidFrontKey: key('NID', 1),
  nidBackKey: key('NID', 2),
  skillIds: [1, 3],
  areaIds: [4],
  experienceYears: 5,
  dailyRate: 80_000,
};

const messages = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.error?.issues.map((issue) => issue.message) ?? [];

describe('nidNumberSchema', () => {
  it.each([
    ['1234567890', '1234567890'],
    ['1234567890123', '1234567890123'],
    ['12345678901234567', '12345678901234567'],
    ['123 456 7890', '1234567890'],
    ['123-456-7890', '1234567890'],
    ['১২৩৪৫৬৭৮৯০', '1234567890'],
  ])('accepts %s', (input, expected) => {
    expect(nidNumberSchema.parse(input)).toBe(expected);
  });

  it.each(['', '123456789', '12345678901', '123456789012345678', '12345abcde'])(
    'rejects %s',
    (input) => {
      expect(nidNumberSchema.safeParse(input).success).toBe(false);
    },
  );
});

describe('applyWorkerBodySchema', () => {
  it('accepts a full application and empties optional text to null', () => {
    const data = applyWorkerBodySchema.parse({ ...validApply, training: '  ', bio: ' ভালো কাজ ' });
    expect(data.training).toBeNull();
    expect(data.bio).toBe('ভালো কাজ');
  });

  it('accepts no daily rate (by discussion)', () => {
    expect(applyWorkerBodySchema.safeParse({ ...validApply, dailyRate: null }).success).toBe(true);
    const { dailyRate: _unused, ...rest } = validApply;
    expect(applyWorkerBodySchema.safeParse(rest).success).toBe(true);
  });

  it('needs at least one skill and one area', () => {
    expect(applyWorkerBodySchema.safeParse({ ...validApply, skillIds: [] }).success).toBe(false);
    expect(applyWorkerBodySchema.safeParse({ ...validApply, areaIds: [] }).success).toBe(false);
  });

  it('limits skills and areas and refuses duplicates', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
    expect(
      applyWorkerBodySchema.safeParse({ ...validApply, skillIds: many(WORKER_MAX_SKILLS + 1) })
        .success,
    ).toBe(false);
    expect(
      applyWorkerBodySchema.safeParse({ ...validApply, areaIds: many(WORKER_MAX_AREAS + 1) })
        .success,
    ).toBe(false);
    expect(applyWorkerBodySchema.safeParse({ ...validApply, skillIds: [2, 2] }).success).toBe(
      false,
    );
  });

  it('refuses the same picture for both NID sides', () => {
    const result = applyWorkerBodySchema.safeParse({
      ...validApply,
      nidBackKey: validApply.nidFrontKey,
    });
    expect(messages(result)).toContain('NID-এর পেছনের ছবি আলাদা দিন');
  });

  it('refuses a bad upload key, a zero or huge daily rate and a float', () => {
    for (const patch of [
      { nidFrontKey: 'nid/whatever.jpg' },
      { dailyRate: 0 },
      { dailyRate: WORKER_MAX_DAILY_RATE + 1 },
      { dailyRate: 800.5 },
      { experienceYears: -1 },
      { experienceYears: 2.5 },
    ]) {
      expect(applyWorkerBodySchema.safeParse({ ...validApply, ...patch }).success).toBe(false);
    }
  });
});

describe('updateWorkerProfileBodySchema', () => {
  it('accepts one field', () => {
    expect(updateWorkerProfileBodySchema.safeParse({ experienceYears: 7 }).success).toBe(true);
    expect(updateWorkerProfileBodySchema.safeParse({ dailyRate: null }).success).toBe(true);
  });

  it('refuses an empty body and NID fields are not editable here', () => {
    expect(updateWorkerProfileBodySchema.safeParse({}).success).toBe(false);
    const data = updateWorkerProfileBodySchema.parse({ bio: 'x', nidNumber: '1234567890' });
    expect(data).not.toHaveProperty('nidNumber');
  });
});

describe('updateAvailabilityBodySchema', () => {
  it('takes an availability value', () => {
    expect(updateAvailabilityBodySchema.safeParse({ availability: 'ON_LEAVE' }).success).toBe(true);
    expect(updateAvailabilityBodySchema.safeParse({ availability: 'AWAY' }).success).toBe(false);
  });
});

describe('createPortfolioItemBodySchema', () => {
  it('accepts a portfolio key with an optional caption', () => {
    const data = createPortfolioItemBodySchema.parse({
      mediaKey: key('PORTFOLIO', 3),
      mediaType: 'VIDEO',
    });
    expect(data.caption).toBeUndefined();
  });

  it('has a sane item limit', () => {
    expect(PORTFOLIO_MAX_ITEMS).toBeGreaterThan(0);
  });
});

describe('listWorkersQuerySchema', () => {
  it('defaults to rating sort and 20 per page', () => {
    expect(listWorkersQuerySchema.parse({})).toEqual({ limit: 20, sort: 'rating' });
  });

  it('reads query strings, including online=false', () => {
    expect(
      listWorkersQuerySchema.parse({ skill: '3', area: '7', online: 'false', sort: 'jobs' }),
    ).toEqual({ skill: 3, area: 7, online: false, sort: 'jobs', limit: 20 });
    expect(listWorkersQuerySchema.parse({ online: 'true' }).online).toBe(true);
  });

  it('refuses unknown sorts and bad booleans', () => {
    expect(listWorkersQuerySchema.safeParse({ sort: 'price' }).success).toBe(false);
    expect(listWorkersQuerySchema.safeParse({ online: '1' }).success).toBe(false);
  });

  it('has a Bangla label for every sort', () => {
    expect(Object.keys(WORKER_SORT_LABELS).sort()).toEqual([...WORKER_SORTS].sort());
  });
});

describe('adminListWorkersQuerySchema', () => {
  it('filters by status and text', () => {
    expect(
      adminListWorkersQuerySchema.parse({ status: 'PENDING_VERIFICATION', q: ' M247 ' }),
    ).toEqual({ status: 'PENDING_VERIFICATION', q: 'M247', limit: 20 });
    expect(adminListWorkersQuerySchema.safeParse({ status: 'NEW' }).success).toBe(false);
  });
});

describe('response schemas', () => {
  const card = {
    id: '0193b3c4-0000-7000-8000-0000000000aa',
    workerCode: 'M247-001',
    name: 'করিম',
    avatarUrl: null,
    skills: [
      {
        id: 1,
        slug: 'electrician',
        nameBn: 'ইলেকট্রিশিয়ান',
        nameEn: 'Electrician',
        icon: 'zap',
        imageUrl: null,
        group: 'MISTRI',
        isRemote: false,
      },
    ],
    areas: [
      { id: 4, nameBn: 'ফুলবাড়িয়া পৌরসভা', nameEn: null, type: 'MUNICIPALITY', parentId: null },
    ],
    availability: 'ONLINE',
    avgRating: 4.8,
    ratingCount: 50,
    totalJobs: 120,
    experienceYears: 8,
    dailyRate: 80_000,
    engineer: null,
  };
  const profile = {
    ...card,
    bio: null,
    training: null,
    contractNote: null,
    portfolio: [],
    approvedAt: '2026-12-01T04:00:00.000Z',
  };

  it('public card and profile never carry phone or NID', () => {
    const shapeKeys = [
      ...Object.keys(workerCardSchema.shape),
      ...Object.keys(workerProfileSchema.shape),
    ];
    for (const secret of ['phone', 'nidNumber', 'nidFrontKey', 'nidBackKey', 'userId']) {
      expect(shapeKeys).not.toContain(secret);
    }
    expect(Object.keys(engineerInfoSchema.shape)).not.toContain('certificateKey');
    expect(workerProfileSchema.parse(profile).workerCode).toBe('M247-001');
  });

  it('own profile allows a pending worker without code or approval date', () => {
    const mine = {
      ...profile,
      workerCode: null,
      approvedAt: null,
      status: 'PENDING_VERIFICATION',
      rejectionReason: null,
      createdAt: '2026-12-01T03:00:00.000Z',
    };
    expect(myWorkerProfileSchema.safeParse(mine).success).toBe(true);
    expect(workerProfileSchema.safeParse(mine).success).toBe(false);
  });

  it('admin view adds phone but not the NID', () => {
    expect(Object.keys(adminWorkerSchema.shape)).toContain('phone');
    expect(Object.keys(adminWorkerSchema.shape)).not.toContain('nidNumber');
    expect(Object.keys(workerNidResponseSchema.shape)).toEqual([
      'nidNumber',
      'frontUrl',
      'backUrl',
      'expiresAt',
    ]);
  });
});

describe('error codes', () => {
  it('include the worker codes', () => {
    for (const code of [
      'WORKER_ALREADY_APPLIED',
      'NID_ALREADY_REGISTERED',
      'WORKER_NOT_APPROVED',
      'PORTFOLIO_LIMIT_REACHED',
    ]) {
      expect(API_ERROR_CODES).toContain(code);
    }
  });
});

describe('engineers (decision 0008)', () => {
  const CERT = buildUploadKey(
    'CERTIFICATE',
    '0193b3c4-0000-7000-8000-000000000001',
    '0193b3c4-0000-7000-8000-000000000002',
  );
  const details = {
    degree: ' BSc in Civil Engineering ',
    institution: 'CUET',
    passingYear: 2015,
    membershipNo: '',
    consultationFee: 150_000,
  };

  it('trims the details, turns an empty membership into null and needs the certificate to apply', () => {
    expect(engineerDetailsSchema.parse(details)).toMatchObject({
      degree: 'BSc in Civil Engineering',
      membershipNo: null,
    });
    expect(engineerApplicationSchema.safeParse(details).success).toBe(false);
    expect(
      engineerApplicationSchema.parse({ ...details, certificateKey: CERT }).certificateKey,
    ).toBe(CERT);
  });

  it('refuses a year in the future or too long ago, and a zero fee', () => {
    const year = new Date().getUTCFullYear();
    for (const passingYear of [1950, year + 1]) {
      expect(engineerDetailsSchema.safeParse({ ...details, passingYear }).success).toBe(false);
    }
    expect(engineerDetailsSchema.safeParse({ ...details, consultationFee: 0 }).success).toBe(false);
    expect(
      engineerDetailsSchema.parse({ ...details, consultationFee: null }).consultationFee,
    ).toBeNull();
  });

  it('filters the search by group', () => {
    expect(listWorkersQuerySchema.parse({ group: 'ENGINEER' }).group).toBe('ENGINEER');
    expect(listWorkersQuerySchema.safeParse({ group: 'DOCTOR' }).success).toBe(false);
  });
});
