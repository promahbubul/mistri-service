import {
  ENGINEER_DEGREE_MAX_LENGTH,
  ENGINEER_INSTITUTION_MAX_LENGTH,
  ENGINEER_MAX_CONSULTATION_FEE,
  ENGINEER_MEMBERSHIP_MAX_LENGTH,
  ENGINEER_MIN_PASSING_YEAR,
  WORKER_BIO_MAX_LENGTH,
  WORKER_CONTRACT_NOTE_MAX_LENGTH,
  WORKER_MAX_AREAS,
  WORKER_MAX_DAILY_RATE,
  WORKER_MAX_EXPERIENCE_YEARS,
  WORKER_MAX_SKILLS,
  WORKER_TRAINING_MAX_LENGTH,
  nidNumberSchema,
  toBanglaDigits,
  type ApplyWorkerBody,
  type EngineerInfo,
  type UpdateWorkerProfileBody,
  type MyWorkerProfile,
} from '@/contracts';
import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';
import { z } from 'zod';

const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';
const toAsciiDigits = (value: string) =>
  value.trim().replace(/[০-৯]/g, (digit) => String(BANGLA_DIGITS.indexOf(digit)));

const photoSchema = (message: string) =>
  z
    .object({ key: z.string(), previewUrl: z.string() })
    .nullable()
    .refine((photo) => photo !== null, message);

const text = (max: number) =>
  z.string().max(max, `${toBanglaDigits(max)} অক্ষরের বেশি লেখা যাবে না`);

/** Taka typed as text; empty = "আলোচনা সাপেক্ষে" (null), otherwise poisha. */
const takaSchema = (max: number, emptyMessage: string, tooMuch: string) =>
  z
    .string()
    .transform(toAsciiDigits)
    .pipe(
      z
        .string()
        .regex(/^\d*$/, 'শুধু টাকার অঙ্ক লিখুন')
        .transform((taka) => (taka === '' ? null : Number(taka) * 100))
        .pipe(z.number().positive(emptyMessage).max(max, tooMuch).nullable()),
    );

const requiredText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .min(2, message)
    .max(max, `${toBanglaDigits(max)} অক্ষরের বেশি লেখা যাবে না`);

/**
 * An engineer's degree and fee (decision 0008). The form holds it only while an ENGINEER skill is
 * chosen (null otherwise), so the rules apply just then.
 */
export const engineerFormSchema = z.object({
  degree: requiredText(ENGINEER_DEGREE_MAX_LENGTH, 'ডিগ্রির নাম লিখুন'),
  institution: requiredText(ENGINEER_INSTITUTION_MAX_LENGTH, 'প্রতিষ্ঠানের নাম লিখুন'),
  passingYear: z
    .string()
    .transform(toAsciiDigits)
    .pipe(
      z
        .string()
        .regex(/^\d{4}$/, 'পাসের বছর লিখুন, যেমন ২০১৮')
        .transform(Number)
        .pipe(
          z
            .number()
            .min(ENGINEER_MIN_PASSING_YEAR, 'সঠিক বছর লিখুন')
            .refine((year) => year <= new Date().getFullYear(), 'সঠিক বছর লিখুন'),
        ),
    ),
  membershipNo: text(ENGINEER_MEMBERSHIP_MAX_LENGTH),
  consultationFee: takaSchema(
    ENGINEER_MAX_CONSULTATION_FEE,
    'পরামর্শ ফি লিখুন, বা খালি রাখুন',
    'পরামর্শ ফি ঠিক আছে কিনা দেখুন',
  ),
});

/** At application time the degree certificate photo is needed too. */
const engineerApplySchema = engineerFormSchema.extend({
  certificate: photoSchema('ডিগ্রির সার্টিফিকেটের ছবি দিন'),
});

export type EngineerFormValues = z.input<typeof engineerApplySchema>;

export const emptyEngineerForm: EngineerFormValues = {
  degree: '',
  institution: '',
  passingYear: '',
  membershipNo: '',
  consultationFee: '',
  certificate: null,
};

/**
 * The wizard's form. Numbers are typed as text (Bangla digits allowed) and turned into the API
 * body by `toApplyBody`; the API body itself is checked by applyWorkerBodySchema on submit.
 */
