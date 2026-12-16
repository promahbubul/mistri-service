import {
  applyWorkerBodySchema,
  updateWorkerProfileBodySchema,
  type MyWorkerProfile,
} from '@/contracts';
import { describe, expect, it } from 'vitest';

import { MOCK_WORKERS } from '@/mocks/catalog-data';

import {
  applyFormFromProfile,
  applyFormSchema,
  emptyApplyForm,
  emptyEngineerForm,
  formFieldOfApiPath,
  profileFormFromProfile,
  profileFormSchema,
  toApplyBody,
  toUpdateBody,
} from './schemas';

const KEY = (n: number) =>
  `nid/0193b3c4-0000-7000-8000-000000000101/0193b3c4-0000-7000-8000-00000000000${n}`;

const filled = {
  ...emptyApplyForm,
  skillIds: [1, 2],
  areaIds: [5],
  experienceYears: '৭',
  dailyRate: '৯০০',
  nidNumber: '১৯৯০ ১২৩৪ ৫৬',
  nidFront: { key: KEY(1), previewUrl: 'blob:front' },
  nidBack: { key: KEY(2), previewUrl: 'blob:back' },
};

describe('worker application form', () => {
  it('turns Bangla digits into numbers, taka into poisha, and builds a valid API body', () => {
    const body = toApplyBody(applyFormSchema.parse(filled));
    expect(body).toMatchObject({
      experienceYears: 7,
      dailyRate: 90_000,
      nidNumber: '1990123456',
      nidFrontKey: KEY(1),
      nidBackKey: KEY(2),
      avatarKey: undefined,
    });
    expect(applyWorkerBodySchema.safeParse(body).success).toBe(true);
  });

  it('treats an empty daily rate as "আলোচনা সাপেক্ষে" (null)', () => {
    expect(applyFormSchema.parse({ ...filled, dailyRate: '' }).dailyRate).toBeNull();
  });

  it('asks for every required part', () => {
    const result = applyFormSchema.safeParse(emptyApplyForm);
    const fields = result.error?.issues.map((issue) => issue.path[0]);
    expect(fields).toEqual(
      expect.arrayContaining([
        'skillIds',
        'areaIds',
        'experienceYears',
        'nidNumber',
        'nidFront',
        'nidBack',
      ]),
    );
    expect(fields).not.toContain('dailyRate');
    expect(fields).not.toContain('avatar');
  });

  it('refills a rejected application, but never the NID or photos', () => {
    const profile: MyWorkerProfile = {
      ...MOCK_WORKERS[0]!,
      workerCode: null,
      approvedAt: null,
      status: 'REJECTED',
      rejectionReason: 'ঝাপসা ছবি',
      createdAt: '2026-12-01T04:00:00.000Z',
    };
    const form = applyFormFromProfile(profile);
    expect(form.skillIds).toEqual(profile.skills.map((s) => s.id));
    expect(form.dailyRate).toBe(String((profile.dailyRate ?? 0) / 100));
    expect(form.nidNumber).toBe('');
    expect(form.nidFront).toBeNull();
  });
});

describe('engineer details', () => {
  const CERT =
    'certificate/0193b3c4-0000-7000-8000-000000000101/0193b3c4-0000-7000-8000-000000000009';
  const engineer = {
    ...emptyEngineerForm,
    degree: 'বিএসসি ইন সিভিল ইঞ্জিনিয়ারিং',
    institution: 'বুয়েট',
    passingYear: '২০১৮',
    consultationFee: '১০০০',
    certificate: { key: CERT, previewUrl: 'blob:cert' },
  };

  it('sends the degree, the fee in poisha and the certificate key', () => {
    const body = toApplyBody(applyFormSchema.parse({ ...filled, skillIds: [9], engineer }));
    expect(body.engineer).toEqual({
      degree: 'বিএসসি ইন সিভিল ইঞ্জিনিয়ারিং',
      institution: 'বুয়েট',
      passingYear: 2018,
      membershipNo: '',
      consultationFee: 100_000,
      certificateKey: CERT,
    });
    expect(applyWorkerBodySchema.safeParse(body).success).toBe(true);
  });

  it('sends no engineer part for a mistri', () => {
    expect(toApplyBody(applyFormSchema.parse(filled)).engineer).toBeUndefined();
  });

  it('asks for the degree, a real year and the certificate', () => {
    const result = applyFormSchema.safeParse({
      ...filled,
      engineer: { ...emptyEngineerForm, passingYear: '1850' },
    });
    const paths = result.error?.issues.map((issue) => issue.path.join('.'));
    expect(paths).toEqual(
      expect.arrayContaining([
        'engineer.degree',
        'engineer.institution',
        'engineer.passingYear',
        'engineer.certificate',
      ]),
    );
    expect(paths).not.toContain('engineer.consultationFee');
  });

  it('puts api messages about the engineer part on the engineer card', () => {
    expect(formFieldOfApiPath('engineer.certificateKey')).toBe('engineer');
    expect(formFieldOfApiPath('engineer')).toBe('engineer');
    expect(formFieldOfApiPath('nidFrontKey')).toBe('nidFront');
  });

  it('edits the saved engineer details without the certificate', () => {
    const worker: MyWorkerProfile = {
      ...MOCK_WORKERS[0]!,
      engineer: {
        degree: 'বিএসসি',
        institution: 'বুয়েট',
        passingYear: 2015,
        membershipNo: null,
        consultationFee: null,
      },
      status: 'APPROVED',
      rejectionReason: null,
      createdAt: '2026-12-01T04:00:00.000Z',
    };
    const values = profileFormFromProfile(worker);
    expect(values.engineer).toEqual({
      degree: 'বিএসসি',
      institution: 'বুয়েট',
      passingYear: '2015',
      membershipNo: '',
      consultationFee: '',
    });
    const body = toUpdateBody(profileFormSchema.parse(values));
    expect(body.engineer).toMatchObject({ passingYear: 2015, consultationFee: null });
    expect(updateWorkerProfileBodySchema.safeParse(body).success).toBe(true);
  });
});

describe('worker profile form', () => {
  it('starts from the saved profile and sends every field, clearing empty text', () => {
    const worker: MyWorkerProfile = {
      ...MOCK_WORKERS[0]!,
      status: 'APPROVED',
      rejectionReason: null,
      createdAt: '2026-12-01T04:00:00.000Z',
    };
    const values = profileFormFromProfile(worker);
    expect(Object.keys(values)).not.toContain('nidNumber');
    const body = toUpdateBody(
      profileFormSchema.parse({ ...values, dailyRate: '', bio: '', experienceYears: '১২' }),
    );
    expect(body).toMatchObject({ experienceYears: 12, dailyRate: null, bio: '' });
    expect(updateWorkerProfileBodySchema.parse(body).bio).toBeNull();
  });
});
