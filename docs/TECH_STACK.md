# মিস্ত্রী ২৪/৭ — টেক স্ট্যাক ও প্যাকেজ

> **সিদ্ধান্ত (২০২৬-১২-০৯):** Docker আর Redis ব্যবহার হবে না। ডাটাবেস Hostinger-এর MariaDB (MySQL-compatible; ২০২৬-১২-১৫-এর আগে dev-এ TiDB Cloud ছিল)। নিচের তালিকা সেই অনুযায়ী লেখা।
>
> **সিদ্ধান্ত (২০২৬-১২-১০):** হোস্টিং Hostinger-এর web hosting ([0003](decisions/0003-hostinger-hosting.md)), তাই Socket.IO আর `node-cron` বাদ। ফাইল Cloudinary-তে ([0005](decisions/0005-cloudinary-uploads.md)), তাই `@aws-sdk/*` বাদ। পেমেন্ট ম্যানুয়াল ([0004](decisions/0004-manual-payments.md))।

সব প্যাকেজের সর্বশেষ ভার্সন নিন। ভার্সন নম্বর হাতে লিখবেন না:

- `apps/api` আর `apps/web`: `pnpm --filter @mistri/api add <pkg>` (বা `@mistri/web`)
- `apps/mobile`: ফোল্ডারের ভেতরে `pnpm expo install <pkg>`। এতে Expo SDK-র সাথে মেলে এমন ভার্সন আসে।

## Backend — Express + MariaDB/MySQL (`apps/api/`)

```bash
pnpm add \
  express cors helmet compression cookie-parser express-rate-limit pino pino-http \
  zod jose bcryptjs \
  cloudinary \
  expo-server-sdk dayjs nanoid \
  swagger-ui-express exceljs pdfkit

pnpm add -D tsx typescript @types/node @types/express @types/cors \
  @types/cookie-parser @types/multer @types/swagger-ui-express \
  @types/pdfkit vitest supertest @types/supertest pino-pretty
```

| প্যাকেজ                             | কাজ                                                                                                                                     |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| express                            | সার্ভার আর API                                                                                                                           |
| `apps/api/src/db`                  | Prisma 7 client (`createPrismaClient`): দূরের ডাটাবেসে TLS, Hostinger-এর `localhost`-এ TLS ছাড়া। schema আর migration `apps/api/prisma`-এ |
| `apps/<app>/src/contracts`         | zod schema, enum, বাংলা লেবেল। OpenAPI জেনারেটর (zod-to-openapi) শুধু api-র কপিতে                                                         |
| zod                                | রিকোয়েস্ট ভ্যালিডেশন (একই schema frontend আর mobile-এও ব্যবহার হয়)                                                                         |
| jose                               | access token (JWT) সই আর যাচাই                                                                                                          |
| bcryptjs                           | পাসওয়ার্ড হ্যাশ (সব ইউজার)                                                                                                                |
| helmet, cors, express-rate-limit   | নিরাপত্তা আর সাধারণ rate limit (memory store)। ভুল পাসওয়ার্ডের লক `users` টেবিলে                                                           |
| compression, cookie-parser         | response gzip আর httpOnly cookie                                                                                                        |
| pino, pino-http                    | লগ                                                                                                                                      |
| multer, sharp                      | ছবি আপলোড আর কম্প্রেস                                                                                                                     |
| cloudinary                         | Cloudinary-তে আপলোডের সই, Admin API দিয়ে ফাইল যাচাই আর মোছা, private ফাইলের লিংক                                                        |
| expo-server-sdk                    | মোবাইলে পুশ নোটিফিকেশন                                                                                                                   |
| swagger-ui-express, zod-to-openapi | API Documentation (ডেলিভারি চেকলিস্টে আছে)                                                                                               |
| exceljs, pdfkit                    | রিপোর্ট ডাউনলোড                                                                                                                          |
| dayjs, nanoid                      | তারিখ আর বুকিং নম্বর                                                                                                                      |
| vitest, supertest                  | টেস্ট                                                                                                                                    |

