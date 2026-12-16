/**
 * Development seed: lookup data + FAKE people only. Never run against production.
 * Idempotent: safe to run many times (`pnpm --filter @mistri/api db:seed`).
 *
 * Phone numbers use the +88010… range, which no Bangladeshi operator issues,
 * so seed data can never belong to a real person.
 */
import 'dotenv/config';
import { createHash } from 'node:crypto';

import bcrypt from 'bcryptjs';

import { AreaType, Availability, Role, WorkerStatus, createPrismaClient } from '../src/db/index.ts';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is not set (apps/api/.env)');
// Guard on the database NAME only (a host name may contain ".prod.").
const dbName = new URL(databaseUrl).pathname.slice(1);
if (!/^mistri_(dev|test)_?/.test(dbName))
  throw new Error(`Refusing to seed "${dbName}": only mistri_dev_* / mistri_test databases`);

// Login is phone + password (decision 0002). The seed password comes from .env, never from code.
const seedPassword: string = process.env.SEED_PASSWORD ?? '';
if (seedPassword.length < 6)
  throw new Error('SEED_PASSWORD is not set or shorter than 6 characters (apps/api/.env)');

const prisma = createPrismaClient({ databaseUrl });

const skills = [
  { slug: 'electrician', nameBn: 'ইলেকট্রিশিয়ান', nameEn: 'Electrician', icon: 'zap' },
  { slug: 'plumber', nameBn: 'প্লাম্বার', nameEn: 'Plumber', icon: 'wrench' },
  { slug: 'mason', nameBn: 'রাজমিস্ত্রী', nameEn: 'Mason', icon: 'brick-wall' },
  { slug: 'painter', nameBn: 'রং মিস্ত্রী', nameEn: 'Painter', icon: 'paint-roller' },
  { slug: 'carpenter', nameBn: 'কাঠমিস্ত্রী', nameEn: 'Carpenter', icon: 'hammer' },
  { slug: 'ac-fridge', nameBn: 'এসি/ফ্রিজ মেরামত', nameEn: 'AC & Fridge Repair', icon: 'snowflake' },
  { slug: 'welder', nameBn: 'ওয়েল্ডিং মিস্ত্রী', nameEn: 'Welder', icon: 'flame' },
  { slug: 'tiles', nameBn: 'টাইলস মিস্ত্রী', nameEn: 'Tiles Fitter', icon: 'grid-3x3' },
] as const;

// Engineers (decision 0008). isRemote: the work can be done online, without an area.
const engineerSkills = [
  {
    slug: 'civil-engineer',
    nameBn: 'সিভিল / বিল্ডিং ইঞ্জিনিয়ার',
    nameEn: 'Civil Engineer',
    icon: 'building-2',
    isRemote: false,
  },
  {
    slug: 'electrical-engineer',
    nameBn: 'ইলেকট্রিক্যাল ইঞ্জিনিয়ার',
    nameEn: 'Electrical Engineer',
    icon: 'plug-zap',
    isRemote: false,
  },
  {
    slug: 'mechanical-engineer',
    nameBn: 'মেকানিক্যাল ইঞ্জিনিয়ার',
    nameEn: 'Mechanical Engineer',
    icon: 'cog',
    isRemote: false,
  },
  {
    slug: 'architect',
    nameBn: 'আর্কিটেক্ট',
    nameEn: 'Architect',
    icon: 'drafting-compass',
    isRemote: true,
  },
  {
    slug: 'software-engineer',
    nameBn: 'সফটওয়্যার ইঞ্জিনিয়ার',
    nameEn: 'Software Engineer',
    icon: 'code',
    isRemote: true,
  },
] as const;

const fakeWorkers = [
  { name: 'মোঃ আব্দুল করিম', skills: ['electrician', 'mason'], years: 10, rate: 800 },
  { name: 'রফিকুল ইসলাম', skills: ['plumber'], years: 6, rate: 700 },
  { name: 'সোহেল রানা', skills: ['painter'], years: 4, rate: 650 },
  { name: 'জাহিদ হাসান', skills: ['carpenter'], years: 8, rate: 750 },
  { name: 'মিজানুর রহমান', skills: ['ac-fridge', 'electrician'], years: 5, rate: 900 },
] as const;

const fakeNidHash = (n: number) => createHash('sha256').update(`seed-nid-${n}`).digest('hex');

