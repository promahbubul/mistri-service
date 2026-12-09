# মিস্ত্রী ২৪/৭ — টেক স্ট্যাক ও প্যাকেজ

> **সিদ্ধান্ত (২০২৬-১২-০৯):** Docker আর Redis ব্যবহার হবে না। ডাটাবেস TiDB Cloud (MySQL-compatible)। ব্যাকগ্রাউন্ডের কাজ চলবে API প্রসেসের ভেতরেই (`node-cron`)। নিচের তালিকা সেই অনুযায়ী লেখা।

সব প্যাকেজের সর্বশেষ ভার্সন নিন। ভার্সন নম্বর হাতে লিখবেন না:

- `apps/api` আর `apps/web`: `pnpm --filter @mistri/api add <pkg>` (বা `@mistri/web`)
- `apps/mobile`: ফোল্ডারের ভেতরে `pnpm expo install <pkg>`। এতে Expo SDK-র সাথে মেলে এমন ভার্সন আসে।

## Backend — Express + TiDB/MySQL (`apps/api/`)

```bash
pnpm add @mistri/db@workspace:* @mistri/shared@workspace:* \
  express cors helmet compression cookie-parser express-rate-limit pino pino-http \
  zod jose bcryptjs node-cron \
  multer sharp @aws-sdk/client-s3 @aws-sdk/s3-request-presigner \
  socket.io expo-server-sdk dayjs nanoid \
  swagger-ui-express exceljs pdfkit

pnpm add -D tsx typescript @types/node @types/express @types/cors \
  @types/cookie-parser @types/multer @types/swagger-ui-express \
  @types/pdfkit vitest supertest @types/supertest pino-pretty
```

| প্যাকেজ                             | কাজ                                                                                            |
| ---------------------------------- | ---------------------------------------------------------------------------------------------- |
| express                            | সার্ভার আর API                                                                                  |
| @mistri/db (workspace)             | Prisma 7 client আর TiDB-তে TLS সংযোগ (`createPrismaClient`)। Prisma আর adapter এই প্যাকেজেই আছে |
| @mistri/shared (workspace)         | zod schema, enum, বাংলা লেবেল, OpenAPI জেনারেটর (zod-to-openapi এখানেই আছে)                    |
| zod                                | রিকোয়েস্ট ভ্যালিডেশন (একই schema frontend আর mobile-এও ব্যবহার হয়)                                |
| jose                               | access token (JWT) সই আর যাচাই                                                                 |
| bcryptjs                           | OTP হ্যাশ আর অ্যাডমিনের পাসওয়ার্ড হ্যাশ                                                            |
| node-cron                          | নির্দিষ্ট সময়ের কাজ (বকেয়ার রিমাইন্ডার), API প্রসেসের ভেতরে                                        |
| helmet, cors, express-rate-limit   | নিরাপত্তা আর সাধারণ rate limit (memory store)। OTP-র সীমা `otp_codes` টেবিল থেকে                |
| compression, cookie-parser         | response gzip আর httpOnly cookie                                                               |
| pino, pino-http                    | লগ                                                                                             |
| multer, sharp                      | ছবি আপলোড আর কম্প্রেস                                                                            |
| @aws-sdk/client-s3                 | ছবি/ভিডিও রাখা (Cloudflare R2 বা S3-compatible স্টোরেজ)                                         |
| socket.io                          | রিয়েল-টাইম বুকিং আপডেট                                                                          |
| expo-server-sdk                    | মোবাইলে পুশ নোটিফিকেশন                                                                          |
| swagger-ui-express, zod-to-openapi | API Documentation (ডেলিভারি চেকলিস্টে আছে)                                                      |
| exceljs, pdfkit                    | রিপোর্ট ডাউনলোড                                                                                 |
| dayjs, nanoid                      | তারিখ আর বুকিং নম্বর                                                                             |
| vitest, supertest                  | টেস্ট                                                                                           |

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

## শেয়ার্ড কোড (`packages/`)

- `@mistri/shared`: zod schema, enum, বাংলা লেবেল, `formatTaka`, OpenAPI জেনারেটর। api, web আর mobile তিনটাই এখান থেকে নেবে। বিস্তারিত: `packages/shared/README.md`
- `@mistri/db`: Prisma schema, migration, seed আর `createPrismaClient`। শুধু api ব্যবহার করবে। বিস্তারিত: `packages/db/README.md`

## অবকাঠামো

- **ডাটাবেস:** TiDB Cloud (MySQL-compatible), TLS বাধ্যতামূলক। প্রত্যেক ডেভেলপারের আলাদা ডাটাবেস `mistri_dev_<নাম>`, টেস্টের জন্য `mistri_test`
- **Rate limit:** OTP-র জন্য DB (`otp_codes` টেবিল থেকে গোনা), বাকিগুলোর জন্য `express-rate-limit`-এর memory store। Redis নেই
- **ব্যাকগ্রাউন্ডের কাজ:** SMS আর পুশ queue ছাড়া সরাসরি পাঠানো হবে, ব্যর্থ হলে কয়েকবার আবার চেষ্টা। রিমাইন্ডার `node-cron` দিয়ে
- **ফাইল স্টোরেজ:** Cloudflare R2 (S3-compatible)
- **হোস্টিং:** একটা VPS-এ Node + PM2 + Nginx (api আর web)। Docker নেই। একাধিক API instance লাগলে তখন Redis-এর কথা আবার ভাবা হবে
- **মোবাইল বিল্ড:** EAS Build দিয়ে Play Store
