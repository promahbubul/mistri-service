# অডিট — শুরুর অবস্থা আর কী বদলানো হলো

> প্ল্যানের কাজ A8 (সিদ্ধান্ত D2: অডিটের একটাই ফাইল)। তারিখ: ২০২৬-১২-১০ · লিখেছেন: মাহবুব (AI-এর সাহায্যে)
> এই ফাইল ইতিহাস রাখে। নতুন বড় বদল হলে নিচের টেবিলে একটা সারি যোগ করবেন, পুরনো সারি মুছবেন না।

## ১. সারাংশ

শুরুতে রিপোতে তিনটা আলাদা টেমপ্লেট প্রজেক্ট ছিল (Express, Next.js, Expo)। প্রত্যেকটার নিজস্ব lockfile ছিল। কোনো টেস্ট, CI, ডাটাবেস বা শেয়ার্ড কোড ছিল না। দুই দিনে (২০২৬-১২-০৯ থেকে ১০) এটাকে একটা pnpm + Turborepo মনোরেপো বানানো হয়েছে। এখন আছে:

- কোডের মান যাচাই: Prettier, ESLint, TypeScript strict, Husky, commitlint
- GitHub Actions CI
- TiDB Cloud-এ Prisma ডাটাবেস (২১টা টেবিল)
- `@mistri/shared` প্যাকেজ: লগইন, আপলোড আর বুকিংয়ের নিয়ম
- পুরো পরিকল্পনা আর সিদ্ধান্তের ডকুমেন্ট

এ পর্যন্ত বদলানো হয়েছে শুধু ভিত্তি (`packages/*`, রুটের config, `.github`, `docs`)। অ্যাপের আসল কাজ এখনো শুরু হয়নি। `apps/api`-এর কাজ শিহাবের, `apps/web` আর `apps/mobile`-এর কাজ সাকিবের।

## ২. শুরুর অবস্থা (commit `c5cddb6`, ২০২৬-১২-০৯)

| অংশ           | যা ছিল                                                                                                                                                                  |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `backend/`    | Express 5-এর একটা ফাইল (`src/app.ts`)। ডেমো রুট `/` আর `/profile` (নকল নাম আর ইমেইল ফেরত দেয়)। পোর্ট কোডে লেখা। কোনো টেস্ট, validation বা error handling নেই। TypeScript 7 |
| `frontend/`   | `create-next-app`-এর টেমপ্লেট (Next 16, React 19, Tailwind 4)। নিজস্ব `pnpm-workspace.yaml`                                                                               |
| `mobile-app/` | Expo SDK 58-এর টেমপ্লেট (expo-router, ডেমো ট্যাব)। Expo-র টেমপ্লেট `LICENSE`, `.claude`, `.vscode`                                                                         |
| রুট            | কিছু ছিল না: workspace নেই, README নেই, `.gitignore` নেই, CI নেই                                                                                                         |
| মোট           | ৭৭টা ফাইল, তিনটা আলাদা `pnpm-lock.yaml`, pnpm 10.30.3                                                                                                                   |

### যে সমস্যাগুলো পাওয়া গিয়েছিল

1. তিনটা আলাদা lockfile আর আলাদা pnpm সেটিং। এতে ভার্সন মিলত না, আর একসাথে চালানোর কোনো উপায় ছিল না।
2. শেয়ার্ড কোড নেই। API আর অ্যাপ আলাদা আলাদা টাইপ আর লেবেল বানালে পরে অমিল হতো।
3. কোডের মান যাচাইয়ের কিছু ছিল না: lint নিয়ম, ফরম্যাটার, commit নিয়ম বা CI।
4. ডাটাবেস বা migration নেই।
5. backend-এ TypeScript 7। typescript-eslint তখনো এটা সমর্থন করত না।
6. Expo-র কিছু প্যাকেজের patch ভার্সন SDK-র সাথে মিলত না (`expo install --check`)।
7. mobile-এ lint error (`set-state-in-effect`) আর typecheck error (CSS module টাইপ, ref টাইপ) ছিল।
8. প্রজেক্টের লেখা কোনো পরিকল্পনা, মালিকানা বা AI ব্যবহারের নিয়ম ছিল না।

