# আর্কিটেকচার

> ফোল্ডারের পুরো গাছ আর সিস্টেমের ছবি: [IMPLEMENTATION_PLAN §৩](IMPLEMENTATION_PLAN.md#৩-চূড়ান্ত-কাঠামো)। প্রোডাক্ট কী করে: [PROJECT_STORY.md](PROJECT_STORY.md)। এই পাতায় আছে অংশগুলো কীভাবে একসাথে কাজ করে, আর কোন নিয়ম কোথায় লেখা।

## ১. অংশগুলো

| অংশ                    | কী                                                               | মালিক | কোথায় চলে                                           |
| ---------------------- | ---------------------------------------------------------------- | ----- | --------------------------------------------------- |
| `apps/api`             | Express 5 REST API, `/api/v1`                                    | শিহাব | Hostinger, `api.mistri24seven.com`                  |
| `apps/web`             | Next.js: পাবলিক সাইট, অ্যাডমিন প্যানেল, গ্রাহক আর মিস্ত্রীর ওয়েব অ্যাপ | সাকিব | Hostinger, `mistri24seven.com`                      |
| `apps/mobile`          | Expo: গ্রাহক আর মিস্ত্রী একই অ্যাপে, রোল দেখে আলাদা tab              | সাকিব | Play Store (EAS Build)                              |
| `apps/api/prisma`      | Prisma schema, migration, seed, `createPrismaClient`             | মাহবুব | শুধু API আর CLI ব্যবহার করে                            |
| `apps/*/src/contracts` | zod schema, enum, বাংলা লেবেল, নিয়মের function, OpenAPI          | মাহবুব | api, web আর mobile তিনটাই import করে (`dist/` থেকে) |

বাইরের সেবা: ডাটাবেস (Hostinger-এর MariaDB, dev আর production দুটোতেই; CI-তে MariaDB), Cloudinary (ছবি), Expo Push (নোটিফিকেশন)। কোনো Docker, Redis, Socket.IO বা SMS নেই ([0002](decisions/0002-password-login.md), [0003](decisions/0003-hostinger-hosting.md))।

## ২. মূল নিয়ম: contract আগে, তারপর কোড

প্রতিটা ফিচারের contract আগে লেখা হয় `apps/*/src/contracts`-এ: request আর response-এর zod schema, অবস্থা বদলের টেবিল, error code আর বাংলা লেখা। তারপর শিহাব API আর সাকিব UI বানান একই schema দিয়ে।

- API ভুল ডাটা নেয় না, কারণ `validate()` একই schema দিয়ে যাচাই করে।
- UI-র form একই schema দিয়ে যাচাই করে, তাই error message দুই জায়গায় এক।
- টাইপ একটাই জায়গা থেকে আসে, তাই API-র উত্তর বদলালে web আর mobile-এ typecheck ভাঙে।
- প্রতিটা ফাইলের শুরুতে **"NOT checked here"** অংশ আছে: যে নিয়ম schema দিয়ে দেখা যায় না (মালিকানা, row lock, ডুপ্লিকেট), সেগুলো API-কে service-এ দেখতে হবে।

### কোন contract কোন ফাইলে

| ফাইল                                                          | কী                                                                                 | সিদ্ধান্ত / Phase                                                                 |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `common.ts`                                                   | id, ফোন (E.164), টাকা (পয়সা), pagination, `{ data }` আর error-এর রূপ, সব error code | AGENTS.md                                                                       |
| `enums.ts`, `labels.ts`                                       | সব enum (Prisma-র সাথে মেলে, টেস্টে যাচাই) আর বাংলা লেবেল                           | —                                                                               |
| `format.ts`                                                   | `formatTaka`, বাংলা সংখ্যা, তারিখ (Intl ছাড়া)                                       | —                                                                               |
| `auth.ts`                                                     | ফোন + পাসওয়ার্ড লগইন, refresh, লগআউট, পাসওয়ার্ড বদল আর রিসেট                         | Phase C, [0002](decisions/0002-password-login.md)                               |
| `catalog.ts`                                                  | বিভাগ (skills) আর এলাকা (এলাকার গাছ)                                               | Phase D                                                                         |
| `worker-status.ts`, `workers.ts`                              | মিস্ত্রীর অ্যাকাউন্টের অবস্থা বদল, আবেদন, প্রোফাইল, খোঁজা, NID দেখা                       | Phase D                                                                         |
| `uploads.ts`                                                  | আপলোডের নিয়ম, key, সই                                                              | Phase D, [0005](decisions/0005-cloudinary-uploads.md), [STORAGE.md](STORAGE.md) |
| `bookings.ts`, `booking-transitions.ts`, `booking-actions.ts` | বুকিং তৈরি আর তালিকা, অবস্থা বদলের টেবিল, প্রতিটা ধাপের body                          | Phase E                                                                         |
| `payments.ts`, `commissions.ts`, `reviews.ts`                 | পেমেন্ট, কমিশন আর তার পরিশোধ (TrxID), রিভিউ                                         | Phase F, [0004](decisions/0004-manual-payments.md)                              |
| `worker-dashboard.ts`                                         | মিস্ত্রীর ড্যাশবোর্ড, আয়, ঢাকার তারিখের helper                                         | Phase F                                                                         |
| `notifications.ts`, `complaints.ts`                           | নোটিফিকেশন আর push, অভিযোগ                                                         | Phase G (E1–E5)                                                                 |
| `audit.ts`, `admin-stats.ts`, `reports.ts`                    | অডিট লগ, অ্যাডমিন ড্যাশবোর্ড, Excel রিপোর্ট                                            | Phase G (E6–E8)                                                                 |
| `shop.ts`                                                     | মিস্ত্রী শপ: পণ্য, অর্ডার, অর্ডারের ধাপ                                                 | Phase S, [0006](decisions/0006-product-shop.md)                                 |
| `system.ts`                                                   | cron কাজ আর health                                                                 | M16 (C1–C6), [0003](decisions/0003-hostinger-hosting.md)                        |
| `openapi.ts` (`apps/api/src/contracts/openapi.ts`)            | OpenAPI document বানানো, শুধু API-র জন্য                                              | [API_DOCUMENTATION.md](API_DOCUMENTATION.md)                                    |

## ৩. একটা request কোন পথে যায় (API)

```mermaid
flowchart LR
  C[client] --> R[*.routes.ts<br/>authenticate · authorize · validate]
  R --> CT[*.controller.ts<br/>শুধু HTTP]
  CT --> S[*.service.ts<br/>ব্যবসার নিয়ম]
  S --> P[(Prisma)]
  S -. ভুল .-> E[AppError → errorHandler<br/>{ error: { code, message } }]
```

- **routes:** লগইন আছে কিনা (`authenticate`), রোল ঠিক কিনা (`authorize`), body, query আর params ঠিক কিনা (`validate(schema)`, shared-এর schema দিয়ে)।
- **controller:** শুধু `req` থেকে নেওয়া আর `res`-এ পাঠানো। কোনো নিয়ম নেই।
- **service:** সব নিয়ম। `req`/`res` জানে না। ভুল হলে `AppError(code)` ছোড়ে, কেউ নিজে `res.status(500)` লেখে না।
- **টাকা বা অবস্থার বদল:** একটা Prisma transaction-এর ভেতরে, row lock (`SELECT … FOR UPDATE`) দিয়ে, আর একই transaction-এ `*_status_logs` আর `audit_logs` লেখা। অডিটে যাওয়ার আগে `redactAuditValue()` পাসওয়ার্ড, NID আর token লুকায়।
- **অবস্থা বদলের অনুমতি:** shared-এর টেবিল থেকে (`canTransition`, `nextOrderStatus`, `canChangeComplaintStatus` …)। টেবিলে না থাকলে 409। একই টেবিল দেখে UI ঠিক করে কোন বোতাম দেখাবে (`actions`)।

## ৪. web আর mobile

- পাতা বা স্ক্রিন শুধু feature-এর component জোড়া দেয়। কাজের কোড থাকে `features/<name>/{api,hooks,components,schemas}`-এ।
- সার্ভারের ডাটা TanStack Query-তে, Zustand শুধু UI আর session-এর জন্য। প্রতিটা তালিকায় loading, empty আর error অবস্থা।
- **ওয়েবের BFF:** ব্রাউজার ডাকে নিজের Next.js সার্ভারকে (`/api/v1/*`), সেটা পাঠায় API-তে (`API_URL`)। তাই API-র CORS-এ শুধু ওয়েবের ডোমেইন লাগে, আর token httpOnly cookie-তে থাকে। মোবাইল সরাসরি API ডাকে, token থাকে SecureStore-এ।
- API ছাড়া কাজ: `*_API_MOCKING=enabled` হলে MSW নকল উত্তর দেয় ([ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md))।

## ৫. যে পথগুলো সাধারণ request না

- **আপলোড:** client API থেকে সই নেয় (`POST /uploads/sign`), তারপর ফাইল সরাসরি Cloudinary-তে পাঠায়। API ফাইলের byte কখনো দেখে না, শুধু key রাখে আর ফেরত আসা key কার, তা `isUploadKeyOwnedBy` দিয়ে দেখে। private ফাইল (NID, বুকিংয়ের ছবি, পেমেন্টের প্রমাণ) শুধু অল্প সময়ের লিংকে দেখা যায় ([STORAGE.md](STORAGE.md))।
- **নোটিফিকেশন:** ঘটনার transaction-এই `notifications`-এ সারি লেখা হয়, commit-এর পরে Expo Push যায়। push ব্যর্থ হলেও অ্যাপের ভেতরের নোটিফিকেশন থাকে। অ্যাপ খোলা থাকলে polling (বুকিং আর নোটিফিকেশন ৩০ সেকেন্ড, অ্যাডমিন ড্যাশবোর্ড ৬০ সেকেন্ড), কারণ Hostinger-এ WebSocket চলে না।
- **cron:** hPanel-এর cron দিনে দুবার `POST /api/v1/internal/cron/<job>` ডাকে, `X-Cron-Secret` header দিয়ে (`system.ts`, [DEPLOYMENT.md](DEPLOYMENT.md#cron-hpanel--advanced--cron-jobs))। প্রতিটা কাজ দুবার চললেও ক্ষতি নেই।
- **টাকা নেওয়া:** কোনো payment gateway নেই। কমিশন আর শপের অনলাইন টাকা TrxID দিয়ে, অ্যাডমিন হাতে মিলিয়ে দেখেন। একই পদ্ধতি আর TrxID দুবার চলে না ([0004](decisions/0004-manual-payments.md))।

## ৬. সবার জন্য একই নিয়ম

| বিষয়        | নিয়ম                                                                                                        |
| ----------- | ----------------------------------------------------------------------------------------------------------- |
| টাকা        | পয়সায় পূর্ণসংখ্যা (৳১ = ১০০), কখনো float। দেখানোর সময় `formatTaka`                                             |
| সময়         | DB-তে UTC, দেখানো হয় Asia/Dhaka-তে। "আজ", "এই মাস" সবসময় ঢাকার হিসাবে (`dhakaDateOf`, `dhakaDayRangeToUtc`) |
| ফোন         | E.164 `+8801…`, `bdPhoneSchema` সব রকম লেখা এই রূপে আনে                                                      |
| id          | UUIDv7 (বিভাগ আর এলাকা ছোট পূর্ণসংখ্যা)                                                                        |
| মানুষের নম্বর | `B26-000123` (বুকিং), `O26-000123` (অর্ডার), `M247-001` (মিস্ত্রী), `counters` টেবিল থেকে transaction-এ         |
| ভাষা        | ব্যবহারকারী যা দেখেন সব বাংলা (shared থেকে)। কোড, মন্তব্য আর commit ইংরেজিতে                                   |
| গোপনীয়তা    | ফোন নম্বর শুধু যেখানে দরকার (`canSeeContact`, অ্যাডমিন), NID শুধু অ্যাডমিন আর প্রতিবার অডিটে                        |

## ৭. সিদ্ধান্তের রেকর্ড

বড় সিদ্ধান্ত লেখা হয় [decisions/](decisions/)-এ, একটা ফাইলে একটা:

| #    | সিদ্ধান্ত                                   | অবস্থা                      |
| ---- | ----------------------------------------- | -------------------------- |
| 0001 | SMS gateway                               | স্থগিত (OTP বাদ, 0002 দেখুন) |
| 0002 | ফোন + পাসওয়ার্ড লগইন, OTP নেই              | গৃহীত                       |
| 0003 | Hostinger shared hosting, cron আর polling | গৃহীত                       |
| 0004 | ম্যানুয়াল পেমেন্ট (TrxID)                    | গৃহীত                       |
| 0005 | Cloudinary-তে সরাসরি আপলোড                | গৃহীত                       |
| 0006 | মিস্ত্রী শপ                                 | গৃহীত                       |

ছোট সিদ্ধান্ত (E1–E8, C1–C6, শপের S1–S6) লেখা আছে সংশ্লিষ্ট shared ফাইলের মন্তব্যে আর [AUDIT.md](AUDIT.md)-এ। নতুন বড় সিদ্ধান্ত লাগলে পরের নম্বরে নতুন ফাইল, আর পুরনো সিদ্ধান্ত বদলালে পুরনো ফাইলে "বাতিল করেছে" লিখে নতুন ফাইলের লিংক।