export const applyFormSchema = z.object({
  skillIds: z
    .array(z.number())
    .min(1, 'অন্তত একটা কাজের বিভাগ বাছুন')
    .max(WORKER_MAX_SKILLS, `সর্বোচ্চ ${toBanglaDigits(WORKER_MAX_SKILLS)}টা বিভাগ বাছা যাবে`),
  areaIds: z
    .array(z.number())
    .min(1, 'অন্তত একটা কাজের এলাকা বাছুন')
    .max(WORKER_MAX_AREAS, `সর্বোচ্চ ${toBanglaDigits(WORKER_MAX_AREAS)}টা এলাকা বাছা যাবে`),
  experienceYears: z
    .string()
    .transform(toAsciiDigits)
    .pipe(
      z
        .string()
        .min(1, 'কত বছর কাজ করছেন লিখুন')
        .regex(/^\d+$/, 'পূর্ণ বছর লিখুন')
        .transform(Number)
        .pipe(z.number().max(WORKER_MAX_EXPERIENCE_YEARS, 'সঠিক অভিজ্ঞতা লিখুন')),
    ),
  /** Taka; empty = "আলোচনা সাপেক্ষে". */
  dailyRate: takaSchema(
    WORKER_MAX_DAILY_RATE,
    'দৈনিক মজুরি লিখুন, বা খালি রাখুন',
    'দৈনিক মজুরি ঠিক আছে কিনা দেখুন',
  ),
  contractNote: text(WORKER_CONTRACT_NOTE_MAX_LENGTH),
  training: text(WORKER_TRAINING_MAX_LENGTH),
  bio: text(WORKER_BIO_MAX_LENGTH),
  engineer: engineerApplySchema.nullable(),
  nidNumber: nidNumberSchema,
  nidFront: photoSchema('NID-এর সামনের ছবি দিন'),
  nidBack: photoSchema('NID-এর পেছনের ছবি দিন'),
  avatar: z.object({ key: z.string(), previewUrl: z.string() }).nullable(),
});

export type ApplyFormValues = z.input<typeof applyFormSchema>;
export type ApplyFormData = z.output<typeof applyFormSchema>;
export type ApplyField = keyof ApplyFormValues;

export const APPLY_STEPS: { title: string; fields: ApplyField[] }[] = [
  { title: 'কাজ ও এলাকা', fields: ['skillIds', 'areaIds'] },
  {
    title: 'অভিজ্ঞতা ও মজুরি',
    fields: ['experienceYears', 'dailyRate', 'contractNote', 'training', 'bio', 'engineer'],
  },
  { title: 'পরিচয় যাচাই', fields: ['nidNumber', 'nidFront', 'nidBack', 'avatar'] },
  { title: 'দেখে নিয়ে জমা দিন', fields: [] },
];

/** API field → form field, to put server messages next to the right input. */
export const API_FIELD_TO_FORM: Record<string, ApplyField> = {
  skillIds: 'skillIds',
  areaIds: 'areaIds',
  experienceYears: 'experienceYears',
  dailyRate: 'dailyRate',
  contractNote: 'contractNote',
  training: 'training',
  bio: 'bio',
  engineer: 'engineer',
  nidNumber: 'nidNumber',
  nidFrontKey: 'nidFront',
  nidBackKey: 'nidBack',
  avatarKey: 'avatar',
};

/** "engineer.degree" → "engineer": the engineer card shows the message. */
export const formFieldOfApiPath = (path: string): ApplyField | undefined =>
  API_FIELD_TO_FORM[path.startsWith('engineer.') ? 'engineer' : path];

export const stepOfField = (field: ApplyField) =>
  APPLY_STEPS.findIndex((step) => step.fields.includes(field));

export const emptyApplyForm: ApplyFormValues = {
  skillIds: [],
  areaIds: [],
  experienceYears: '',
  dailyRate: '',
  contractNote: '',
  training: '',
  bio: '',
  engineer: null,
  nidNumber: '',
  nidFront: null,
  nidBack: null,
  avatar: null,
};

/**
 * A rejected worker applies again: everything but the NID and photos comes back filled in
 * (GET /workers/me never returns the NID).
 */