## ৩. কী বদলানো হলো

| PR     | কাজ                              | যা হলো                                                                                                                                                                                                                                                                                             |
| ------ | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #1     | M1 মনোরেপো                       | `git mv` দিয়ে (ইতিহাস রেখে) `apps/api`, `apps/web`, `apps/mobile`। রুটে pnpm workspace + Turborepo, একটা lockfile, `packageManager` pnpm 12.21.0। মোবাইলের নাম "Mistri 24/7"। Expo-র `LICENSE` সরানো। প্ল্যান, গল্প আর টিম গাইডের প্রথম ডকুমেন্ট                                                          |
| #4     | M2 কোডের মান আর CI               | `tsconfig.base.json` (strict), প্রতিটা অ্যাপে ESLint, Prettier, Husky + lint-staged + commitlint, `.editorconfig`, `.nvmrc` (Node 24), `.gitattributes`। CODEOWNERS, PR আর Issue template, CI। API-তে TypeScript ~6.0। মোবাইলের lint আর typecheck error ঠিক করা, আচরণ না বদলে                        |
| #3     | M3 ডাটাবেস                       | `packages/db`: Prisma 7 + TiDB Cloud (TLS)। গল্পের সব টেবিল, FK, unique আর index। প্রথম migration। seed: বিভাগ, ফুলবাড়িয়ার পৌরসভা, ওয়ার্ড আর ইউনিয়ন, নকল অ্যাডমিন আর ৫ জন মিস্ত্রী। Prisma আর shared-এর enum মিলছে কিনা তার টেস্ট                                                                          |
| #5     | M4 shared                        | `packages/shared`: enum, বাংলা লেবেল, zod-এর সাধারণ schema, `formatTaka`, OpenAPI জেনারেটর                                                                                                                                                                                                         |
| #6     | Renovate                         | প্রতি সপ্তাহে প্যাকেজ আপডেট, Expo বাদ দিয়ে, নিরাপত্তার আপডেট সাথে সাথে                                                                                                                                                                                                                                 |
| #7     | M5 ডক                            | Docker আর Redis বাদ দেওয়ার সিদ্ধান্ত অনুযায়ী প্ল্যান আর TECH_STACK ঠিক করা, পরের prompt যোগ                                                                                                                                                                                                             |
| #8     | M6 auth schema                   | OTP লগইনের contract (পরে #10-এ বদলে গেছে)                                                                                                                                                                                                                                                          |
| #9     | M7 SMS গেটওয়ে                    | তুলনা আর sms.bd বাছাই (পরে স্থগিত, সিদ্ধান্ত 0002)                                                                                                                                                                                                                                                     |
| #10    | পাসওয়ার্ড লগইন                    | ⚠️ breaking: `otp_codes` টেবিল মোছা (অনুমোদিত), `users`-এ লকের কলাম। OTP schema-র বদলে register, login, পাসওয়ার্ড বদল আর অ্যাডমিন রিসেট                                                                                                                                                               |
| #11    | ডক                               | সিদ্ধান্ত 0002, প্ল্যান, গল্প আর prompt-এ পাসওয়ার্ড লগইন                                                                                                                                                                                                                                                 |
| #12    | M8 আপলোড                         | `UPLOAD_RULES`, presign-এর schema, key-এর নিয়ম আর মালিকানা যাচাই, `docs/STORAGE.md`                                                                                                                                                                                                                |
| #13    | M9 বুকিং                          | বুকিংয়ের অবস্থা বদলের টেবিল (`canTransition`, `availableActions`), ২৪০টা জোড়ার পূর্ণ টেস্ট                                                                                                                                                                                                              |
| #14–16 | ডক                               | AUDIT.md, README আর DEVELOPMENT_GUIDE, DATABASE.md                                                                                                                                                                                                                                                 |
| #17    | ডক                               | সিদ্ধান্ত 0003 (Hostinger), 0004 (ম্যানুয়াল পেমেন্ট), 0005 (Cloudinary), STORAGE.md নতুন করে                                                                                                                                                                                                             |
| #18    | Cloudinary আপলোড                 | ⚠️ breaking: presigned PUT-এর বদলে Cloudinary-তে সই করা POST, key-তে extension নেই, `PAYMENT_PROOF`                                                                                                                                                                                                |
| #19    | ম্যানুয়াল পেমেন্ট                   | রকেট আর ব্যাংক, কমিশন জমা আর যাচাইয়ের schema, `sender_account` আর `proof_key` (শুধু যোগ করা migration)                                                                                                                                                                                                |
| #20    | MariaDB                          | `localhost`-এ TLS ছাড়া সংযোগ (দূরে হলে error), CI-তে MariaDB 11.4-এ migration আর seed                                                                                                                                                                                                               |
| #21    | M10ক বিভাগ ও এলাকা               | `catalog.ts` (বিভাগ, এলাকার গাছ, এলাকার ভেতরের এলাকাসহ খোঁজা) আর `worker-status.ts` (অনুমোদন, প্রত্যাখ্যান, আবার আবেদন, সাময়িক নিষ্ক্রিয়, ব্লক)                                                                                                                                                            |
| #22    | M10খ মিস্ত্রী                      | `workers.ts`: আবেদন (NID নম্বর ১০/১৩/১৭ সংখ্যা), নিজের প্রোফাইল, অনলাইন/ছুটি, কাজের ছবি, খোঁজা, পাবলিক প্রোফাইল (ফোন বা NID ছাড়া), অ্যাডমিনের তালিকা আর NID দেখা                                                                                                                                          |
| #23    | M11ক বুকিং                        | `bookings.ts`: বুকিং তৈরি (ম্যাপের পিন, সর্বোচ্চ ৫টা ছবি, ১ ঘণ্টা থেকে ৩০ দিনের মধ্যে সময়), বুকিং নম্বর `B26-000123`, তালিকা আর বিস্তারিত (টাইমলাইন, `actions`), ফোন নম্বর শুধু গ্রহণের পর থেকে বিরোধ পর্যন্ত                                                                                                     |
| #24    | M11খ বুকিংয়ের ধাপ                 | `booking-actions.ts`: প্রতিটা পদক্ষেপের body (বরাদ্দ, গ্রহণ, প্রত্যাখ্যান, শুরু আর আগের ছবি, শেষ আর বিল ও পরের ছবি, নিশ্চিত আর পেমেন্টের পদ্ধতি, বিরোধ, নিষ্পত্তি, বাতিল), route, বরাদ্দের জন্য মিস্ত্রীর তালিকা আর সময়ের সংঘাত (৩ ঘণ্টা)                                                                             |
| #25    | ডক: মিস্ত্রী শপ                    | সিদ্ধান্ত 0006 (প্ল্যাটফর্মের পণ্য বিক্রি), গল্পে নতুন অধ্যায় আর স্ক্রিন, প্ল্যানে Phase S, DATABASE আর STORAGE-এ পরিকল্পিত টেবিল আর `PRODUCT` আপলোড                                                                                                                                                              |
| #26    | M12ক রিভিউ ও কমিশন               | `reviews.ts` (নিশ্চিত হওয়ার ৩০ দিনের মধ্যে একবার রিভিউ, নামের শুধু প্রথম অংশ, তারার ভাগ) আর `commissions.ts` (মিস্ত্রী ও অ্যাডমিনের তালিকা, মওকুফ, সেটিং, `calculateCommission`, `isCommissionOverdue`), ৪টা error code                                                                                     |
| #27    | M12খ ড্যাশবোর্ড ও আয়               | `worker-dashboard.ts`: মিস্ত্রীর ড্যাশবোর্ডের কার্ড, ঢাকার সময়ের মাস ধরে আয়ের হিসাব (সর্বোচ্চ ৩৬৬ দিন), সময়ের helper                                                                                                                                                                                      |
| #28    | M13ক নোটিফিকেশন                  | `notifications.ts`: ২৫টা ধরন, কে পাবেন, বাংলা লেখা `buildNotification`, তালিকা আর না-পড়ার সংখ্যা, Expo push token, ৯০ দিন রাখা                                                                                                                                                                      |
| #29    | M13খ অভিযোগ                      | `complaints.ts`: গ্রাহক বা মিস্ত্রীর অভিযোগ, অ্যাডমিনের নিষ্পত্তি (OPEN → IN_REVIEW → RESOLVED/REJECTED), বিরোধ মানেই অভিযোগ, ২টা error code                                                                                                                                                             |
| #30    | M13গ অ্যাডমিন                     | `audit.ts` (সব অডিট action আর বাংলা লেবেল, `redactAuditValue`), `admin-stats.ts` (৮টা কার্ড, ৩টা চার্ট), `reports.ts` (৪ ধরনের Excel রিপোর্ট, `REPORT_TOO_LARGE`)                                                                                                                                     |
| #31    | M14 শপের টেবিল                   | migration `20261211215057_add_shop` (৬টা টেবিল, ৩টা enum, শুধু যোগ), seed-এ ৳৫০ ডেলিভারি চার্জ আর `order_no` কাউন্টার, shared-এ enum আর বাংলা লেবেল                                                                                                                                                    |
| #32    | M15 শপের কন্ট্র্যাক্ট                | `shop.ts`: পণ্য, অর্ডার (দাম সার্ভারের, `expectedTotal`), অর্ডারের ধাপ আর পেমেন্ট যাচাই, `O26-000123`, ৮টা error code; `PRODUCT` আপলোড (শুধু অ্যাডমিন), ৭টা অর্ডার নোটিফিকেশন, অডিট action, ড্যাশবোর্ডে শপ                                                                                                    |
| #33    | ডক: ডিপ্লয়                        | `DEPLOYMENT.md`: কী কোথায় চলছে, কে deploy করবেন, এখনকার ধাপ, repo-তে যা বসাতে হবে (workerThreads, Node 22, API-র build আর `PORT`)                                                                                                                                                                  |
| #34    | M16 cron আর health               | `system.ts`: ২টা cron কাজ (`commission-reminder`, `cleanup`), `X-Cron-Secret`, ১০০০ সারির batch, মোছার সময়সীমা, `/health` আর `/ready`; `COMMISSION_OVERDUE_SUMMARY`; `ENVIRONMENT_VARIABLES.md`                                                                                                    |
| #35    | M17 ডক                           | `ARCHITECTURE.md` (অংশগুলো, কোন contract কোন ফাইলে, request-এর পথ, আপলোড/নোটিফিকেশন/cron, সবার নিয়ম, সিদ্ধান্তের তালিকা), `CONTRIBUTING.md`, `API_DOCUMENTATION.md` (Swagger, envelope, error আর HTTP status); `admin.test.ts` ভেঙে তিনটা টেস্ট ফাইল                                                   |
| #36    | M18 CI-র নিরাপত্তা                | `.github/workflows/security.yml`: gitleaks (PR, `main`, প্রতি সোমবার), `pnpm audit --prod --audit-level=high`; `.gitleaks.toml` (শিহাবের temporary password-এর অক্ষরের তালিকা ভুল করে ধরা পড়েছিল, ছাড় দেওয়া)। চালুর আগে পুরো ইতিহাস স্ক্যান: পরিষ্কার                                                      |
| #37    | M19 টিম গাইড                     | TEAM_GUIDE: M10–M19-এর তালিকা, শিহাব আর সাকিবের push করা branch কোন ক্রমে PR হবে, নতুন prompt S5–S9 (নোটিফিকেশন, অভিযোগ, অ্যাডমিন, শপ, cron আর deploy) আর K9 (web)–K14 (নোটিফিকেশন, অভিযোগ, অ্যাডমিন প্যানেল, শপ, পাবলিক সাইট)                                                                          |
| #38    | M20 main-এর পাহারা               | `.github/workflows/main-guard.yml` আর `.github/scripts/main-guard.sh`: `main`-এ প্রতিটা push-এর পর দেখে, push টা merge হওয়া PR থেকে এসেছে কিনা, force push কিনা, আর PR-এর check সবুজ ছিল কিনা। নিয়ম ভাঙলে `main-guard` লেবেলসহ issue খুলে মাহবুবকে দেয়। আটকাতে পারে না, শুধু ধরে                         |
| #39    | M21 চালানোর ডক                   | `OPERATIONS.md`: দুই স্তরের ব্যাকআপ (Hostinger আর সাপ্তাহিক `mysqldump`, পাসওয়ার্ড `~/.my.cnf`-এ), মাসিক restore পরীক্ষা, tag দিয়ে rollback (DB ফেরানো হয় না), UptimeRobot, সমস্যার টেবিল, লঞ্চের checklist। Uptime Kuma আর Sentry বাদ                                                                     |
| #40    | M22 API-র test CI-তে             | শিহাবের API রিভিউ (i1 পর্যন্ত, ২২টা commit) থেকে: CI-র `check` job-এ MariaDB 11.4 আর `TEST_DATABASE_URL`, test-এর আগে migration (আগে ১৭২টার ১২৬টা DB test skip হতো); turbo `test`-এ `passThroughEnv`; shared-এ `listSettlementsQuerySchema`; DEPLOYMENT-এ API-র নতুন চালানোর পদ্ধতি আর খোলা প্রশ্ন       |
| #42–44 | M23 সব branch `main`-এ           | শিহাবের API (s1→shop3), সাকিবের ওয়েব (k1→k12) আর মোবাইল (k1→k9) সারি, প্রতিটা আলাদা PR, CI সবুজ। API-র CI খুলতে: `@scarf/scarf`-এর build script বন্ধ, `unzipper` override `^0.12.5` (high advisory), gitleaks-এ cron test-এর নকল secret। `feat/auth-email-otp` বাকি: shared schema আর DB migration নেই |
| #45    | M24 ওয়েব `main` থেকে auto-deploy | Hostinger-এর Git deploy (root `apps/web`, pnpm, Node 22): `pmOnFail: warn`, shared-এর `prepare`, `next.config.ts`-এ `workerThreads`; DEPLOYMENT-এর নিয়ম আর পদ্ধতি নতুন করে                                                                                                                           |
| #46    | M25 API `main` থেকে auto-deploy  | API-র build `dist/`-এ JavaScript (`tsconfig.build.json`), Hostinger-এ Entry `dist/server.js`; `packages/db`-এ `prepare: prisma generate` (Hostinger-এ Prisma client ছিল না)                                                                                                                        |
| #48    | M26 প্রতিটা app স্বয়ংসম্পূর্ণ         | `packages/` সরানো: `packages/db` → `apps/api/prisma` + `apps/api/src/db`, `packages/shared` → প্রতিটা app-এর `src/contracts` (`pnpm contracts:sync` / `contracts:check`), app-প্রতি `pnpm-lock.yaml` (`sharedWorkspaceLockfile: false`); Hostinger-এ API আবার Root `apps/api`                        |