খরচের কারণে SMS OTP নেই, লগইন ফোন + পাসওয়ার্ড (`docs/decisions/0002-password-login.md`)। পেমেন্ট গেটওয়ে নেই, বিকাশ/নগদ/রকেট/ব্যাংকে ম্যানুয়াল TrxID (`docs/decisions/0004-manual-payments.md`)। পরে গেটওয়ে লাগলে SSLCommerz-এর `sslcommerz-lts` প্যাকেজ আছে।

## Frontend — Next.js (অ্যাডমিন ড্যাশবোর্ড + পাবলিক ওয়েবসাইট + গ্রাহক/মিস্ত্রীর ওয়েব) (`apps/web/`)

```bash
pnpm add lucide-react @tanstack/react-query @tanstack/react-table axios zustand \
  react-hook-form @hookform/resolvers zod recharts react-day-picker sonner dayjs \
  clsx tailwind-merge class-variance-authority
pnpm dlx shadcn@latest init
```

| প্যাকেজ                                     | কাজ                                        |
| ------------------------------------------ | ------------------------------------------ |
| tailwindcss (আছে)                          | স্টাইল                                      |
| shadcn/ui (Radix)                          | বাটন, ডায়ালগ, টেবিল, ফর্ম কম্পোনেন্ট          |
| **lucide-react**                           | **আইকন** (স্ক্রিনশটের আউটলাইন আইকনের স্টাইল)  |
| @tanstack/react-query                      | API ডাটা ফেচ আর ক্যাশ                       |
| @tanstack/react-table                      | অ্যাডমিনের টেবিল (ফিল্টার, পেজিনেশন)         |
| react-hook-form, zod                       | ফর্ম আর ভ্যালিডেশন                           |
| recharts                                   | ড্যাশবোর্ডের চার্ট (shadcn chart)             |
| react-day-picker                           | তারিখ বাছাইয়ের ক্যালেন্ডার (shadcn calendar) |
| sonner                                     | টোস্ট মেসেজ                                 |
| zustand                                    | ছোট গ্লোবাল state                           |
| next/font (Noto Sans Bengali, Anek Bangla) | বাংলা ফন্ট (আলাদা প্যাকেজ লাগে না)           |

## Mobile — Expo (গ্রাহক + মিস্ত্রী একই অ্যাপে, রোল অনুযায়ী স্ক্রিন) (`apps/mobile/`)

```bash
pnpm expo install lucide-react-native react-native-svg expo-image-picker expo-camera \
  expo-image-manipulator expo-location react-native-maps expo-notifications expo-secure-store \
  @gorhom/bottom-sheet expo-haptics @expo-google-fonts/noto-sans-bengali @expo-google-fonts/anek-bangla \
  expo-file-system expo-sharing react-native-gifted-charts expo-linear-gradient \
  @react-native-community/datetimepicker @react-native-segmented-control/segmented-control
pnpm add tslib # react-native-gifted-charts imports it without declaring it
pnpm add @tanstack/react-query axios zustand react-hook-form @hookform/resolvers zod \
  dayjs
pnpm expo install jest-expo jest @types/jest -- --save-dev
pnpm add -D @testing-library/react-native
```

