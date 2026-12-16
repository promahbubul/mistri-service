/**
 * Fake catalog and public worker data for the mock API (same as apps/mobile/src/mocks): skills,
 * Fulbaria areas, approved workers and reviews. Names are made up; no phone numbers.
 */
import type { AdminArea, AdminSkill, Area, PublicReview, Skill, WorkerProfile } from '@/contracts';

/** Mistri skills unless told otherwise (decision 0008); no pictures in the mock data. */
const withSkillDefaults = (
  row: Pick<Skill, 'id' | 'slug' | 'nameBn' | 'nameEn' | 'icon'> & Partial<Skill>,
): Skill => ({
  imageUrl: null,
  group: 'MISTRI',
  isRemote: false,
  ...row,
});

const SKILL_ROWS: Parameters<typeof withSkillDefaults>[0][] = [
  { id: 1, slug: 'electrician', nameBn: 'ইলেকট্রিশিয়ান', nameEn: 'Electrician', icon: 'zap' },
  { id: 2, slug: 'plumber', nameBn: 'প্লাম্বার', nameEn: 'Plumber', icon: 'droplets' },
  { id: 3, slug: 'mason', nameBn: 'রাজমিস্ত্রী', nameEn: 'Mason', icon: 'brick-wall' },
  { id: 4, slug: 'carpenter', nameBn: 'কাঠমিস্ত্রী', nameEn: 'Carpenter', icon: 'hammer' },
  { id: 5, slug: 'painter', nameBn: 'রংমিস্ত্রী', nameEn: 'Painter', icon: 'paint-roller' },
  { id: 6, slug: 'ac-fridge', nameBn: 'এসি ও ফ্রিজ', nameEn: 'AC & Fridge', icon: 'snowflake' },
  { id: 7, slug: 'welder', nameBn: 'ওয়েল্ডিং', nameEn: 'Welder', icon: 'flame' },
  { id: 8, slug: 'tiles', nameBn: 'টাইলস মিস্ত্রী', nameEn: 'Tiles', icon: 'grid-3x3' },
  {
    id: 9,
    slug: 'civil-engineer',
    nameBn: 'সিভিল / বিল্ডিং ইঞ্জিনিয়ার',
    nameEn: 'Civil Engineer',
    icon: 'building-2',
    group: 'ENGINEER',
  },
  {
    id: 10,
    slug: 'electrical-engineer',
    nameBn: 'ইলেকট্রিক্যাল ইঞ্জিনিয়ার',
    nameEn: 'Electrical Engineer',
    icon: 'plug-zap',
    group: 'ENGINEER',
  },
  {
    id: 11,
    slug: 'architect',
    nameBn: 'আর্কিটেক্ট',
    nameEn: 'Architect',
    icon: 'drafting-compass',
    group: 'ENGINEER',
    isRemote: true,
  },
  {
    id: 12,
    slug: 'software-engineer',
    nameBn: 'সফটওয়্যার ইঞ্জিনিয়ার',
    nameEn: 'Software Engineer',
    icon: 'code',
    group: 'ENGINEER',
    isRemote: true,
  },
];
const SKILLS: Skill[] = SKILL_ROWS.map(withSkillDefaults);

const AREAS: Area[] = [
  {
    id: 1,
    nameBn: 'ফুলবাড়িয়া পৌরসভা',
    nameEn: 'Fulbaria Municipality',
    type: 'MUNICIPALITY',
    parentId: null,
  },
  { id: 2, nameBn: 'ওয়ার্ড ১', nameEn: 'Ward 1', type: 'WARD', parentId: 1 },
  { id: 3, nameBn: 'ওয়ার্ড ২', nameEn: 'Ward 2', type: 'WARD', parentId: 1 },
  { id: 4, nameBn: 'ফুলবাড়িয়া বাজার', nameEn: 'Fulbaria Bazar', type: 'BAZAR', parentId: 1 },
  { id: 5, nameBn: 'কালাদহ ইউনিয়ন', nameEn: 'Kaladaha', type: 'UNION', parentId: null },
  { id: 6, nameBn: 'বাক্তা ইউনিয়ন', nameEn: 'Bakta', type: 'UNION', parentId: null },
  { id: 7, nameBn: 'রাঙামাটিয়া ইউনিয়ন', nameEn: 'Rangamatia', type: 'UNION', parentId: null },
  { id: 8, nameBn: 'আছিম পাটুলী ইউনিয়ন', nameEn: 'Achim Patuli', type: 'UNION', parentId: null },
];