### সিদ্ধান্ত যা পরিকল্পনা থেকে আলাদা হয়েছে

| তারিখ      | সিদ্ধান্ত                                                                      | কারণ                                                                             | কোথায় লেখা                                             |
| ---------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------ |
| ২০২৬-১২-০৯ | Docker আর Redis নেই। TiDB Cloud, PM2 + Nginx, node-cron                      | টিমের সিদ্ধান্ত, সহজ সেটআপ আর কম খরচ                                               | IMPLEMENTATION_PLAN-এর শুরুতে, TECH_STACK                |
| ২০২৬-১২-০৯ | লঞ্চ এলাকা ফুলবাড়িয়া, ময়মনসিংহ                                                 | —                                                                                | PROJECT_STORY                                          |
| ২০২৬-১২-১০ | SMS OTP নেই, লগইন ফোন + পাসওয়ার্ড                                             | ক্লায়েন্ট SMS-এর নিয়মিত খরচ বহন করতে পারবেন না                                     | [decisions/0002](decisions/0002-password-login.md)     |
| ২০২৬-১২-১০ | Prisma 7.10 (stable), npm-এর `latest` 8.0 RC না                              | RC production-এর জন্য না                                                          | `packages/db/package.json`                             |
| ২০২৬-১২-১০ | API-তে TypeScript ~6.0, ESLint 9                                             | typescript-eslint তখনো TS 7 আর ESLint 10 সমর্থন করে না                            | `renovate.json` (আটকে রাখা)                            |
| ২০২৬-১২-১০ | Hostinger web hosting (Premium)। VPS, PM2, Nginx, node-cron আর Socket.IO বাদ | ক্লায়েন্টের পছন্দ, কম খরচ, সার্ভার চালানোর ঝামেলা নেই                                | [decisions/0003](decisions/0003-hostinger-hosting.md)  |
| ২০২৬-১২-১০ | পেমেন্ট ম্যানুয়াল: বিকাশ, নগদ, রকেট, ব্যাংক                                      | গেটওয়ে নেই, প্ল্যাটফর্ম অন্যের টাকা ধরবে না                                          | [decisions/0004](decisions/0004-manual-payments.md)    |
| ২০২৬-১২-১০ | ফাইল Cloudinary-তে, R2 বাদ                                                   | ক্লায়েন্টের পছন্দ, ছবি ছোট করা আর metadata মোছা নিজেই করে                           | [decisions/0005](decisions/0005-cloudinary-uploads.md) |
| ২০২৬-১২-১২ | মনিটরিং UptimeRobot, Uptime Kuma আর Sentry বাদ (এখনকার জন্য)                  | Uptime Kuma-র নিজের সার্ভার লাগে; Sentry-তে তিন অ্যাপে package লাগে, আলাদা সিদ্ধান্ত | [OPERATIONS.md](OPERATIONS.md), TECH_STACK             |
| ২০২৬-১২-১৩ | `packages/` নেই, প্রতিটা app স্বয়ংসম্পূর্ণ (contracts-এর কপি, app-প্রতি lockfile)  | Hostinger শুধু Root ফোল্ডার রাখে; মাহবুবের সিদ্ধান্ত                                   | AGENTS.md, `apps/api/src/contracts/README.md`          |

