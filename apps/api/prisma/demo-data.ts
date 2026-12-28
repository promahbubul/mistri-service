/**
 * Demo data for showing the product: catalog, areas, an admin, workers, customers, bookings in
 * every status, reviews, commissions, shop products and orders. Idempotent: people and products are
 * upserted; bookings and orders are added only once.
 *
 * Runs only when DEMO_DATA_DATABASE names the target database (an explicit opt-in, because the
 * people are fake and remove before launch). Passwords come from .env, never from code:
 *   DEMO_ADMIN_PASSWORD  the admin
 *   DEMO_USER_PASSWORD   every worker and customer
 * Phones follow an obvious pattern (+880130000xxxx) so they are easy to find and delete before launch.
 * Login only accepts real operator prefixes (013–019), so the unusable +88010… range of seed.ts is not
 * an option here.
 *
 *   pnpm --filter @mistri/api db:demo
 */
import bcrypt from 'bcryptjs';

import {
  buildBookingNo,
  buildOrderNo,
  calculateCommission,
  effectiveCommissionRate,
} from '../src/contracts/index.ts';
import {
  Availability,
  AreaType,
  BookingStatus,
  CommissionStatus,
  DeliveryMethod,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  ProductUnit,
  Role,
  WorkerStatus,
  createPrismaClient,
} from '../src/db/index.ts';
import { createNidCrypto, nidKeysFromEnv } from '../src/lib/nid-crypto.ts';

const env = process.env;
const databaseUrl = env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is not set (apps/api/.env)');
const dbName = decodeURIComponent(new URL(databaseUrl).pathname.slice(1));
if (env.DEMO_DATA_DATABASE !== dbName) {
  throw new Error(`Refusing: set DEMO_DATA_DATABASE=${dbName} to add demo data to this database`);
}
const adminPassword = env.DEMO_ADMIN_PASSWORD ?? '';
const userPassword = env.DEMO_USER_PASSWORD ?? '';
if (adminPassword.length < 10 || userPassword.length < 8) {
  throw new Error('Set DEMO_ADMIN_PASSWORD (10+) and DEMO_USER_PASSWORD (8+) in apps/api/.env');
}
const nid = createNidCrypto(
  nidKeysFromEnv({
    NID_ENCRYPTION_KEY: env.NID_ENCRYPTION_KEY,
    NID_HASH_KEY: env.NID_HASH_KEY,
  }),
);

const prisma = createPrismaClient({ databaseUrl, connectionLimit: 3 });

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const now = new Date();
const daysAgo = (d: number, hour = 10) => {
  const t = new Date(now.getTime() - d * DAY);
  t.setUTCHours(hour - 6, 0, 0, 0); // hour in Dhaka time
  return t;
};
const taka = (n: number) => n * 100;

const SKILLS = [
  { slug: 'electrician', nameBn: 'ইলেকট্রিশিয়ান', nameEn: 'Electrician', icon: 'zap' },
  { slug: 'plumber', nameBn: 'প্লাম্বার', nameEn: 'Plumber', icon: 'droplets' },
  { slug: 'mason', nameBn: 'রাজমিস্ত্রী', nameEn: 'Mason', icon: 'brick-wall' },
  { slug: 'painter', nameBn: 'রং মিস্ত্রী', nameEn: 'Painter', icon: 'paint-roller' },
  { slug: 'carpenter', nameBn: 'কাঠমিস্ত্রী', nameEn: 'Carpenter', icon: 'hammer' },
  { slug: 'tiles', nameBn: 'টাইলস মিস্ত্রী', nameEn: 'Tiles Fitter', icon: 'grid-3x3' },
  { slug: 'ac-fridge', nameBn: 'এসি/ফ্রিজ মেরামত', nameEn: 'AC & Fridge Repair', icon: 'snowflake' },
  { slug: 'welder', nameBn: 'ওয়েল্ডিং মিস্ত্রী', nameEn: 'Welder', icon: 'flame' },
  { slug: 'fan-motor', nameBn: 'ফ্যান ও মোটর মেরামত', nameEn: 'Fan & Motor Repair', icon: 'fan' },
  { slug: 'cctv', nameBn: 'সিসি ক্যামেরা', nameEn: 'CCTV Installer', icon: 'cctv' },
  { slug: 'tv-repair', nameBn: 'টিভি মেরামত', nameEn: 'TV Repair', icon: 'tv' },
  { slug: 'cleaning', nameBn: 'পরিষ্কার-পরিচ্ছন্নতা', nameEn: 'Cleaning', icon: 'sparkles' },
] as const;
type SkillSlug = (typeof SKILLS)[number]['slug'];

