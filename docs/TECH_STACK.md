# মিস্ত্রী ২৪/৭ — টেক স্ট্যাক ও প্যাকেজ

> **⚠️ সিদ্ধান্ত বদল (২০২৬-১২-০৯): Docker আর Redis ব্যবহার হবে না।** এই ডকুমেন্টের কোথাও Docker, Redis, BullMQ বা ioredis লেখা থাকলে তার বদলে এটা ধরবেন:
>
> - **ডাটাবেস:** TiDB Cloud (MySQL-compatible), Prisma 7 + `@prisma/adapter-mariadb`, TLS বাধ্যতামূলক। প্রত্যেক ডেভেলপারের আলাদা ডাটাবেস: `mistri_dev_<নাম>`, টেস্টের জন্য `mistri_test`। কোড আছে `packages/db`-এ।
> - **OTP rate limit:** `otp_codes` টেবিল থেকে গুনে হিসাব (প্রতি নম্বর আর প্রতি IP)। সাধারণ API rate limit-এর জন্য `express-rate-limit`-এর memory store।
> - **SMS আর পুশ নোটিফিকেশন:** কোনো queue ছাড়া সরাসরি পাঠানো হবে, ব্যর্থ হলে কয়েকবার আবার চেষ্টা।
> - **নির্দিষ্ট সময়ের কাজ** (বকেয়ার রিমাইন্ডার): `node-cron`, API প্রসেসের ভেতরেই।
> - **ডিপ্লয়:** সার্ভারে Node + PM2 + Nginx। একাধিক API instance লাগলে তখন Redis-এর কথা আবার ভাবা হবে।

সব প্যাকেজের সর্বশেষ ভার্সন নিন। ভার্সন নম্বর হাতে লিখবেন না:

- `apps/api` আর `apps/web`: `pnpm --filter @mistri/api add <pkg>` (বা `@mistri/web`)
- `apps/mobile`: ফোল্ডারের ভেতরে `pnpm expo install <pkg>`। এতে Expo SDK-র সাথে মেলে এমন ভার্সন আসে।

## Backend — Express + MySQL (`apps/api/`)

```bash
pnpm add express cors helmet compression cookie-parser express-rate-limit pino pino-http \
  zod @prisma/client @prisma/adapter-mariadb jsonwebtoken bcryptjs \
  multer sharp @aws-sdk/client-s3 @aws-sdk/s3-request-presigner \
  socket.io expo-server-sdk bullmq ioredis dayjs nanoid \
  swagger-ui-express @asteasolutions/zod-to-openapi exceljs pdfkit

pnpm add -D prisma tsx typescript @types/node @types/express @types/cors \
  @types/cookie-parser @types/jsonwebtoken @types/multer @types/swagger-ui-express \
  @types/pdfkit vitest supertest @types/supertest pino-pretty
```

| প্যাকেজ                                          | কাজ                                                                   |
| ----------------------------------------------- | --------------------------------------------------------------------- |
| express                                         | সার্ভার আর API                                                         |
| prisma, @prisma/client, @prisma/adapter-mariadb | MySQL ORM, migration আর টাইপ-সেফ কুয়েরি (adapter-টা MySQL-এর জন্যও চলে) |
| zod                                             | রিকোয়েস্ট ভ্যালিডেশন (একই schema পরে frontend আর mobile-এ ব্যবহার হবে)   |
| jsonwebtoken                                    | access আর refresh token                                               |
| bcryptjs                                        | OTP হ্যাশ আর অ্যাডমিনের পাসওয়ার্ড হ্যাশ                                   |
| helmet, cors, express-rate-limit                | নিরাপত্তা আর OTP স্প্যাম ঠেকানো                                          |
| compression, cookie-parser                      | response gzip আর httpOnly cookie                                      |
| pino, pino-http                                 | লগ                                                                    |
| multer, sharp                                   | ছবি আপলোড আর কম্প্রেস                                                   |
| @aws-sdk/client-s3                              | ছবি/ভিডিও রাখা (Cloudflare R2 বা S3-compatible স্টোরেজ)                |
| socket.io                                       | রিয়েল-টাইম বুকিং আপডেট                                                 |
| expo-server-sdk                                 | মোবাইলে পুশ নোটিফিকেশন                                                 |
| bullmq, ioredis                                 | ব্যাকগ্রাউন্ড জব: SMS, বকেয়ার রিমাইন্ডার                                  |
| swagger-ui-express, zod-to-openapi              | API Documentation (ডেলিভারি চেকলিস্টে আছে)                             |
| exceljs, pdfkit                                 | রিপোর্ট ডাউনলোড                                                        |
| dayjs, nanoid                                   | তারিখ আর বুকিং নম্বর                                                    |
| vitest, supertest                               | টেস্ট                                                                  |