## ৪. এখনকার অবস্থা (২০২৬-১২-১০, `main` = `b42c7dc`)

- `pnpm format:check`, `pnpm lint` (৫/৫), `pnpm typecheck` (৬/৬), `pnpm build` সব পাস করে। প্রতিটা PR-এ CI সবুজ, সাথে MariaDB-তে migration আর seed।
- টেস্ট: `@mistri/shared` ৩৬৫টা, `@mistri/db` ২৪টা (enum মিলছে কিনা, DB সংযোগের TLS নিয়ম)। অ্যাপগুলোতে এখনো কোনো টেস্ট নেই।
- ডাটাবেস: ৩টা migration। `mistri_dev_mahbub`-এ migration আর seed চালিয়ে যাচাই করা হয়েছে।
- `apps/*` এখনো প্রায় টেমপ্লেট অবস্থায় আছে। এটা ইচ্ছা করে, কারণ ওগুলো শিহাব আর সাকিবের কাজ (নিচে দেখুন)।

## ৫. যা জেনেশুনে এখনো বদলানো হয়নি

| কী                                                                                                  | কেন                                | কে, কখন                  |
| --------------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------------ |
| `apps/api/src/app.ts`-এ ডেমো `/` আর `/profile`, পোর্ট কোডে লেখা, `console.log` (eslint-disable দিয়ে) | API শিহাবের অংশ                    | শিহাব, B1 (S1 prompt)    |
| `apps/web` আর `apps/mobile`-এ টেমপ্লেটের স্ক্রিন (Next-এর হোম, Expo-র explore ট্যাব)                    | UI সাকিবের অংশ                     | সাকিব, K1–K3             |
| `apps/mobile/app-tabs.web.tsx`-এ একটা ব্যাখ্যাসহ `@ts-expect-error`                                   | Expo টেমপ্লেটের টাইপের সমস্যা        | সাকিব, স্ক্রিন বদলানোর সময় |
| `apps/mobile/.claude/settings.json` (Expo plugin চালু করা)                                           | ক্ষতিকর না, Claude Code-এ কাজে লাগে | রাখা যায়                 |