const UNIONS: [string, string][] = [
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

interface DemoWorker {
  name: string;
  skills: SkillSlug[];
  years: number;
  rate: number;
  availability: Availability;
  bio: string;
}
const WORKERS: DemoWorker[] = [
  {
    name: 'মোঃ আব্দুল করিম',
    skills: ['electrician', 'fan-motor'],
    years: 12,
    rate: 900,
    availability: Availability.ONLINE,
    bio: 'বাড়ির ওয়্যারিং, সুইচবোর্ড, ফ্যান আর মোটরের কাজ করি। ১২ বছরের অভিজ্ঞতা।',
  },
  {
    name: 'রফিকুল ইসলাম',
    skills: ['plumber'],
    years: 7,
    rate: 750,
    availability: Availability.ONLINE,
    bio: 'পানির লাইন, ট্যাপ, কমোড আর পানির পাম্পের কাজ। দ্রুত আর পরিষ্কার কাজ।',
  },
  {
    name: 'সোহেল রানা',
    skills: ['painter'],
    years: 5,
    rate: 700,
    availability: Availability.BUSY,
    bio: 'ঘরের ভেতর-বাইরে রং, ওয়াল পুটি আর ডিস্টেম্পার।',
  },
  {
    name: 'জাহিদ হাসান',
    skills: ['carpenter'],
    years: 9,
    rate: 850,
    availability: Availability.ONLINE,
    bio: 'দরজা, জানালা, খাট-আলমারি বানানো আর মেরামত।',
  },
  {
    name: 'মিজানুর রহমান',
    skills: ['ac-fridge', 'electrician'],
    years: 6,
    rate: 1000,
    availability: Availability.ONLINE,
    bio: 'এসি সার্ভিসিং, গ্যাস রিফিল আর ফ্রিজ মেরামত।',
  },
  {
    name: 'আলমগীর হোসেন',
    skills: ['mason', 'tiles'],
    years: 15,
    rate: 950,
    availability: Availability.OFFLINE,
    bio: 'ইটের গাঁথুনি, প্লাস্টার, ছাদ ঢালাই আর টাইলসের কাজ।',
  },
  {
    name: 'শফিকুল আলম',
    skills: ['tiles'],
    years: 8,
    rate: 900,
    availability: Availability.ONLINE,
    bio: 'ফ্লোর আর বাথরুমের টাইলস, মার্বেল বসানো।',
  },
  {
    name: 'নূর মোহাম্মদ',
    skills: ['welder'],
    years: 10,
    rate: 900,
    availability: Availability.ONLINE,
    bio: 'গ্রিল, গেট, সিঁড়ির রেলিং বানানো আর ঝালাই।',
  },
  {
    name: 'তানভীর আহমেদ',
    skills: ['cctv', 'electrician'],
    years: 4,
    rate: 1100,
    availability: Availability.ONLINE,
    bio: 'সিসি ক্যামেরা বসানো, ডিভিআর সেটআপ আর মোবাইলে দেখার ব্যবস্থা।',
  },
  {
    name: 'হাবিবুর রহমান',
    skills: ['tv-repair', 'fan-motor'],
    years: 11,
    rate: 650,
    availability: Availability.ON_LEAVE,
    bio: 'এলইডি টিভি, রিমোট, ফ্যান আর ছোট মোটর মেরামত।',
  },
  {
    name: 'মাসুদ রানা',
    skills: ['plumber', 'mason'],
    years: 6,
    rate: 750,
    availability: Availability.ONLINE,
    bio: 'পানির ট্যাংক, সেপটিক ট্যাংক আর বাথরুমের কাজ।',
  },
  {
    name: 'রহিমা খাতুন',
    skills: ['cleaning'],
    years: 3,
    rate: 600,
    availability: Availability.ONLINE,
    bio: 'ঘর, অফিস আর নতুন বাসা ওঠার আগে পুরো পরিষ্কার।',
  },
];
const PENDING_WORKERS: DemoWorker[] = [
  {
    name: 'আরিফুল হক',
    skills: ['electrician'],
    years: 2,
    rate: 600,
    availability: Availability.OFFLINE,
    bio: 'নতুন শুরু করেছি, বাড়ির ছোট বৈদ্যুতিক কাজ পারি।',
  },
  {
    name: 'কামরুল হাসান',
    skills: ['painter', 'carpenter'],
    years: 3,
    rate: 650,
    availability: Availability.OFFLINE,
    bio: 'রং আর ছোটখাটো কাঠের কাজ।',
  },
];
const CUSTOMERS = [
  'নাসরিন আক্তার',
  'মোঃ রাশেদুল ইসলাম',
  'ফারহানা ইয়াসমিন',
  'সাইফুল ইসলাম',
  'শাহনাজ পারভীন',
  'মোঃ জসিম উদ্দিন',
  'তাসলিমা বেগম',
  'আনিসুর রহমান',
];

const PRODUCTS: {
  nameBn: string;
  description: string;
  price: number;
  unit: ProductUnit;
  stock: number;
  skills: SkillSlug[];
}[] = [
  {
    nameBn: 'বিআরবি ক্যাবল ১.৫ আরএম',
    description: 'ঘরের ওয়্যারিংয়ের তার, প্রতি মিটার।',
    price: 38,
    unit: ProductUnit.METER,
    stock: 500,
    skills: ['electrician'],
  },
  {
    nameBn: 'সুইচ সকেট (২ পিন)',
    description: 'ওয়ালটন, সাদা রং।',
    price: 120,
    unit: ProductUnit.PIECE,
    stock: 80,
    skills: ['electrician'],
  },
  {
    nameBn: 'এলইডি বাল্ব ১২ ওয়াট',
    description: 'সাদা আলো, ২ বছরের ওয়ারেন্টি।',
    price: 190,
    unit: ProductUnit.PIECE,
    stock: 120,
    skills: ['electrician'],
  },
  {
    nameBn: 'সিলিং ফ্যান ক্যাপাসিটর',
    description: '২.৫ মাইক্রোফ্যারাড, সব ফ্যানে চলে।',
    price: 90,
    unit: ProductUnit.PIECE,
    stock: 60,
    skills: ['fan-motor', 'electrician'],
  },
  {
    nameBn: 'পিভিসি পাইপ ¾ ইঞ্চি',
    description: 'আরএফএল, প্রতি ফুট।',
    price: 28,
    unit: ProductUnit.FOOT,
    stock: 400,
    skills: ['plumber'],
  },
  {
    nameBn: 'পানির ট্যাপ (স্টিল)',
    description: 'বাথরুম আর রান্নাঘরের জন্য।',
    price: 450,
    unit: ProductUnit.PIECE,
    stock: 40,
    skills: ['plumber'],
  },
  {
    nameBn: 'সিমেন্ট (৫০ কেজি)',
    description: 'শাহ সিমেন্ট, প্রতি বস্তা।',
    price: 560,
    unit: ProductUnit.BAG,
    stock: 200,
    skills: ['mason', 'tiles'],
  },
  {
    nameBn: 'প্লাস্টিক পেইন্ট (৪ লিটার)',
    description: 'বার্জার, ঘরের ভেতরের দেয়ালের জন্য।',
    price: 1850,
    unit: ProductUnit.SET,
    stock: 30,
    skills: ['painter'],
  },
  {
    nameBn: 'ওয়াল পুটি',
    description: 'প্রতি কেজি।',
    price: 65,
    unit: ProductUnit.KG,
    stock: 300,
    skills: ['painter'],
  },
  {
    nameBn: 'টাইলস আঠা',
    description: 'প্রতি কেজি, ফ্লোর আর দেয়ালের টাইলসে।',
    price: 45,
    unit: ProductUnit.KG,
    stock: 250,
    skills: ['tiles'],
  },
];

async function upsertUser(phone: string, name: string, role: Role, passwordHash: string) {
  return prisma.user.upsert({
    where: { phone },
    update: { name, role, passwordHash },
    create: { phone, name, role, passwordHash },
  });
}

async function main() {
  // ── Catalog and areas ──
  for (const [i, s] of SKILLS.entries()) {
    await prisma.skill.upsert({
      where: { slug: s.slug },
      update: { nameBn: s.nameBn, nameEn: s.nameEn, icon: s.icon, sortOrder: i, isActive: true },
      create: { ...s, sortOrder: i },
    });
  }
  const skillBySlug = new Map((await prisma.skill.findMany()).map((s) => [s.slug, s]));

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
  for (const [nameBn, nameEn] of UNIONS) {
    const exists = await prisma.area.findFirst({ where: { parentId: null, nameBn } });
    if (!exists) await prisma.area.create({ data: { nameBn, nameEn, type: AreaType.UNION } });
  }
  const wards = await prisma.area.findMany({
    where: { parentId: pourashava.id },
    orderBy: { id: 'asc' },
  });
  const unions = await prisma.area.findMany({
    where: { type: AreaType.UNION },
    orderBy: { id: 'asc' },
  });
  const serviceAreas = [...wards, ...unions];

  // ── Settings ──
  const settings: Record<string, Prisma.InputJsonValue> = {
    default_commission_rate_bps: 1000,
    commission_due_limit_poisha: 500_000,
    commission_due_max_days: 30,
    shop_delivery_fee: 5_000,
  };
  for (const [key, value] of Object.entries(settings)) {
    await prisma.appSetting.upsert({ where: { key }, update: {}, create: { key, value } });
  }

  // ── People ──
  const adminHash = await bcrypt.hash(adminPassword, 10);
  const userHash = await bcrypt.hash(userPassword, 10);
  const admin = await upsertUser('+8801300000000', 'মিস্ত্রী ২৪/৭ অ্যাডমিন', Role.ADMIN, adminHash);

  const workerRows: { id: string; userId: string; skills: SkillSlug[]; name: string }[] = [];
  const allWorkers = [...WORKERS, ...PENDING_WORKERS];
  for (const [i, w] of allWorkers.entries()) {
    const n = i + 1;
    const approved = i < WORKERS.length;
    const phone = `+88013000001${String(n).padStart(2, '0')}`;
    const user = await upsertUser(phone, w.name, Role.WORKER, userHash);
    const nidNumber = `19900000000${String(n).padStart(6, '0')}`;
    const data = {
      bio: w.bio,
      experienceYears: w.years,
      dailyRate: taka(w.rate),
      availability: approved ? w.availability : Availability.OFFLINE,
      status: approved ? WorkerStatus.APPROVED : WorkerStatus.PENDING_VERIFICATION,
      workerCode: approved ? `M247-${String(n).padStart(3, '0')}` : null,
      approvedAt: approved ? daysAgo(60 - i) : null,
      approvedById: approved ? admin.id : null,
    };
    const worker = await prisma.worker.upsert({
      where: { userId: user.id },
      update: data,
      create: {
        ...data,
        userId: user.id,
        nidNumberEnc: nid.encrypt(nidNumber),
        nidNumberHash: nid.hash(nidNumber),
        nidFrontKey: `demo/nid/${n}-front.jpg`,
        nidBackKey: `demo/nid/${n}-back.jpg`,
      },
    });
    await prisma.workerSkill.deleteMany({ where: { workerId: worker.id } });
    await prisma.workerSkill.createMany({
      data: w.skills.map((slug) => ({ workerId: worker.id, skillId: skillBySlug.get(slug)!.id })),
    });
    await prisma.workerArea.deleteMany({ where: { workerId: worker.id } });
    const areas = [0, 1, 2, 3].map((k) => serviceAreas[(i * 2 + k) % serviceAreas.length]!);
    await prisma.workerArea.createMany({
      data: areas.map((a) => ({ workerId: worker.id, areaId: a.id })),
      skipDuplicates: true,
    });
    if (approved)
      workerRows.push({ id: worker.id, userId: user.id, skills: w.skills, name: w.name });
  }
  await prisma.counter.upsert({
    where: { name: 'worker_code' },
    update: { value: WORKERS.length },
    create: { name: 'worker_code', value: WORKERS.length },
  });

  const customers = [];
  for (const [i, name] of CUSTOMERS.entries()) {
    customers.push(
      await upsertUser(
        `+88013000002${String(i + 1).padStart(2, '0')}`,
        name,
        Role.CUSTOMER,
        userHash,
      ),
    );
  }

  // ── Shop products ──
  const products = [];
  // Every demo product is ours (the migration makes our store), bought at about 80% of its price.
  const { id: ownStoreId } = await prisma.store.findFirstOrThrow({ where: { isOwn: true } });
  for (const [i, p] of PRODUCTS.entries()) {
    const existing = await prisma.product.findFirst({ where: { nameBn: p.nameBn } });
    const data = {
      nameBn: p.nameBn,
      description: p.description,
      price: taka(p.price),
      costPrice: Math.round(taka(p.price) * 0.8),
      storeId: ownStoreId,
      unit: p.unit,
      stock: p.stock,
      sortOrder: i,
      isActive: true,
    };
    const product = existing
      ? await prisma.product.update({ where: { id: existing.id }, data })
      : await prisma.product.create({ data });
    await prisma.productSkill.deleteMany({ where: { productId: product.id } });
    await prisma.productSkill.createMany({
      data: p.skills.map((slug) => ({ productId: product.id, skillId: skillBySlug.get(slug)!.id })),
    });
    products.push(product);
  }

  // ── Bookings, reviews, commissions (once) ──
  if ((await prisma.booking.count()) === 0) {
    await createBookings({ adminId: admin.id, customers, workerRows, skillBySlug, serviceAreas });
  }
  if ((await prisma.order.count()) === 0) {
    await createOrders({ adminId: admin.id, customers, products, areas: wards });
  }

  const counts = {
    skills: await prisma.skill.count(),
    areas: await prisma.area.count(),
    workers: await prisma.worker.count(),
    customers: await prisma.user.count({ where: { role: Role.CUSTOMER } }),
    bookings: await prisma.booking.count(),
    reviews: await prisma.review.count(),
    products: await prisma.product.count(),
    orders: await prisma.order.count(),
  };
  process.stdout.write(`Demo data ready: ${JSON.stringify(counts)}\n`);
}

type SkillRow = { id: number; slug: string; commissionRateBps: number | null };

async function createBookings(ctx: {
  adminId: string;
  customers: { id: string }[];
  workerRows: { id: string; userId: string; skills: SkillSlug[]; name: string }[];
  skillBySlug: Map<string, SkillRow>;
  serviceAreas: { id: number; nameBn: string }[];
}) {
  const { adminId, customers, workerRows, skillBySlug, serviceAreas } = ctx;
  const ORDER: BookingStatus[] = [
    BookingStatus.PENDING,
    BookingStatus.ASSIGNED,
    BookingStatus.ACCEPTED,
    BookingStatus.IN_PROGRESS,
    BookingStatus.COMPLETED,
    BookingStatus.CONFIRMED,
  ];
  const jobs: {
    status: BookingStatus;
    worker: number;
    customer: number;
    day: number;
    amount: number;
    text: string;
    rating?: number;
    comment?: string;
  }[] = [
    {
      status: BookingStatus.CONFIRMED,
      worker: 0,
      customer: 0,
      day: 28,
      amount: 1500,
      text: 'রান্নাঘরের সুইচবোর্ড পুড়ে গেছে, নতুন বসাতে হবে।',
      rating: 5,
      comment: 'খুব দ্রুত আর সুন্দর কাজ করেছেন। ধন্যবাদ।',
    },
    {
      status: BookingStatus.CONFIRMED,
      worker: 1,
      customer: 1,
      day: 25,
      amount: 1200,
      text: 'বাথরুমের ট্যাপ থেকে পানি পড়ছে।',
      rating: 4,
      comment: 'কাজ ভালো, একটু দেরিতে এসেছিলেন।',
    },
    {
      status: BookingStatus.CONFIRMED,
      worker: 3,
      customer: 2,
      day: 22,
      amount: 4500,
      text: 'শোবার ঘরের দরজার কব্জা ভেঙে গেছে, দরজা ঠিক করতে হবে।',
      rating: 5,
      comment: 'দরজা একদম নতুনের মতো হয়েছে।',
    },
    {
      status: BookingStatus.CONFIRMED,
      worker: 4,
      customer: 3,
      day: 20,
      amount: 2500,
      text: 'এসি ঠান্ডা হচ্ছে না, সার্ভিসিং দরকার।',
      rating: 5,
      comment: 'এসি এখন আগের মতো ঠান্ডা। ভালো ব্যবহার।',
    },
    {
      status: BookingStatus.CONFIRMED,
      worker: 6,
      customer: 4,
      day: 18,
      amount: 9000,
      text: 'বাথরুমের ফ্লোরে নতুন টাইলস বসাতে হবে।',
      rating: 4,
      comment: 'টাইলস সুন্দর বসিয়েছেন।',
    },
    {
      status: BookingStatus.CONFIRMED,
      worker: 7,
      customer: 5,
      day: 15,
      amount: 6500,
      text: 'বারান্দার গ্রিল বানাতে হবে।',
      rating: 5,
      comment: 'মজবুত আর সুন্দর গ্রিল।',
    },
    {
      status: BookingStatus.CONFIRMED,
      worker: 8,
      customer: 6,
      day: 12,
      amount: 7000,
      text: 'দোকানে ৪টা সিসি ক্যামেরা বসাতে হবে।',
      rating: 5,
      comment: 'মোবাইলেও দেখা যাচ্ছে, খুব খুশি।',
    },
    {
      status: BookingStatus.CONFIRMED,
      worker: 0,
      customer: 7,
      day: 9,
      amount: 800,
      text: 'সিলিং ফ্যান ঘুরছে না।',
      rating: 4,
    },
    {
      status: BookingStatus.COMPLETED,
      worker: 10,
      customer: 0,
      day: 3,
      amount: 3000,
      text: 'পানির ট্যাংকের লাইন লিক করছে।',
    },
    {
      status: BookingStatus.COMPLETED,
      worker: 11,
      customer: 2,
      day: 2,
      amount: 2000,
      text: 'নতুন বাসায় ওঠার আগে পুরো বাসা পরিষ্কার।',
    },
    {
      status: BookingStatus.IN_PROGRESS,
      worker: 2,
      customer: 1,
      day: 0,
      amount: 0,
      text: 'দুইটা ঘরের দেয়ালে রং করতে হবে।',
    },
    {
      status: BookingStatus.ACCEPTED,
      worker: 1,
      customer: 3,
      day: -1,
      amount: 0,
      text: 'কমোডের ফ্ল্যাশ কাজ করছে না।',
    },
    {
      status: BookingStatus.ACCEPTED,
      worker: 4,
      customer: 5,
      day: -2,
      amount: 0,
      text: 'ফ্রিজে বরফ জমছে না।',
    },
    {
      status: BookingStatus.ASSIGNED,
      worker: 3,
      customer: 4,
      day: -2,
      amount: 0,
      text: 'রান্নাঘরের কেবিনেট বানাতে হবে।',
    },
    {
      status: BookingStatus.ASSIGNED,
      worker: 7,
      customer: 6,
      day: -3,
      amount: 0,
      text: 'মেইন গেটের ঝালাই খুলে গেছে।',
    },
    {
      status: BookingStatus.PENDING,
      worker: 0,
      customer: 7,
      day: -1,
      amount: 0,
      text: 'পুরো বাড়ির ওয়্যারিং চেক করাতে চাই।',
    },
    {
      status: BookingStatus.PENDING,
      worker: 5,
      customer: 0,
      day: -3,
      amount: 0,
      text: 'ছাদের ফাটল মেরামত করতে হবে।',
    },
    {
      status: BookingStatus.PENDING,
      worker: 8,
      customer: 1,
      day: -4,
      amount: 0,
      text: 'বাসার গেটে একটা সিসি ক্যামেরা বসাতে চাই।',
    },
    {
      status: BookingStatus.CANCELLED,
      worker: 1,
      customer: 2,
      day: 6,
      amount: 0,
      text: 'রান্নাঘরের সিঙ্কের পাইপ বদলাতে হবে।',
    },
  ];

  const ratingSums = new Map<string, { sum: number; count: number }>();
  let seq = 0;
  for (const job of jobs) {
    seq += 1;
    const w = workerRows[job.worker]!;
    const customer = customers[job.customer]!;
    const skill = skillBySlug.get(w.skills[0]!)!;
    const area = serviceAreas[(job.worker * 2) % serviceAreas.length]!;
    const scheduledAt = daysAgo(job.day, 10 + (seq % 6));
    const createdAt = new Date(scheduledAt.getTime() - 2 * DAY);
    const cancelled = job.status === BookingStatus.CANCELLED;
    const reached = cancelled ? 1 : ORDER.indexOf(job.status);
    const at = (step: number) => new Date(createdAt.getTime() + step * 3 * HOUR);
    const stepTime = (step: number) =>
      step >= 3 ? new Date(scheduledAt.getTime() + (step - 3) * 2 * HOUR) : at(step);

    const booking = await prisma.booking.create({
      data: {
        bookingNo: buildBookingNo(seq, createdAt),
        customerId: customer.id,
        requestedWorkerId: w.id,
        workerId: reached >= 1 && !cancelled ? w.id : null,
        skillId: skill.id,
        areaId: area.id,
        address: `${area.nameBn}, ফুলবাড়ীয়া`,
        description: job.text,
        scheduledAt,
        status: job.status,
        finalAmount: reached >= 4 ? taka(job.amount) : null,
        assignedAt: reached >= 1 && !cancelled ? stepTime(1) : null,
        acceptedAt: reached >= 2 ? stepTime(2) : null,
        startedAt: reached >= 3 ? stepTime(3) : null,
        completedAt: reached >= 4 ? stepTime(4) : null,
        confirmedAt: reached >= 5 ? stepTime(5) : null,
        cancelledAt: cancelled ? at(1) : null,
        cancelledById: cancelled ? customer.id : null,
        cancelledReason: cancelled ? 'অন্য সময়ে করাব' : null,
        createdAt,
      },
    });

    const logs: Prisma.BookingStatusLogCreateManyInput[] = [
      {
        bookingId: booking.id,
        fromStatus: null,
        toStatus: BookingStatus.PENDING,
        changedById: customer.id,
        createdAt,
      },
    ];
    if (cancelled) {
      logs.push({
        bookingId: booking.id,
        fromStatus: BookingStatus.PENDING,
        toStatus: BookingStatus.CANCELLED,
        changedById: customer.id,
        note: 'অন্য সময়ে করাব',
        createdAt: at(1),
      });
    } else {
      const actor = [customer.id, adminId, w.userId, w.userId, w.userId, customer.id];
      for (let s = 1; s <= reached; s++) {
        logs.push({
          bookingId: booking.id,
          fromStatus: ORDER[s - 1]!,
          toStatus: ORDER[s]!,
          changedById: actor[s]!,
          createdAt: stepTime(s),
        });
      }
    }
    await prisma.bookingStatusLog.createMany({ data: logs });

    if (job.status === BookingStatus.CONFIRMED) {
      const paidAt = stepTime(5);
      await prisma.payment.create({
        data: {
          bookingId: booking.id,
          amount: taka(job.amount),
          method: PaymentMethod.CASH,
          status: PaymentStatus.PAID,
          paidAt,
          recordedById: customer.id,
          createdAt: paidAt,
        },
      });
      const rateBps = effectiveCommissionRate(skill.commissionRateBps, 1000);
      await prisma.commission.create({
        data: {
          bookingId: booking.id,
          workerId: w.id,
          rateBps,
          baseAmount: taka(job.amount),
          amount: calculateCommission(taka(job.amount), rateBps),
          status: job.day > 16 ? CommissionStatus.PAID : CommissionStatus.DUE,
          createdAt: paidAt,
        },
      });
      await prisma.worker.update({ where: { id: w.id }, data: { totalJobs: { increment: 1 } } });
      if (job.rating) {
        await prisma.review.create({
          data: {
            bookingId: booking.id,
            customerId: customer.id,
            workerId: w.id,
            rating: job.rating,
            comment: job.comment ?? null,
            createdAt: new Date(paidAt.getTime() + HOUR),
          },
        });
        const r = ratingSums.get(w.id) ?? { sum: 0, count: 0 };
        ratingSums.set(w.id, { sum: r.sum + job.rating, count: r.count + 1 });
      }
    }
  }
  for (const [workerId, { sum, count }] of ratingSums) {
    await prisma.worker.update({
      where: { id: workerId },
      data: { avgRating: new Prisma.Decimal((sum / count).toFixed(2)), ratingCount: count },
    });
  }
  await prisma.counter.upsert({
    where: { name: 'booking_no' },
    update: { value: seq },
    create: { name: 'booking_no', value: seq },
  });
}

async function createOrders(ctx: {
  adminId: string;
  customers: { id: string; phone: string }[];
  products: {
    id: string;
    nameBn: string;
    price: number;
    costPrice: number | null;
    storeId: number;
  }[];
  areas: { id: number; nameBn: string }[];
}) {
  const { adminId, customers, products, areas } = ctx;
  const plan: {
    status: OrderStatus;
    customer: number;
    items: [number, number][];
    day: number;
    delivery: boolean;
  }[] = [
    {
      status: OrderStatus.DELIVERED,
      customer: 0,
      items: [
        [0, 20],
        [1, 4],
      ],
      day: 10,
      delivery: true,
    },
    { status: OrderStatus.CONFIRMED, customer: 3, items: [[6, 5]], day: 2, delivery: true },
    {
      status: OrderStatus.PLACED,
      customer: 5,
      items: [
        [7, 1],
        [8, 5],
      ],
      day: 0,
      delivery: false,
    },
  ];
  let seq = 0;
  for (const o of plan) {
    seq += 1;
    const createdAt = daysAgo(o.day, 11);
    const lines = o.items.map(([p, qty]) => {
      const product = products[p]!;
      return {
        productId: product.id,
        storeId: product.storeId,
        nameBn: product.nameBn,
        unitPrice: product.price,
        unitCost: product.costPrice,
        quantity: qty,
        lineTotal: product.price * qty,
      };
    });
    const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
    const deliveryFee = o.delivery ? 5_000 : 0;
    const customer = customers[o.customer]!;
    const area = areas[o.customer % areas.length]!;
    const delivered = o.status === OrderStatus.DELIVERED;
    const confirmed = o.status !== OrderStatus.PLACED;
    const order = await prisma.order.create({
      data: {
        orderNo: buildOrderNo(seq, createdAt),
        buyerId: customer.id,
        status: o.status,
        deliveryMethod: o.delivery ? DeliveryMethod.HOME_DELIVERY : DeliveryMethod.PICKUP,
        address: o.delivery ? `${area.nameBn}, ফুলবাড়ীয়া` : null,
        areaId: o.delivery ? area.id : null,
        phone: customer.phone,
        subtotal,
        deliveryFee,
        total: subtotal + deliveryFee,
        paymentMethod: PaymentMethod.CASH,
        paymentStatus: delivered ? PaymentStatus.PAID : PaymentStatus.PENDING,
        paymentVerifiedById: delivered ? adminId : null,
        paymentVerifiedAt: delivered ? new Date(createdAt.getTime() + DAY) : null,
        confirmedAt: confirmed ? new Date(createdAt.getTime() + 2 * HOUR) : null,
        deliveredAt: delivered ? new Date(createdAt.getTime() + DAY) : null,
        createdAt,
        items: { create: lines },
      },
    });
    const logs: Prisma.OrderStatusLogCreateManyInput[] = [
      {
        orderId: order.id,
        fromStatus: null,
        toStatus: OrderStatus.PLACED,
        changedById: customer.id,
        createdAt,
      },
    ];
    if (confirmed)
      logs.push({
        orderId: order.id,
        fromStatus: OrderStatus.PLACED,
        toStatus: OrderStatus.CONFIRMED,
        changedById: adminId,
        createdAt: new Date(createdAt.getTime() + 2 * HOUR),
      });
    if (delivered) {
      logs.push({
        orderId: order.id,
        fromStatus: OrderStatus.CONFIRMED,
        toStatus: OrderStatus.OUT_FOR_DELIVERY,
        changedById: adminId,
        createdAt: new Date(createdAt.getTime() + 6 * HOUR),
      });
      logs.push({
        orderId: order.id,
        fromStatus: OrderStatus.OUT_FOR_DELIVERY,
        toStatus: OrderStatus.DELIVERED,
        changedById: adminId,
        createdAt: new Date(createdAt.getTime() + DAY),
      });
    }
    await prisma.orderStatusLog.createMany({ data: logs });
  }
  await prisma.counter.upsert({
    where: { name: 'order_no' },
    update: { value: seq },
    create: { name: 'order_no', value: seq },
  });
}

main()
  .catch((err: unknown) => {
    process.stderr.write(`${err instanceof Error ? (err.stack ?? err.message) : String(err)}\n`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