const seedSkills = (): AdminSkill[] =>
  SKILLS.map((row, index) => ({
    ...row,
    imageKey: null,
    commissionRateBps: null,
    isActive: true,
    sortOrder: index,
  }));
const seedAreas = (): AdminArea[] => AREAS.map((row) => ({ ...row, isActive: true }));

/** Changed in place by admin-catalog.ts, so everything that points at a row sees the change. */
export const MOCK_SKILLS = seedSkills();
export const MOCK_AREAS = seedAreas();

/** Back to the start, keeping the row objects the fake workers and products point at. */
export function resetMockCatalog(): void {
  MOCK_SKILLS.splice(SKILLS.length);
  MOCK_AREAS.splice(AREAS.length);
  seedSkills().forEach((row, index) => Object.assign(MOCK_SKILLS[index]!, row));
  seedAreas().forEach((row, index) => Object.assign(MOCK_AREAS[index]!, row));
}

export const bySortOrder = (a: AdminSkill, b: AdminSkill) =>
  a.sortOrder - b.sortOrder || a.id - b.id;

const skill = (id: number) => MOCK_SKILLS.find((s) => s.id === id) as Skill;
const area = (id: number) => MOCK_AREAS.find((a) => a.id === id) as Area;

interface Seed {
  n: number;
  name: string;
  skills: number[];
  areas: number[];
  availability: WorkerProfile['availability'];
  rating: number;
  ratingCount: number;
  jobs: number;
  years: number;
  rateTaka: number | null;
  bio?: string;
  engineer?: WorkerProfile['engineer'];
}

const SEEDS: Seed[] = [
  {
    n: 1,
    name: 'মোঃ আব্দুল করিম',
    skills: [1, 6],
    areas: [1, 4],
    availability: 'ONLINE',
    rating: 4.8,
    ratingCount: 37,
    jobs: 120,
    years: 8,
    rateTaka: 1200,
    bio: 'বাসা-বাড়ির ওয়্যারিং, ফ্যান-লাইট আর এসি সার্ভিসিংয়ের কাজ করি। কাজ শেষে পরিষ্কার করে দিই।',
  },
  {
    n: 2,
    name: 'রফিক মিয়া',
    skills: [2],
    areas: [1, 2],
    availability: 'OFFLINE',
    rating: 4.2,
    ratingCount: 9,
    jobs: 14,
    years: 3,
    rateTaka: 900,
  },
  {
    n: 3,
    name: 'জসিম উদ্দিন',
    skills: [3, 8],
    areas: [5],
    availability: 'ONLINE',
    rating: 4.9,
    ratingCount: 52,
    jobs: 210,
    years: 15,
    rateTaka: 1000,
    bio: 'ঘরের দেয়াল, ছাদ ঢালাই আর টাইলসের কাজ। ১৫ বছরের অভিজ্ঞতা।',
  },
  {
    n: 4,
    name: 'সাইফুল ইসলাম',
    skills: [4],
    areas: [6, 5],
    availability: 'BUSY',
    rating: 4.6,
    ratingCount: 21,
    jobs: 64,
    years: 10,
    rateTaka: 1100,
  },
  {
    n: 5,
    name: 'হাবিবুর রহমান',
    skills: [5],
    areas: [1, 3],
    availability: 'ONLINE',
    rating: 4.4,
    ratingCount: 12,
    jobs: 30,
    years: 5,
    rateTaka: 800,
  },
  {
    n: 6,
    name: 'নুরুল আমিন',
    skills: [1],
    areas: [7],
    availability: 'ONLINE',
    rating: 4.7,
    ratingCount: 18,
    jobs: 45,
    years: 6,
    rateTaka: 1000,
  },
  {
    n: 7,
    name: 'আলমগীর হোসেন',
    skills: [7],
    areas: [4, 1],
    availability: 'ON_LEAVE',
    rating: 4.1,
    ratingCount: 6,
    jobs: 11,
    years: 4,
    rateTaka: null,
  },
  {
    n: 8,
    name: 'শফিকুল ইসলাম',
    skills: [2, 1],
    areas: [8],
    availability: 'ONLINE',
    rating: 4.5,
    ratingCount: 15,
    jobs: 40,
    years: 7,
    rateTaka: 950,
  },
  {
    n: 9,
    name: 'মোস্তফা কামাল',
    skills: [6],
    areas: [1],
    availability: 'OFFLINE',
    rating: 0,
    ratingCount: 0,
    jobs: 0,
    years: 2,
    rateTaka: 1500,
  },
  {
    n: 10,
    name: 'বাবুল মিয়া',
    skills: [3],
    areas: [6],
    availability: 'ONLINE',
    rating: 4.3,
    ratingCount: 8,
    jobs: 19,
    years: 12,
    rateTaka: 900,
  },
  {
    n: 11,
    name: 'ইমরান হোসেন',
    skills: [8, 5],
    areas: [2, 3],
    availability: 'ONLINE',
    rating: 4.6,
    ratingCount: 11,
    jobs: 27,
    years: 5,
    rateTaka: 1000,
  },
  {
    n: 12,
    name: 'কামরুল হাসান',
    skills: [4, 7],
    areas: [7, 8],
    availability: 'OFFLINE',
    rating: 3.9,
    ratingCount: 7,
    jobs: 15,
    years: 9,
    rateTaka: 1050,
  },
  {
    n: 13,
    name: 'নাসরিন সুলতানা',
    skills: [9],
    areas: [1, 5],
    availability: 'ONLINE',
    rating: 4.9,
    ratingCount: 6,
    jobs: 9,
    years: 7,
    rateTaka: null,
    engineer: {
      degree: 'BSc in Civil Engineering',
      institution: 'CUET',
      passingYear: 2017,
      membershipNo: 'IEB-00000',
      consultationFee: 150_000,
    },
  },
  {
    n: 14,
    name: 'তানজিম আহমেদ',
    skills: [12],
    areas: [1],
    availability: 'ONLINE',
    rating: 4.7,
    ratingCount: 4,
    jobs: 5,
    years: 4,
    rateTaka: null,
    engineer: {
      degree: 'BSc in Computer Science and Engineering',
      institution: 'BAU',
      passingYear: 2020,
      membershipNo: null,
      consultationFee: null,
    },
  },
];