## ৬. বাকি কাজ আর ঝুঁকি

**GitHub-এ (করবেন শিহাব, কারণ তিনি রিপোর admin):**

- `main`-এ branch protection বা ruleset চালু করা যায় না: রিপো private আর GitHub-এর Free প্ল্যান (API ৪০৩ দেয়, "Upgrade to GitHub Pro")। তাই সরাসরি push বা লাল CI নিয়ে merge আটকানো যায় না। এখন শুধু main guard (#38) সেটা ধরে issue খোলে। আসল সুরক্ষা লাগলে: মাহবুবের অ্যাকাউন্টে GitHub Pro (বা রিপো Organization-এ নিয়ে Team প্ল্যান), তারপর `main`-এ ruleset: PR লাগবে, CODEOWNER-এর অনুমোদন, CI আর gitleaks সবুজ, force push নিষেধ।
- Renovate GitHub App ইনস্টল হয়নি, তাই `renovate.json` এখনো কাজ করছে না।
- "Automatically delete head branches" চালু হয়নি। merge হওয়া পুরনো branch-গুলো রয়ে গেছে।

**অবকাঠামো (করবেন মাহবুব):**

- ~~প্রত্যেক ডেভেলপারের জন্য আলাদা TiDB user~~ (২০২৬-১২-১৫: TiDB আর ব্যবহার হয় না। সবাই মাহবুবের দেওয়া `.env`-এর Hostinger MariaDB ব্যবহার করেন)
- Cloudinary: অ্যাকাউন্ট, dev আর prod-এর API key, Free প্ল্যানের Terms of Use দেখা (STORAGE.md অনুযায়ী)।
- Hostinger: Premium প্ল্যান, দুটো Node.js অ্যাপ, MySQL ডাটাবেস, cron ([0003](decisions/0003-hostinger-hosting.md))।
- অ্যাপের সাপোর্ট নম্বর ঠিক করা (পাসওয়ার্ড রিসেটের জন্য)।
- seed-এ ইউনিয়নগুলোর বাংলা বানান fulbaria.mymensingh.gov.bd-এর সাথে মিলিয়ে দেখা।

**ডকুমেন্ট (প্ল্যানের §১০):** সব লেখা হয়েছে। `README.md` আর `docs/DEVELOPMENT_GUIDE.md` PR #15-এ, `docs/DATABASE.md` PR #16-এ, `docs/ENVIRONMENT_VARIABLES.md` M16-এ (#34), `CONTRIBUTING.md`, `docs/ARCHITECTURE.md` আর `docs/API_DOCUMENTATION.md` M17-এ (#35)। `DEPLOYMENT.md`-এর প্রথম অংশ লেখা হয়েছে ২০২৬-১২-১২ (#33), rollback আর backup-এর অংশ Phase J-তে।

**জেনে রাখা ভালো:**

- Prisma 7-এ `prisma migrate dev` চালালে client নিজে থেকে নতুন হয় না। pull করার পর `pnpm --filter @mistri/db generate` চালাতে হবে।
- OTP না থাকায় ফোন নম্বরটা আসলেই তাঁর কিনা যাচাই হয় না। ঝুঁকি আর তা সামলানোর উপায় [decisions/0002](decisions/0002-password-login.md)-এ লেখা।

**প্রক্রিয়ায় যে ভুলগুলো হয়েছে (শেখার জন্য):**

- PR #2 (M2) GitHub নিজে থেকে বন্ধ করে দিয়েছিল। কারণ: #1 merge করার সময় তার branch মুছে ফেলা হয়েছিল, আর #2 সেই branch-এর ওপর দাঁড়ানো ছিল। একই কাজ #4 হিসেবে আবার খুলে merge করা হয়। শিক্ষা: অন্য PR যে branch-এর ওপর দাঁড়িয়ে আছে, সেটা merge-এর সময় মুছবেন না।
- M2-এর একটা commit (`d0c96da`)-এ দুই ধরনের কাজ একসাথে চলে গেছে। আগের commit-এর মেসেজের একটা লাইন ১০০ অক্ষরের বেশি ছিল বলে commitlint সেটা আটকে দেয়, তাই পরের commit-এ সব পরিবর্তন একসাথে গেছে। ইতিহাস নতুন করে লিখতে force push লাগত, তাই করা হয়নি।