export function applyFormFromProfile(profile: MyWorkerProfile): ApplyFormValues {
  return {
    ...emptyApplyForm,
    skillIds: profile.skills.map((skill) => skill.id),
    areaIds: profile.areas.map((area) => area.id),
    experienceYears: String(profile.experienceYears),
    dailyRate: profile.dailyRate === null ? '' : String(Math.round(profile.dailyRate / 100)),
    contractNote: profile.contractNote ?? '',
    training: profile.training ?? '',
    bio: profile.bio ?? '',
    // The certificate is asked for again, like the NID.
    engineer: profile.engineer
      ? { ...engineerFormFromInfo(profile.engineer), certificate: null }
      : null,
  };
}

function engineerFormFromInfo(info: EngineerInfo) {
  return {
    degree: info.degree,
    institution: info.institution,
    passingYear: String(info.passingYear),
    membershipNo: info.membershipNo ?? '',
    consultationFee:
      info.consultationFee === null ? '' : String(Math.round(info.consultationFee / 100)),
  };
}

type EngineerFormData = z.output<typeof engineerFormSchema>;
const engineerBody = (data: EngineerFormData) => ({
  degree: data.degree,
  institution: data.institution,
  passingYear: data.passingYear,
  membershipNo: data.membershipNo,
  consultationFee: data.consultationFee,
});

export function toApplyBody(data: ApplyFormData): ApplyWorkerBody {
  return {
    nidNumber: data.nidNumber,
    nidFrontKey: data.nidFront?.key ?? '',
    nidBackKey: data.nidBack?.key ?? '',
    avatarKey: data.avatar?.key,
    skillIds: data.skillIds,
    areaIds: data.areaIds,
    experienceYears: data.experienceYears,
    dailyRate: data.dailyRate,
    contractNote: data.contractNote,
    training: data.training,
    bio: data.bio,
    engineer: data.engineer
      ? { ...engineerBody(data.engineer), certificateKey: data.engineer.certificate?.key ?? '' }
      : undefined,
  };
}

export type ApplyForm = UseFormReturn<ApplyFormValues, unknown, ApplyFormData>;

/**
 * register() options: once a field shows a message, check it again on every keystroke, so the
 * message goes away while typing instead of on blur (which shifts the page under the next tap).
 */
export const recheckOnChange = <T extends FieldValues, O>(
  form: UseFormReturn<T, unknown, O>,
  name: Path<T>,
) => ({
  onChange: () => {
    if (form.getFieldState(name).error) void form.trigger(name);
  },
});

// ── Profile fields alone (PATCH /workers/me) ────────────────────────────

/** The part of the application a worker can change later (not the NID). */
export const profileFormSchema = applyFormSchema
  .pick({
    skillIds: true,
    areaIds: true,
    experienceYears: true,
    dailyRate: true,
    contractNote: true,
    training: true,
    bio: true,
  })
  .extend({ engineer: engineerFormSchema.nullable() });
export type ProfileFormValues = z.input<typeof profileFormSchema>;
export type ProfileFormData = z.output<typeof profileFormSchema>;
export type ProfileForm = UseFormReturn<ProfileFormValues, unknown, ProfileFormData>;

/**
 * The application form holds every profile field under the same names, so the profile field
 * components can drive it too. Only the types differ (the apply form has more fields).
 */
export const asProfileForm = (form: ApplyForm) => form as unknown as ProfileForm;

export const emptyProfileForm: ProfileFormValues = {
  skillIds: [],
  areaIds: [],
  experienceYears: '',
  dailyRate: '',
  contractNote: '',
  training: '',
  bio: '',
  engineer: null,
};

export function profileFormFromProfile(profile: MyWorkerProfile): ProfileFormValues {
  const form = applyFormFromProfile(profile);
  return {
    skillIds: form.skillIds,
    areaIds: form.areaIds,
    experienceYears: form.experienceYears,
    dailyRate: form.dailyRate,
    contractNote: form.contractNote,
    training: form.training,
    bio: form.bio,
    engineer: profile.engineer ? engineerFormFromInfo(profile.engineer) : null,
  };
}

export function toUpdateBody(data: ProfileFormData): UpdateWorkerProfileBody {
  return {
    skillIds: data.skillIds,
    areaIds: data.areaIds,
    experienceYears: data.experienceYears,
    dailyRate: data.dailyRate,
    contractNote: data.contractNote,
    training: data.training,
    bio: data.bio,
    engineer: data.engineer ? engineerBody(data.engineer) : undefined,
  };
}