const pad = (n: number) => String(n).padStart(3, '0');

export const MOCK_WORKERS: WorkerProfile[] = SEEDS.map((s) => ({
  id: `0193b3c4-0000-7000-8000-000000002${pad(s.n)}`,
  workerCode: `M247-${pad(s.n)}`,
  name: s.name,
  avatarUrl: null,
  skills: s.skills.map(skill),
  areas: s.areas.map(area),
  availability: s.availability,
  avgRating: s.rating,
  ratingCount: s.ratingCount,
  totalJobs: s.jobs,
  experienceYears: s.years,
  dailyRate: s.rateTaka === null ? null : s.rateTaka * 100,
  engineer: s.engineer ?? null,
  bio: s.bio ?? null,
  training: s.years >= 10 ? 'যুব উন্নয়ন অধিদপ্তরের প্রশিক্ষণ' : null,
  contractNote: s.n % 3 === 0 ? 'বড় কাজে চুক্তিতেও কাজ করি' : null,
  portfolio: [],
  approvedAt: '2026-06-01T04:00:00.000Z',
}));

const COMMENTS = [
  'সময়মতো এসেছেন, কাজ খুব ভালো হয়েছে।',
  'ব্যবহার ভালো, দামও ঠিক ছিল।',
  'কাজ পরিষ্কার, আবার ডাকব।',
  null,
  'একটু দেরি হয়েছিল, তবে কাজ ভালো।',
];
const FIRST_NAMES = ['রহিমা', 'আনোয়ার', 'সালমা', 'জাহিদ', 'মিনারা', null];

/** A few reviews for every worker that has ratings, newest first. */
export function mockReviews(worker: WorkerProfile): PublicReview[] {
  const count = Math.min(worker.ratingCount, 7);
  return Array.from({ length: count }, (_, i) => ({
    id: `0193b3c4-0000-7000-8000-0000003${worker.workerCode.slice(-3)}${String(i).padStart(2, '0')}`.slice(
      0,
      36,
    ),
    rating: i === 3 ? 4 : i === 5 ? 3 : 5,
    comment: COMMENTS[i % COMMENTS.length] ?? null,
    customerName: FIRST_NAMES[i % FIRST_NAMES.length] ?? null,
    createdAt: new Date(Date.UTC(2026, 11, 10 - i * 4, 8)).toISOString(),
  }));
}