| প্যাকেজ                                                 | কাজ                                                         |
| ------------------------------------------------------ | ----------------------------------------------------------- |
| expo-router (আছে)                                      | নেভিগেশন                                                    |
| **lucide-react-native + react-native-svg**             | **আইকন** (ওয়েবের সাথে একই সেট)। বিকল্প: `@expo/vector-icons` |
| expo-image (আছে)                                       | দ্রুত ছবি লোড                                                 |
| expo-image-picker, expo-camera, expo-image-manipulator | কাজের আগে-পরের ছবি, NID ছবি, ছবি ছোট করা                    |
| expo-location, react-native-maps                       | ঠিকানা আর ম্যাপে পিন                                         |
| expo-notifications                                     | পুশ নোটিফিকেশন                                               |
| expo-secure-store                                      | টোকেন নিরাপদে রাখা                                          |
| @gorhom/bottom-sheet                                   | ফিল্টার আর অ্যাকশন শিট                                        |
| @expo-google-fonts/noto-sans-bengali, anek-bangla      | বাংলা ফন্ট (লেখা আর শিরোনাম, ওয়েবের মতো)                     |
| expo-file-system, expo-sharing                         | অ্যাডমিনের Excel রিপোর্ট ফোনে সেভ বা শেয়ার করা                |
| react-native-gifted-charts, expo-linear-gradient       | অ্যাডমিন ড্যাশবোর্ডের চার্ট (react-native-svg দিয়ে আঁকে)         |
| @react-native-community/datetimepicker                 | তারিখ বাছাই (ফোনের নিজের ক্যালেন্ডার)                         |
| @react-native-segmented-control/segmented-control      | "চলমান / আগের" এর মতো ভাগ করা বাটন                          |
| @tanstack/react-query, axios, zustand                  | API আর state                                                |
| react-hook-form, zod                                   | ফর্ম                                                         |
| jest-expo, @testing-library/react-native               | টেস্ট (`pnpm --filter @mistri/mobile test`)                  |

## প্রতিটা app-এর নিজের কোড (`packages/` নেই)

- `src/contracts`: zod schema, enum, বাংলা লেবেল, `formatTaka`। আসল কপি `apps/api/src/contracts`, web আর mobile-এ তার কপি (`pnpm contracts:sync`, CI-তে `pnpm contracts:check`)। বিস্তারিত: `apps/api/src/contracts/README.md`
- `apps/api/prisma` + `apps/api/src/db`: Prisma schema, migration, seed আর `createPrismaClient`। শুধু api ব্যবহার করে। বিস্তারিত: `apps/api/prisma/README.md`

## অবকাঠামো

- **ডাটাবেস:** Hostinger-এর MariaDB (dev দূর থেকে TLS দিয়ে, production `localhost`-এ)। CI-তে MariaDB 11.4-এ migration যাচাই। সবাই মাহবুবের দেওয়া `.env`-এর ডাটাবেস ব্যবহার করেন, টেস্টের জন্য `mistri_test`
- **Rate limit:** ভুল পাসওয়ার্ডের লক DB-তে (`users.failed_login_count`, `locked_until`), বাকিগুলোর জন্য `express-rate-limit`-এর memory store। Redis নেই
- **ব্যাকগ্রাউন্ডের কাজ:** পুশ queue ছাড়া সরাসরি পাঠানো হবে, ব্যর্থ হলে কয়েকবার আবার চেষ্টা। রিমাইন্ডার Hostinger cron দিয়ে (সুরক্ষিত endpoint ডেকে)
- **রিয়েল-টাইম:** TanStack Query polling + Expo Push (Hostinger-এ WebSocket চলে না)
- **ফাইল স্টোরেজ:** Cloudinary, সই করা সরাসরি আপলোড (`docs/STORAGE.md`)
- **হোস্টিং:** Hostinger web hosting (Premium), দুটো Node.js অ্যাপ (api আর web)। production DB Hostinger MySQL (MariaDB)। Docker নেই
- **মোবাইল বিল্ড:** EAS Build দিয়ে Play Store
- **মনিটরিং (M21):** UptimeRobot (বাইরের ফ্রি সার্ভিস, কোনো package না) `/health`, `/ready` আর ওয়েবসাইট দেখে, বন্ধ হলে email। ব্যাকআপ hPanel cron-এ সাপ্তাহিক `mysqldump`। Sentry এখনো অনুমোদিত না। বিস্তারিত [OPERATIONS.md](OPERATIONS.md)
- **CI-র নিরাপত্তা (M18):** gitleaks (`gitleaks/gitleaks-action`, personal repo-তে ফ্রি) প্রতিটা PR-এ secret খোঁজে, নিয়ম `.gitleaks.toml`-এ। `pnpm audit --prod --audit-level=high` package-এর দুর্বলতা দেখে। দুটোই প্রতি সোমবারও চলে (`.github/workflows/security.yml`)। CodeQL নেই: private repo-তে GitHub Advanced Security কিনতে হয়