async function main() {
  // Skills
  for (const [i, s] of skills.entries()) {
    await prisma.skill.upsert({
      where: { slug: s.slug },
      update: { nameBn: s.nameBn, nameEn: s.nameEn, icon: s.icon, sortOrder: i },
      create: { ...s, sortOrder: i },
    });
  }
  for (const [i, s] of engineerSkills.entries()) {
    const fields = {
      nameBn: s.nameBn,
      nameEn: s.nameEn,
      icon: s.icon,
      group: 'ENGINEER' as const,
      isRemote: s.isRemote,
    };
    await prisma.skill.upsert({
      where: { slug: s.slug },
      update: { ...fields, sortOrder: 100 + i },
      create: { slug: s.slug, ...fields, sortOrder: 100 + i },
    });
  }

  // Areas: Fulbaria municipality + wards 1–9, and the 13 unions.
  const pourashava =
    (await prisma.area.findFirst({ where: { parentId: null, nameBn: 'ফুলবাড়িয়া পৌরসভা' } })) ??
    (await prisma.area.create({
      data: {
        nameBn: 'ফুলবাড়িয়া পৌরসভা',
        nameEn: 'Fulbaria Pourashava',
        type: AreaType.MUNICIPALITY,
      },
    }));
  const bnDigits = '০১২৩৪৫৬৭৮৯';
  for (let w = 1; w <= 9; w++) {
    const nameBn = `ওয়ার্ড ${bnDigits[w]}`;
    await prisma.area.upsert({
      where: { parentId_nameBn: { parentId: pourashava.id, nameBn } },
      update: {},
      create: { nameBn, nameEn: `Ward ${w}`, type: AreaType.WARD, parentId: pourashava.id },
    });
  }
  const wardAreas = await prisma.area.findMany({ where: { parentId: pourashava.id } });

  // The 13 unions of Fulbaria Upazila (Wikipedia / Banglapedia).
  // TODO: verify Bangla spellings against fulbaria.mymensingh.gov.bd before launch.
  const unions: [nameBn: string, nameEn: string][] = [
    ['আছিম পাটুলী', 'Achim Patuli'],
    ['বাক্তা', 'Bakta'],
    ['বালিয়ান', 'Balian'],
    ['ভবানীপুর', 'Bhabanipur'],
    ['দেওখোলা', 'Deokhola'],
    ['এনায়েতপুর', 'Enayetpur'],
    ['ফুলবাড়িয়া', 'Fulbaria'],
    ['কালাদহ', 'Kaladaha'],
    ['কুশমাইল', 'Kushmail'],
    ['নাওগাঁও', 'Naogaon'],
    ['পুটিজানা', 'Putijana'],
    ['রাধাকানাই', 'Radhakanai'],
    ['রাঙ্গামাটিয়া', 'Rangamatia'],
  ];
  for (const [nameBn, nameEn] of unions) {
    // Top-level rows have parentId = NULL, which a MySQL unique index does not dedupe → find first.
    const exists = await prisma.area.findFirst({ where: { parentId: null, nameBn } });
    if (!exists) await prisma.area.create({ data: { nameBn, nameEn, type: AreaType.UNION } });
  }

  // Settings
  const settings: Record<string, number> = {
    default_commission_rate_bps: 1000, // 10%
    commission_due_limit_poisha: 500_000, // ৳5,000
    commission_due_max_days: 30,
    shop_delivery_fee: 5_000, // ৳50, home delivery inside Fulbaria (decision 0006)
  };
  for (const [key, value] of Object.entries(settings)) {
    await prisma.appSetting.upsert({ where: { key }, update: {}, create: { key, value } });
  }

  const passwordHash = await bcrypt.hash(seedPassword, 10);

  // Fake admin
  const admin = await prisma.user.upsert({
    where: { phone: '+8801000000000' },
    update: { passwordHash },
    create: { phone: '+8801000000000', name: 'Seed Admin', role: Role.ADMIN, passwordHash },
  });

  // Fake approved workers with codes M247-001…
  for (const [i, w] of fakeWorkers.entries()) {
    const n = i + 1;
    const phone = `+88010000000${String(n).padStart(2, '0')}`;
    const workerCode = `M247-${String(n).padStart(3, '0')}`;
    const user = await prisma.user.upsert({
      where: { phone },
      update: { passwordHash },
      create: { phone, name: w.name, role: Role.WORKER, passwordHash },
    });
    const skillRows = await prisma.skill.findMany({ where: { slug: { in: [...w.skills] } } });
    await prisma.worker.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        userId: user.id,
        workerCode,
        nidNumberEnc: 'SEED_FAKE_NOT_ENCRYPTED',
        nidNumberHash: fakeNidHash(n),
        nidFrontKey: 'seed/nid-front.jpg',
        nidBackKey: 'seed/nid-back.jpg',
        experienceYears: w.years,
        dailyRate: w.rate * 100,
        availability: n % 2 ? Availability.ONLINE : Availability.OFFLINE,
        status: WorkerStatus.APPROVED,
        approvedAt: new Date(),
        approvedById: admin.id,
        skills: { create: skillRows.map((s) => ({ skillId: s.id })) },
        areas: { create: wardAreas.slice(0, 3).map((a) => ({ areaId: a.id })) },
      },
    });
  }

  await prisma.counter.upsert({
    where: { name: 'worker_code' },
    update: {},
    create: { name: 'worker_code', value: fakeWorkers.length },
  });
  await prisma.counter.upsert({
    where: { name: 'booking_no' },
    update: {},
    create: { name: 'booking_no', value: 0 },
  });
  await prisma.counter.upsert({
    where: { name: 'order_no' },
    update: {},
    create: { name: 'order_no', value: 0 },
  });

  console.log(
    `Seeded ${skills.length} skills, ${wardAreas.length + 1 + unions.length} areas, 1 admin, ${fakeWorkers.length} workers.`,
  );
}

main()
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