SMS OTP (SSL Wireless বা BulkSMSBD) আর বিকাশ/নগদ পেমেন্টের অফিশিয়াল npm প্যাকেজ নেই। এগুলোর REST API সরাসরি `fetch` দিয়ে কল করা হবে। SSLCommerz নিলে `sslcommerz-lts` প্যাকেজ আছে।

## Frontend — Next.js (অ্যাডমিন ড্যাশবোর্ড + পাবলিক ওয়েবসাইট + গ্রাহক/মিস্ত্রীর ওয়েব) (`apps/web/`)

```bash
pnpm add lucide-react @tanstack/react-query @tanstack/react-table axios zustand \
  react-hook-form @hookform/resolvers zod recharts sonner dayjs socket.io-client \
  clsx tailwind-merge class-variance-authority
pnpm dlx shadcn@latest init
```

| প্যাকেজ                    | কাজ                                       |
| ------------------------- | ----------------------------------------- |
| tailwindcss (আছে)         | স্টাইল                                     |
| shadcn/ui (Radix)         | বাটন, ডায়ালগ, টেবিল, ফর্ম কম্পোনেন্ট         |
| **lucide-react**          | **আইকন** (স্ক্রিনশটের আউটলাইন আইকনের স্টাইল) |
| @tanstack/react-query     | API ডাটা ফেচ আর ক্যাশ                      |
| @tanstack/react-table     | অ্যাডমিনের টেবিল (ফিল্টার, পেজিনেশন)        |
| react-hook-form, zod      | ফর্ম আর ভ্যালিডেশন                          |
| recharts                  | ড্যাশবোর্ডের চার্ট                           |
| sonner                    | টোস্ট মেসেজ                                |
| zustand                   | ছোট গ্লোবাল state                          |
| socket.io-client          | রিয়েল-টাইম আপডেট                          |
| next/font (Hind Siliguri) | বাংলা ফন্ট (আলাদা প্যাকেজ লাগে না)          |

## Mobile — Expo (গ্রাহক + মিস্ত্রী একই অ্যাপে, রোল অনুযায়ী স্ক্রিন) (`apps/mobile/`)

```bash
pnpm expo install lucide-react-native react-native-svg expo-image-picker expo-camera \
  expo-image-manipulator expo-location react-native-maps expo-notifications expo-secure-store \
  @gorhom/bottom-sheet expo-haptics @expo-google-fonts/hind-siliguri
pnpm add @tanstack/react-query axios zustand react-hook-form @hookform/resolvers zod \
  dayjs socket.io-client react-native-otp-entry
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
| react-native-otp-entry                                 | OTP ইনপুট বক্স                                                |
| @gorhom/bottom-sheet                                   | ফিল্টার আর অ্যাকশন শিট                                        |
| @expo-google-fonts/hind-siliguri                       | বাংলা ফন্ট                                                   |
| @tanstack/react-query, axios, zustand                  | API আর state                                                |
| react-hook-form, zod                                   | ফর্ম                                                         |

## শেয়ার্ড কোড (পরামর্শ)

রিপোর রুটে একটা `pnpm-workspace.yaml` রাখুন আর `packages/shared` বানান। সেখানে থাকবে zod schema, টাইপ, বুকিংয়ের status enum আর বাংলা লেবেল। backend, frontend আর mobile তিনটাই এটা ব্যবহার করবে।

## অবকাঠামো

- **ডাটাবেস:** MySQL 8+
- **Redis:** কিউ, OTP rate-limit আর cache-এর জন্য
- **ফাইল স্টোরেজ:** Cloudflare R2 বা S3
- **হোস্টিং:** VPS-এ Backend (Node + PM2 বা Docker) আর MySQL। Next.js-ও একই VPS-এ, অথবা Vercel-এ।
- **মোবাইল বিল্ড:** EAS Build দিয়ে Play Store
