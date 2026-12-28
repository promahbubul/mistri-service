# মিস্ত্রী ২৪/৭ — বিস্তারিত বাস্তবায়ন পরিকল্পনা

> অবস্থা: **অনুমোদিত, কাজ চলছে** · শেষ আপডেট: ২০২৬-১২-১০
> সম্পর্কিত ডকুমেন্ট: [PROJECT_STORY.md](PROJECT_STORY.md) · [TECH_STACK.md](TECH_STACK.md) · [TEAM_GUIDE.md](TEAM_GUIDE.md)

> **সিদ্ধান্ত (২০২৬-১২-০৯): Docker আর Redis ব্যবহার হবে না।** তার বদলে:
>
> - **ডাটাবেস:** Hostinger-এর MariaDB (production `localhost`-এ, dev দূর থেকে TLS দিয়ে মাহবুবের দেওয়া `.env`-এ), Prisma 7 + `@prisma/adapter-mariadb`। CI-তে MariaDB-তে migration যাচাই। কোড আছে `apps/api/prisma`-এ।
> - **Rate limit:** ভুল পাসওয়ার্ডের লক `users` টেবিলে (`failed_login_count`, `locked_until`)। সাধারণ API rate limit-এর জন্য `express-rate-limit`-এর memory store।
> - **পুশ নোটিফিকেশন:** queue ছাড়া সরাসরি পাঠানো হবে, ব্যর্থ হলে কয়েকবার আবার চেষ্টা। SMS নেই (সিদ্ধান্ত [0002](decisions/0002-password-login.md))।
> - **নির্দিষ্ট সময়ের কাজ** (বকেয়ার রিমাইন্ডার): Hostinger-এর cron থেকে সুরক্ষিত endpoint `POST /api/v1/internal/cron/<job>` ডাকা হবে ([0003](decisions/0003-hostinger-hosting.md))।
> - **ডিপ্লয় (সিদ্ধান্ত ২০২৬-১২-১০):** Hostinger-এর web hosting (Premium), Node.js অ্যাপ হিসেবে। Socket.IO নেই (polling + Expo Push), production ডাটাবেস Hostinger MySQL (MariaDB), ফাইল Cloudinary-তে ([0005](decisions/0005-cloudinary-uploads.md)), পেমেন্ট ম্যানুয়াল ([0004](decisions/0004-manual-payments.md))।

---

## ০. লক্ষ্য আর মূল নিয়ম

লক্ষ্য হলো তিনজন ডেভেলপার AI ব্যবহার করে একসাথে কাজ করবেন, কনফ্লিক্ট কম হবে, আর কোডবেস এমন হবে যা একটা সিনিয়র টিম নিশ্চিন্তে চালাতে ও বাড়াতে পারে।

কাজের নিয়ম:

1. **স্ট্যাক বদলাবে না:** MySQL/MariaDB + Express + Next.js + Expo (TypeScript)। নতুন প্যাকেজ যোগ করতে হলে মাহবুবের অনুমোদন লাগবে।
2. **বাড়াবাড়ি নয়।** প্রতিটা ফোল্ডার আর abstraction-এর একটা স্পষ্ট কাজ থাকতে হবে। "পরে লাগবে" ভেবে কিছু বানানো হবে না।
3. **ব্যবসায়িক লজিক HTTP থেকে আলাদা থাকবে।** controller শুধু রিকোয়েস্ট পড়বে আর রেসপন্স দেবে, আসল কাজ service-এ।
4. **API contract আগে।** zod schema আর OpenAPI ঠিক না হলে endpoint বা স্ক্রিন বানানো শুরু হবে না।
5. **ডাটাবেস থেকে কিছু মুছে ফেলার মতো migration** (কলাম বা টেবিল drop, rename) মাহবুবের লিখিত অনুমোদন ছাড়া হবে না।
6. **প্রমাণ ছাড়া "টেস্টেড" বলা যাবে না।** PR-এ CI-র ফলাফল থাকতেই হবে।
7. **Secret কখনো Git-এ যাবে না।** রিপোতে শুধু `.env.example` থাকবে।
8. বাইরের কোড বা টেমপ্লেট নেওয়ার আগে তার লাইসেন্স দেখে নিতে হবে। MIT, Apache-2.0 আর BSD চলবে।

---

## ১. টিম আর দায়িত্ব

| সদস্য      | ভূমিকা                      | যে অংশের মালিক (CODEOWNERS)                                                                     |
| --------- | -------------------------- | ----------------------------------------------------------------------------------------------- |
| **মাহবুব** | সিস্টেম ডেভেলপার / টিম লিড  | `apps/api/prisma`, `apps/*/src/contracts`, `.github/`, রুটের config, `AGENTS.md`, `docs/`, ডিপ্লয় |
| **শিহাব** | Backend ডেভেলপার           | `apps/api`                                                                                      |
| **সাকিব** | Frontend + মোবাইল ডেভেলপার | `apps/web`, `apps/mobile`                                                                       |

- কেউ অন্যের ফোল্ডারে কিছু বদলালে সেই ফোল্ডারের মালিকের রিভিউ বাধ্যতামূলক।
- `apps/*/src/contracts`-এর API schema বদলাতে মাহবুব আর শিহাব দুজনেরই অনুমোদন লাগবে, আর সাকিবকে জানাতে হবে।

`.github/CODEOWNERS`:

```
*                    @promahbubul
/apps/api/           @Shihab177
/apps/web/           @Nazmus-sakib5566
/apps/mobile/        @Nazmus-sakib5566
/apps/*/src/contracts/    @promahbubul @Shihab177
```

---

## ২. যে সিদ্ধান্তগুলো বাকি

| #   | প্রশ্ন          | প্রস্তাব                                                                                                                                                                                                            |
| --- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | লাইসেন্স       | প্রাইভেট রিপো, proprietary ("All rights reserved")। Expo-র পুরনো `apps/mobile/LICENSE` আর নেই                                                                                                                       |
| D2  | অডিট রিপোর্ট   | একটাই ফাইল, `docs/AUDIT.md`                                                                                                                                                                                       |
| D3  | খোলা branch   | ✅ মিটে গেছে (A1-এর আগে সব কাজ `main`-এ merge হয়েছে)                                                                                                                                                              |
| D4  | কমিশনের হার   | সব কাজে ডিফল্ট ১০%, অ্যাডমিন বিভাগভেদে বদলাতে পারবেন                                                                                                                                                                |
| D5  | অনলাইন পেমেন্ট | ✅ গেটওয়ে নেই। গ্রাহক মিস্ত্রীকে নগদ/বিকাশ/নগদ/রকেটে দেন, মিস্ত্রী কমিশন দেন বিকাশ/নগদ/রকেট/ব্যাংকে TrxID দিয়ে ([0004](decisions/0004-manual-payments.md))                                                              |
| D6  | SMS গেটওয়ে    | ⏸️ দরকার নেই: খরচের কারণে OTP বাদ, লগইন ফোন + পাসওয়ার্ড ([0002](decisions/0002-password-login.md))। আগের তুলনা: [0001](decisions/0001-sms-gateway.md)। এখন টেস্টের ডিফল্ট OTP ([0007](decisions/0007-default-otp.md)) |
| D7  | হোস্টিং        | ✅ Hostinger web hosting (Premium, Node.js)। DB Hostinger MariaDB (dev আর production), ফাইল Cloudinary ([0003](decisions/0003-hostinger-hosting.md))                                                              |
| D8  | pnpm ভার্সন    | ✅ সবাই `corepack` দিয়ে `packageManager`-এ লেখা ভার্সন ব্যবহার করবেন                                                                                                                                                |
| D9  | পণ্য বিক্রি     | ✅ "মিস্ত্রী শপ": বিক্রেতা শুধু প্ল্যাটফর্ম, বিভাগ = skills, পিকআপ বা হোম ডেলিভারি, ক্যাশ বা TrxID ([0006](decisions/0006-product-shop.md))                                                                                |

---

## ৩. চূড়ান্ত কাঠামো

```
mistri-service/
├─ apps/
│  ├─ api/                         # Express REST API
│  │  ├─ src/
│  │  │  ├─ config/env.ts          # zod দিয়ে env যাচাই; ভুল থাকলে সার্ভার চালু হবে না
│  │  │  ├─ lib/                   # prisma (createPrismaClient), logger (pino), storage (Cloudinary), push
│  │  │  ├─ middlewares/           # authenticate, authorize(roles), validate(schema), errorHandler, rateLimit, requestId
│  │  │  ├─ modules/
│  │  │  │  ├─ auth/               # auth.routes.ts · auth.controller.ts · auth.service.ts · auth.test.ts
│  │  │  │  ├─ users/
│  │  │  │  ├─ workers/
│  │  │  │  ├─ catalog/            # skills + areas
│  │  │  │  ├─ uploads/
│  │  │  │  ├─ bookings/
│  │  │  │  ├─ payments/
│  │  │  │  ├─ commissions/
│  │  │  │  ├─ reviews/
│  │  │  │  ├─ notifications/
│  │  │  │  ├─ complaints/
│  │  │  │  ├─ reports/
│  │  │  │  └─ audit/
│  │  │  ├─ jobs/                  # cron কাজ (commission-reminder), Hostinger cron → /internal/cron/<job>
│  │  │  ├─ shared/                # AppError, pagination, response helper
│  │  │  ├─ app.ts                 # express app (টেস্টে import করা যায়)
│  │  │  └─ server.ts              # listen + graceful shutdown
│  │  └─ test/                     # integration setup (test DB: mistri_test)
│  ├─ web/                         # Next.js
│  │  ├─ src/
│  │  │  ├─ app/
│  │  │  │  ├─ (public)/           # ল্যান্ডিং, সেবা, মিস্ত্রী প্রোফাইল (SEO), যোগাযোগ, privacy, terms
│  │  │  │  ├─ (auth)/login/
│  │  │  │  ├─ (customer)/
│  │  │  │  ├─ (worker)/
│  │  │  │  └─ admin/
│  │  │  ├─ features/              # auth, workers, bookings, commissions, admin-* …
│  │  │  │  └─ bookings/           # api/ · components/ · hooks/ · schemas/ (শুধু এই feature-এর)
│  │  │  ├─ components/ui/         # shadcn কম্পোনেন্ট (ব্র্যান্ড থিমসহ)
│  │  │  ├─ components/layout/
│  │  │  ├─ lib/                   # api-client, query-client, format (৳, বাংলা সংখ্যা, তারিখ)
│  │  │  └─ styles/
│  └─ mobile/                      # Expo (গ্রাহক + মিস্ত্রী একই অ্যাপে)
│     └─ src/
│        ├─ app/(auth)/ (customer)/ (worker)/   # লগইনের পর রোল দেখে আলাদা tab
│        ├─ features/
│        ├─ components/
│        ├─ lib/                   # api-client, secure-store, notifications
│        └─ theme/                 # রং, spacing, ফন্ট
├─ scripts/                       # check-contracts.mjs · sync-contracts.mjs (api-র src/contracts → web, mobile)
├─ docs/
├─ .github/                        # workflows/ci.yml · CODEOWNERS · pull_request_template.md · ISSUE_TEMPLATE/
├─ AGENTS.md                       # সব AI-এর জন্য একই নিয়ম (CLAUDE.md শুধু এটাকে দেখায়)
├─ renovate.json                   # সাপ্তাহিক প্যাকেজ আপডেট
├─ turbo.json · pnpm-workspace.yaml · package.json
├─ .prettierrc.json · commitlint.config.mjs   # সবার জন্য একই tooling (tsconfig প্রতিটা app-এর নিজের)
└─ .editorconfig · .nvmrc · .gitignore · .gitattributes · .husky/
```

```mermaid
flowchart TB
  subgraph Clients
    MOB[apps/mobile<br/>Expo · গ্রাহক + মিস্ত্রী]
    WEB[apps/web<br/>Next.js · পাবলিক + অ্যাডমিন + ওয়েব অ্যাপ]
  end
  subgraph Server[Hostinger web hosting · Premium]
    API[apps/api · Express /api/v1<br/>api.domain]
    WEBSRV[Next.js server<br/>domain]
    CRON[hPanel cron] --> API
    API --> DB[(MySQL / MariaDB<br/>production)]
  end
  MOB --> API
  WEB --> WEBSRV
  WEB --> API
  MOB & WEB --> CLD[(Cloudinary<br/>সরাসরি আপলোড · NID প্রাইভেট)]
  API --> CLD
  API --> EXPO[Expo Push]
  SHARED[[apps/*/src/contracts<br/>zod + টাইপ]] -.-> API & WEB & MOB
```

---

## ৪. কোডিং নিয়ম

### নামকরণ

- ফাইল: `kebab-case` (`booking.service.ts`, `worker-card.tsx`)
- React কম্পোনেন্ট: `PascalCase`। হুক: `useXxx`।
- DB টেবিল আর কলাম: `snake_case` (Prisma-তে `@@map`/`@map`)। কোডে `camelCase`।
- Enum মান: `UPPER_SNAKE` (`IN_PROGRESS`)। ইউজার যা দেখবেন তার বাংলা লেবেল থাকবে `apps/*/src/contracts/labels.ts`-এ।
- Branch: `feat/<issue-no>-short-name`, `fix/…`, `chore/…`

### API কনভেনশন

- Base path: `/api/v1`। প্রতিটা রেসপন্সে `X-Request-Id` হেডার।
- সফল হলে: `{ "data": …, "meta": { "nextCursor": "…" } }`
- এরর হলে: `{ "error": { "code": "BOOKING_NOT_FOUND", "message": "বুকিং পাওয়া যায়নি", "details": [...] } }`
- HTTP কোড: 400 ভ্যালিডেশন · 401 লগইন নেই · 403 অনুমতি নেই · 404 পাওয়া যায়নি · 409 অবস্থার সাথে মেলে না · 429 rate limit · 500 সার্ভার এরর
- লিস্টে cursor pagination (`?cursor=&limit=20`, সর্বোচ্চ ১০০)।
- টাকা পয়সায় integer হিসেবে রাখা হবে (`240000` = ৳২,৪০০)। float কখনো না।
- তারিখ DB-তে UTC, দেখানো হবে `Asia/Dhaka` সময়ে।
- ফোন নম্বর E.164 ফরম্যাটে (`+8801XXXXXXXXX`)।

### Frontend আর মোবাইলের নিয়ম

- page বা screen ফাইলে শুধু লেআউট আর feature কম্পোনেন্ট জোড়া লাগানো হবে, লজিক থাকবে `features/*/hooks`-এ।
- সার্ভারের ডাটা থাকবে React Query-তে। Zustand শুধু UI state আর auth session-এর জন্য।
- প্রতিটা লিস্টে loading, empty আর error অবস্থা দেখাতে হবে।
- ফর্মে react-hook-form + zod, schema আসবে `apps/*/src/contracts` থেকে।
- রং আর ফন্ট শুধু theme token থেকে নেওয়া হবে, কোডে hex হাতে লেখা যাবে না।

---

## ৫. Git আর AI দিয়ে একসাথে কাজের নিয়ম

### কাজের ধারা

1. GitHub Projects বোর্ডে Issue খুলে assign করা।
2. `main` থেকে branch, `git pull --rebase origin main` রোজ।
3. ছোট PR (৪০০ লাইনের কম, ১–২ দিনের কাজ)। PR template পূরণ করা।
4. CI সবুজ + অন্তত ১ জনের approve (CODEOWNER) → **Squash merge**।
5. `main` সবসময় ডিপ্লয় করার মতো অবস্থায় থাকবে। staging-এ নিজে থেকে ডিপ্লয় হবে। production-এ ডিপ্লয় হবে `v*` ট্যাগ দিলে।

### Branch protection (`main`)

- সরাসরি push বন্ধ, force push বন্ধ।
- CI পাস করা বাধ্যতামূলক: lint, typecheck, test, build।
- CODEOWNER রিভিউ বাধ্যতামূলক।
- সব কথোপকথন resolve না হলে merge হবে না।

### Commit

Conventional Commits, commitlint দিয়ে যাচাই: `feat(bookings): add cancel endpoint`, `fix(mobile): …`
Scope হিসেবে ব্যবহার হবে: `api`, `web`, `mobile`, `db`, `shared`, `config`, `ci`, `docs`, `deps`, `repo` (তালিকা `commitlint.config.mjs`-এ)।

### AI ব্যবহারের নিয়ম (`AGENTS.md`-এ লেখা আছে)

- AI শুধু assign করা Issue-র কাজ করবে, অন্য module-এ হাত দেবে না।
- নতুন প্যাকেজ, নতুন ফোল্ডার কাঠামো বা DB-তে বড় পরিবর্তন: আগে মানুষকে জিজ্ঞেস করবে।
- Prettier নিজে থেকে চলবে, তাই AI-এর ফরম্যাটিংয়ে বাড়তি diff আসবে না।
- AI-এর লেখা কোডও মানুষ লাইন ধরে রিভিউ করবেন।
- একসাথে কয়েকটা AI কাজ চালালে প্রতিটার জন্য আলাদা `git worktree`।
- `.env` আর আসল ডাটা AI-কে দেখানো যাবে না। `seed.ts`-এ শুধু নকল ডাটা থাকবে।

### কনফ্লিক্ট এড়ানোর নিয়ম

| ঝুঁকির জায়গা                   | নিয়ম                                                                                           |
| ---------------------------- | ---------------------------------------------------------------------------------------------- |
| `schema.prisma` আর migration | একসাথে শুধু একটা PR-এ migration। migration বানানোর আগে rebase। migration-এর নাম `YYYYMMDD_short` |
| `pnpm-lock.yaml`             | কনফ্লিক্ট হলে `main`-এর ভার্সন নিয়ে `pnpm install` চালিয়ে নতুন করে বানানো                          |
| `apps/*/src/contracts`       | schema শুধু যোগ করা হবে। বিদ্যমান field বদলানো breaking change, আলাদা PR আর তিনজনকে জানিয়ে        |
| route বা নেভিগেশন ফাইল       | প্রতিটা feature নিজের ফোল্ডারে। কেন্দ্রীয় ফাইলে শুধু এক লাইনের import                                |

---

## ৬. ধাপে ধাপে বাস্তবায়ন

প্রতিটা কাজে লেখা আছে কে করবেন, কী তৈরি হবে, আর কখন "শেষ" ধরা হবে।

### Phase A — ভিত্তি (Sprint 0, ~১ সপ্তাহ) · মালিক: মাহবুব

অবস্থা (২০২৬-১২-১০): A1, A2, A3, A5, A6 শেষ (PR #1, #4)। A4 বাতিল, তার বদলে TiDB Cloud (B4-এর সাথে)। A7-এর Renovate শেষ (PR #6), branch protection চালু করবেন শিহাব (রিপোর admin)। A8 শেষ ([AUDIT.md](AUDIT.md))।

| #   | কাজ                                                                                                                                                                                                                                                            | কখন শেষ ধরা হবে                                           |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| A1  | রুটে `pnpm-workspace.yaml`, `turbo.json`, `package.json`। `git mv backend apps/api`, `frontend apps/web`, `mobile-app apps/mobile`। তিনটা lockfile বাদ দিয়ে একটা। `frontend/pnpm-workspace.yaml`-এর সেটিং রুটে নেওয়া। Expo-র Metro config মনোরেপো অনুযায়ী ঠিক করা | রুট থেকে `pnpm install` চলে। `pnpm dev`-এ তিনটা app চালু হয় |
| A2  | রুটে শেয়ার্ড tsconfig (`strict`, `noUncheckedIndexedAccess`), ESLint flat config, Prettier                                                                                                                                                                       | `pnpm lint` আর `pnpm typecheck` সব জায়গায় পাস করে         |
| A3  | Husky + lint-staged + commitlint, `.editorconfig`, `.nvmrc` (Node 24), `packageManager` ঠিক করা                                                                                                                                                                | ভুল commit মেসেজ দিলে আটকে যায়                             |
| A4  | ~~`docker-compose.yml`~~ বাতিল। ডাটাবেস Hostinger-এর MariaDB, তথ্য মাহবুবের দেওয়া `.env`-এ (আগে TiDB Cloud ছিল)                                                                                                                                                  | `pnpm --filter @mistri/api db:migrate` চলে                |
| A5  | রুটে `AGENTS.md` (আর `CLAUDE.md` যা এটাকে দেখায়)। `CODEOWNERS`, PR আর Issue template                                                                                                                                                                            | GitHub-এ PR খুললে template আসে                             |
| A6  | GitHub Actions `ci.yml`: install (pnpm cache) → lint → typecheck → test → build। turbo দিয়ে শুধু বদলানো অংশ চলবে                                                                                                                                                 | একটা ডেমো PR-এ CI সবুজ                                     |
| A7  | Branch protection চালু, Renovate (সপ্তাহে একবার, minor আপডেটগুলো একসাথে)                                                                                                                                                                                          | `main`-এ সরাসরি push করা যায় না                           |
| A8  | `docs/AUDIT.md`: আগের অবস্থা আর কী বদলানো হলো                                                                                                                                                                                                                   | —                                                         |

### Phase B — Backend কাঠামো আর ডাটাবেস (Sprint 1, ~২ সপ্তাহ) · শিহাব + মাহবুব

| #   | কাজ                                                                                                                                                                 | মালিক         | কখন শেষ ধরা হবে                                      |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ---------------------------------------------------- |
| B1  | `apps/api` সাজানো: `config/env.ts` (zod), `lib/logger` (pino), `app.ts`/`server.ts` আলাদা, graceful shutdown, `build`/`start` script। ডেমো `/` আর `/profile` বাদ    | শিহাব         | `pnpm --filter api build && start` চলে               |
| B2  | Middleware: helmet, CORS (শুধু অনুমোদিত origin), JSON body সীমা ১MB, `requestId`, `errorHandler` (`AppError`), `validate(zodSchema)`, `notFound`                       | শিহাব         | ভুল ইনপুটে ৪০০ আর একই error ফরম্যাট (টেস্টে যাচাই)       |
| B3  | `GET /health` (process চালু আছে কিনা) আর `GET /ready` (DB-তে `SELECT 1`)                                                                                             | শিহাব         | Hostinger আর Uptime মনিটর এগুলো দেখে                  |
| B4  | ✅ `apps/api/prisma`: Prisma schema, ২২টা টেবিল। FK, unique আর index ঠিকঠাক। প্রথম migration আর `seed.ts` (বিভাগ, ফুলবাড়িয়ার এলাকা, একজন অ্যাডমিন, নকল মিস্ত্রী) (PR #3) | মাহবুব         | `pnpm --filter @mistri/api db:migrate` আর `seed` চলে |
| B5  | `apps/*/src/contracts`: enum, বাংলা লেবেল, pagination আর error schema, OpenAPI জেনারেটর ✅ (মাহবুব, PR #5)। `/api/v1/docs`-এ Swagger UI বসানো বাকি (শিহাব)           | মাহবুব + শিহাব | Swagger পেজ খোলে                                     |
| B6  | Vitest + Supertest সেটআপ, আলাদা টেস্ট ডাটাবেস (`mistri_test`। CI-তে GitHub Actions secret `TEST_DATABASE_URL` থেকে)                                                  | শিহাব         | CI-তে integration টেস্ট চলে                           |

**গুরুত্বপূর্ণ index:** `users(phone)` unique · `workers(worker_code)` unique · `workers(verification_status, availability)` · `worker_skills(skill_id, worker_id)` · `worker_areas(area_id, worker_id)` · `bookings(customer_id, created_at)` · `bookings(worker_id, status)` · `bookings(status, created_at)` · `commissions(worker_id, status)` · `notifications(user_id, read_at)` · `reviews(booking_id)` unique

### Phase C — লগইন আর অনুমতি (Sprint 2) · শিহাব (API), সাকিব (UI)

- **API:** `POST /auth/register` (ফোন, নাম, পাসওয়ার্ড → CUSTOMER) · `POST /auth/login` → access token (১৫ মিনিট, `jose`) + refresh token (৩০ দিন, ঘোরানো হয়, DB-তে হ্যাশ রাখা)। `POST /auth/refresh`, `POST /auth/logout`, `GET/PATCH /me`, `POST /me/password`, `DELETE /me` (নিজের অ্যাকাউন্ট মোছা: পাসওয়ার্ড লাগে; নাম, ফোন, ছবি, পাসওয়ার্ড মুছে status `DELETED`, বুকিং আর টাকার হিসাব থাকে; চলমান বুকিং, অর্ডার বা কমিশন বকেয়া থাকলে 409), অ্যাডমিনের `GET /admin/users` (গ্রাহকের তালিকা, `q` = নাম বা ফোন) আর `POST /admin/users/:id/reset-password`। schema: `src/contracts` (`auth.ts`)।
- **পাসওয়ার্ড:** bcrypt হ্যাশ, ৬–৭২ বাইট। পরপর ৫ বার ভুলে ১৫ মিনিট লক (`users.failed_login_count`, `locked_until`), সাথে IP প্রতি সাধারণ rate limit। ভুল নম্বর আর ভুল পাসওয়ার্ডে একই বার্তা (`INVALID_CREDENTIALS`)। পাসওয়ার্ড ভুলে গেলে সাপোর্টে ফোন → অ্যাডমিন রিসেট → অস্থায়ী পাসওয়ার্ড → পরের লগইনে নতুন পাসওয়ার্ড (`must_change_password`)। বদল বা রিসেটে সব refresh token বাতিল। বিস্তারিত: [0002](decisions/0002-password-login.md)।
- **RBAC:** `authorize('ADMIN')`-এর মতো middleware। মালিকানা যাচাই service-এ হবে (মিস্ত্রী শুধু নিজের বুকিং দেখবেন)।
- **অ্যাডমিন লগইন:** বাকিদের মতোই ফোন + পাসওয়ার্ড, তবে লম্বা পাসওয়ার্ড। পরের রিলিজে TOTP (SMS খরচ নেই)।
- **Web:** টোকেন থাকবে httpOnly + Secure + SameSite=Lax cookie-তে। Next.js server-এর মধ্য দিয়ে API-তে যাবে (BFF), তাই browser-এ টোকেন খোলা থাকবে না। ফর্মে CSRF token।
- **Mobile:** টোকেন `expo-secure-store`-এ, 401 পেলে নিজে থেকে refresh।
- **UI:** লগইন, রেজিস্ট্রেশন, "নতুন পাসওয়ার্ড দিন" (`mustChangePassword` হলে), "পাসওয়ার্ড ভুলে গেছেন?" (সাপোর্ট নম্বর), রেজিস্ট্রেশনের পর "গ্রাহক না মিস্ত্রী?" বাছাই, রোল অনুযায়ী নেভিগেশন।
- **টেস্ট:** ভুল পাসওয়ার্ড, ৫ বার ভুলে লক (৪২৯, `ACCOUNT_LOCKED`), একই নম্বরে দ্বিতীয় রেজিস্ট্রেশন (৪০৯), `mustChangePassword`, refresh ঘোরানো, পাসওয়ার্ড বদলে পুরনো সেশন বাতিল, ভুল রোলে ৪০৩।

### Phase D — মিস্ত্রী, বিভাগ, এলাকা (Sprint 3–4)

| API (শিহাব)                                                                                                                                                                               | Web/Mobile (সাকিব)                                                     |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `GET /skills`, `GET /areas` (`catalog.ts`)                                                                                                                                                | বিভাগ আর এলাকা বাছাইয়ের UI                                             |
| `POST /uploads/sign` (নিয়ম: `UPLOAD_RULES` আর [STORAGE.md](STORAGE.md)। NID আর বুকিংয়ের ছবি `authenticated`)                                                                               | ছবি তোলা বা বাছা, ছোট করা, সরাসরি Cloudinary-তে আপলোড                  |
| `POST /workers/apply`, `GET/PATCH /workers/me`, `PATCH /workers/me/availability` (`workers.ts`)                                                                                           | মিস্ত্রী নিবন্ধন wizard (ধাপে ধাপে), অনলাইন/ব্যস্ত/ছুটি সুইচ                  |
| `POST/DELETE /workers/me/portfolio`                                                                                                                                                       | "আমার দক্ষতা ও কাজের ছবি"                                               |
| `GET /workers?skill=&area=&online=&sort=rating&cursor=` (`listWorkersQuerySchema`)                                                                                                        | মিস্ত্রী খোঁজা আর তালিকা (ফিল্টার bottom sheet)                            |
| `GET /workers/:id`, `GET /workers/:id/reviews`                                                                                                                                            | মিস্ত্রীর প্রোফাইল (মোবাইল আর SEO পেজ)                                    |
| `GET /workers/me/dashboard`, `GET /workers/me/earnings?from=&to=` (`worker-dashboard.ts`, ঢাকার সময়ের মাস ধরে)                                                                            | মিস্ত্রীর ড্যাশবোর্ড (চারটা কার্ড, ৩০ সেকেন্ডে polling), "আয় ও পেমেন্ট হিসাব" |
| Admin: `GET /admin/workers?status=`, `POST /admin/workers/:id/approve\|reject\|suspend\|reinstate\|block` (নিয়ম: `worker-status.ts`), `GET /admin/workers/:id/nid` (Audit Log-এ লেখা হবে) | অ্যাডমিন: আবেদনের তালিকা, NID দেখা, অনুমোদন বা প্রত্যাখ্যান                 |

`worker_code` (`M247-001`) তৈরি হবে অনুমোদনের সময়, transaction-এর ভেতরে একটা counter থেকে।

### Phase E — বুকিং (Sprint 5–6) · সবচেয়ে গুরুত্বপূর্ণ

- **অবস্থা বদলানোর নিয়ম এক জায়গায়:** `src/contracts`-এর `booking-transitions.ts`-এ (`BOOKING_TRANSITIONS`, `canTransition`, `availableActions`) লেখা আছে কোন অবস্থা থেকে কোথায় যাওয়া যায়, আর কে নিতে পারবে সেই পদক্ষেপ। ভুল পদক্ষেপে `409`।
- **API:** `POST /bookings` · `GET /bookings` (রোল অনুযায়ী) · `GET /bookings/:id` (schema: `bookings.ts`, admin তালিকা `GET /admin/bookings`) · `/cancel` · Admin `/assign` · Worker `/accept` `/reject` `/start` (আগের ছবি) `/complete` (বিল + পরের ছবি) · Customer `/confirm` `/dispute` (body আর route: `booking-actions.ts`, বরাদ্দের তালিকা `GET /admin/bookings/:id/candidates`) · ফোনে নেওয়া বুকিং আর সংশোধন: `POST /admin/bookings`, `PATCH /admin/bookings/:id`, মিস্ত্রীর হয়ে `/admin/bookings/:id/{accept,start,complete}`
- প্রতিটা পরিবর্তনে `booking_status_logs` + `notifications` সারি একসাথে transaction-এ। transaction শেষ হলে পুশ পাঠানো (পাঠানো ব্যর্থ হলেও বুকিং বদল টিকে থাকবে)।
- একই মিস্ত্রীকে একই সময়ে দুটো বুকিং দেওয়া ঠেকাতে assign-এর সময় সারি লক করে (`SELECT … FOR UPDATE`) যাচাই।
- **UI:** বুকিং ফর্ম (ম্যাপে পিন, ছবি, সময়), "আমার বুকিং", বুকিংয়ের টাইমলাইন, মিস্ত্রীর "নতুন বুকিং" আর গ্রহণ/প্রত্যাখ্যান, কাজ শুরু আর শেষ করার ফ্লো, গ্রাহকের নিশ্চিত করা আর রেটিং।
- **Admin:** বুকিং টেবিল (ফিল্টার, অবস্থা), বরাদ্দের dialog (ওই বিভাগ, এলাকা আর সময়ে ফাঁকা মিস্ত্রীদের তালিকা)।
- **টেস্ট:** প্রতিটা বৈধ আর অবৈধ অবস্থা পরিবর্তন, অন্যের বুকিং ছুঁলে ৪০৩, দুজন একসাথে assign করলে কী হয়।

### Phase F — পেমেন্ট, কমিশন, রেটিং (Sprint 7)

- `CONFIRMED` হলে একই transaction-এ: `payments` রেকর্ড + `commissions` (হার = বিভাগের হার, না থাকলে ডিফল্ট) + মিস্ত্রীর `total_jobs` আপডেট। `avg_rating` আর `rating_count` বদলায় রিভিউ দেওয়ার সময় (`reviews.ts`)।
- গ্রাহক মিস্ত্রীকে সরাসরি দেন, তাই কমিশন `DUE` হবে। মিস্ত্রী প্ল্যাটফর্মের বিকাশ/নগদ/রকেট/ব্যাংকে পাঠিয়ে TrxID, কোন অ্যাকাউন্ট থেকে, আর ঐচ্ছিক স্ক্রিনশট দিয়ে `POST /commissions/settlements` → অ্যাডমিন যাচাই করে `PAID` ([0004](decisions/0004-manual-payments.md))। প্ল্যাটফর্মের অ্যাকাউন্ট নম্বর `app_settings`-এ, অ্যাপ পায় `GET /payment-accounts` থেকে।
- Hostinger cron প্রতিদিন `POST /internal/cron/commission-reminder` ডাকবে: বকেয়া > ৳৫,০০০ বা ৩০ দিন পার হলে রিমাইন্ডার, আর অ্যাডমিনকে তালিকা।
- `POST /bookings/:id/review` (একটা বুকিংয়ে একটাই রিভিউ, শুধু `CONFIRMED` হলে, নিশ্চিত হওয়ার ৩০ দিনের মধ্যে, পরে বদলানো যায় না) আর `GET /workers/:id/reviews` (গ্রাহকের নামের শুধু প্রথম অংশ, তারার ভাগসহ)। schema: `reviews.ts`।
- কমিশন (`commissions.ts`): মিস্ত্রীর `GET /commissions` (মোট বকেয়া আর সীমা পার হয়েছে কিনা), অ্যাডমিনের `GET /admin/commissions?status=&workerId=&overdueOnly=`, `POST /admin/commissions/:id/waive` (কারণসহ, শুধু `DUE`), `GET/PATCH /admin/settings/commission` (হার ০–৫০%, বকেয়ার সীমা, দিন ১–৩৬৫; বদল শুধু নতুন কমিশনে)। হিসাব `calculateCommission()` (সবচেয়ে কাছের পয়সা), সীমা পার `isCommissionOverdue()`।
- **UI:** "আয় ও পেমেন্ট হিসাব", "কমিশন ও বকেয়া", "গ্রাহকের রেটিং"। অ্যাডমিনের কমিশন সেটিং আর বকেয়া আদায়ের পেজ।
- টাকা সংক্রান্ত প্রতিটা পরিবর্তন `audit_logs`-এ (আগের আর পরের মান)।

### Phase S — মিস্ত্রী শপ (Sprint 8) · সিদ্ধান্ত [0006](decisions/0006-product-shop.md)

- **মাহবুব:** M14 migration (`products`, `product_images`, `product_skills`, `orders`, `order_items`, `order_status_logs`, শুধু যোগ), M15 `apps/*/src/contracts`-এ `shop.ts` (পণ্য, অর্ডার, অর্ডারের অবস্থা বদলের নিয়ম, পেমেন্ট যাচাই, অর্ডার নম্বর `O26-000123`), `PRODUCT` আপলোড (শুধু অ্যাডমিন), অর্ডারের নোটিফিকেশন আর অডিট, অ্যাডমিন ড্যাশবোর্ডে শপের সংখ্যা।
- **API (শিহাব):** `GET /products?skill=&q=&inStock=&cursor=` · `GET /products/:id` · `GET /shop/settings` · `POST /orders` · `GET /orders` · `GET /orders/:id` · `POST /orders/:id/cancel` · `POST /orders/:id/payment` (TrxID না মিললে নতুন TrxID) · Admin `GET/POST /admin/products` · `PATCH /admin/products/:id` (দোকান `storeId`, কেনা দাম `costPrice` শুধু ADMIN) · `GET/POST /admin/stores` · `PATCH/DELETE /admin/stores/:id` · `GET /admin/stores/sales?from=&to=&storeId=` (দোকান ও পণ্য অনুযায়ী বিক্রি, লাভ, দোকানের পাওনা; শুধু ADMIN; Excel: `/admin/reports/store-sales`) · `PATCH /admin/shop/settings` · `GET /admin/orders?status=&paymentStatus=&q=` · `GET /admin/orders/:id` · `POST /admin/orders/:id/confirm|ready|dispatch|deliver|cancel` · `POST /admin/orders/:id/payment` (যাচাই)
- অর্ডার দেওয়ার সময় দাম সার্ভারে `products` থেকে নেওয়া হবে (client-এর দাম কখনো না), `order_items`-এ কপি। app যে মোট দেখিয়েছে (`expectedTotal`) তার সাথে না মিললে `409 ORDER_PRICE_CHANGED`। নিশ্চিত করার সময় transaction-এ সারি লক করে স্টক কমানো, বাতিলে ফেরত। প্রতিটা বদল `order_status_logs`-এ, টাকা `audit_logs`-এ।
- **UI (সাকিব):** গ্রাহক আর মিস্ত্রীর শপ, পণ্যের বিস্তারিত, কার্ট (ডিভাইসে, Zustand + AsyncStorage), চেকআউট, আমার অর্ডার। অ্যাডমিনের পণ্য, স্টক আর অর্ডারের পেজ।
- **টেস্ট:** স্টক শেষ হলে নিশ্চিত না হওয়া, দুজন একসাথে শেষ পণ্য কিনলে, client ভুল দাম পাঠালে, অন্যের অর্ডার দেখলে ৪০৪।

### Phase G — নোটিফিকেশন, অভিযোগ, রিপোর্ট (Sprint 8)

- নোটিফিকেশন (`notifications.ts`): প্রতিটা ঘটনার একটা `NotificationType`, বাংলা লেখা `buildNotification()`, কে পাবেন `NOTIFICATION_RECIPIENTS` (যিনি ঘটনা ঘটালেন তিনি বাদ)। সারি লেখা হয় ঘটনার transaction-এ, push যায় commit-এর পরে।
- API: `GET /notifications?unreadOnly=&cursor=`, `GET /notifications/unread-count` (৩০ সেকেন্ডে polling), `POST /notifications/:id/read`, `POST /notifications/read-all`, `POST /push-tokens`, `DELETE /push-tokens/:token` (লগআউটে)।
- Expo Push: সর্বোচ্চ ৩ বার চেষ্টা, `DeviceNotRegistered` হলে token মুছে ফেলা, একজনের সর্বোচ্চ ৫টা ডিভাইস। push ব্যর্থ হলেও অ্যাপের নোটিফিকেশন থাকে। ৯০ দিনের পুরনো নোটিফিকেশন দৈনিক cron মুছে দেয়।
- রিয়েল-টাইম আপডেট (Socket.IO নেই, Hostinger-এ WebSocket চলে না): অ্যাপ খোলা থাকলে TanStack Query polling (বুকিং ৩০ সেকেন্ড, অ্যাডমিন ড্যাশবোর্ড ৬০ সেকেন্ড, পেছনে গেলে বন্ধ), বন্ধ থাকলে Expo Push।
- অভিযোগ (`complaints.ts`): গ্রাহক বা মিস্ত্রী `POST /complaints` (বুকিং ঐচ্ছিক, বুকিং থাকলে অন্য পক্ষের বিরুদ্ধে, একই বুকিংয়ে একজনের একটাই খোলা অভিযোগ), `GET /complaints`, অ্যাডমিনের `GET /admin/complaints?status=&userId=` আর `PATCH /admin/complaints/:id` (OPEN → IN_REVIEW → RESOLVED/REJECTED, বন্ধ করতে সিদ্ধান্ত লেখা বাধ্যতামূলক)।
- বিরোধ মানেই অভিযোগ: `DISPUTE`-এ একই transaction-এ অভিযোগ তৈরি হয়। বুকিং `DISPUTED` থাকা পর্যন্ত ওই অভিযোগ সরাসরি বন্ধ হয় না; বুকিং `RESOLVE` বা `CANCEL` হলে অভিযোগও `RESOLVED`।
- রিপোর্ট (`reports.ts`): `GET /admin/reports/:type?from=&to=&format=xlsx` (বুকিং, কমিশন, মিস্ত্রী, মাসিক আয়)। কলাম আর বাংলা হেডার `REPORT_COLUMNS`-এ। ঢাকার তারিখ, সর্বোচ্চ ৩৬৬ দিন আর ১০,০০০ সারি (বেশি হলে `REPORT_TOO_LARGE`), exceljs দিয়ে stream। PDF আসবে pdfkit-এ বাংলা ঠিক দেখায় প্রমাণ হলে।
- `GET /admin/stats` (`admin-stats.ts`): ৮টা কার্ড, গত ৩০ দিনের বুকিং, গত ৬ মাসের কমিশন, বিভাগ ধরে বুকিং; ৬০ সেকেন্ডে polling।
- `GET /admin/audit-logs?action=&entity=&entityId=&actorId=&from=&to=` (`audit.ts`): শুধু পড়া যায়। সব action-এর নাম আর বাংলা লেবেল `AUDIT_ACTION_LABELS`-এ; লেখা আর দেখানোর আগে `redactAuditValue()` পাসওয়ার্ড, NID আর token লুকায়।

### Phase H — পাবলিক ওয়েবসাইট (Sprint 8, সমান্তরালে) · সাকিব

ল্যান্ডিং, সেবার বিভাগ, কীভাবে কাজ করে, মিস্ত্রী হিসেবে যোগ দিন, অ্যাপ ডাউনলোড, যোগাযোগ, **Privacy Policy, Terms** (Play Store-এর জন্য বাধ্যতামূলক)। মিস্ত্রীর প্রোফাইল পেজে SEO metadata, sitemap আর OG ইমেজ।

### Phase I — QA আর নিরাপত্তা যাচাই (Sprint 9)

- Playwright E2E (web): লগইন → বুকিং → অ্যাডমিন বরাদ্দ → নিশ্চিত করা।
- মোবাইল: কম দামি Android ফোনে হাতে টেস্ট করার চেকলিস্ট, দুর্বল নেটওয়ার্কেও।
- নিচের নিরাপত্তা চেকলিস্ট পুরোটা দেখা, `pnpm audit`, OWASP ZAP baseline স্ক্যান।
- লোড টেস্ট: এক মিনিটে ১০০টা বুকিং তৈরি (k6 বা autocannon)। ধীর কুয়েরির লগ দেখা।

### Phase J — ডিপ্লয় আর রিলিজ (Sprint 10)

- Hostinger (Premium): দুটো Node.js অ্যাপ, `api.<domain>` আর `<domain>`, Node 24, GitHub থেকে deploy। `www` → মূল ডোমেইনে redirect। TLS Hostinger দেয়। ডাটাবেস Hostinger MySQL (MariaDB), `localhost`। বিস্তারিত [0003](decisions/0003-hostinger-hosting.md)।
- CD: ওয়েব আর API দুটোই `main`-এ merge হলে নিজে থেকে deploy হয় (M24, M26)। production DB-র migration হাতে, API merge-এর **আগে** (`prisma migrate deploy`)। ধাপ [DEPLOYMENT.md](DEPLOYMENT.md)-এ।
- Cron: hPanel-এ কাজগুলো `curl` দিয়ে `/internal/cron/<job>` ডাকবে, হেডারে `X-Cron-Secret`। দুটো কাজ, `commission-reminder` (ঢাকা ১০টা) আর `cleanup` (ঢাকা রাত ৩টা); নিয়ম `system.ts`-এ (M16), hPanel-এর ধাপ [DEPLOYMENT.md](DEPLOYMENT.md)-এ।
- ব্যাকআপ: Hostinger-এর নিজস্ব ব্যাকআপ, সাথে নিয়মিত `mysqldump` বাইরে কোথাও রাখা। **প্রতি মাসে একবার ব্যাকআপ থেকে restore করে দেখা।**
- মনিটরিং: UptimeRobot (`/health`, `/ready`, ওয়েব), লগ hPanel-এ। Uptime Kuma-র নিজের সার্ভার লাগে, Hostinger-এ চলে না। Sentry পরে আলাদা সিদ্ধান্তে। ধাপ [OPERATIONS.md](OPERATIONS.md)-এ।
- মোবাইল: EAS Build, Expo organization `mistri24seven`। এখন শুধু test-এর APK (`preview` profile), Play Store-এ দেওয়া হচ্ছে না। ধাপ [DEPLOYMENT.md](DEPLOYMENT.md)-এর "মোবাইল অ্যাপ" অংশে।

### Phase K — ফুলবাড়িয়ায় লঞ্চ

২০–৩০ জন মিস্ত্রীকে আগে থেকে নিবন্ধন আর যাচাই করে রাখা, সাপোর্টের ফোন নম্বর চালু, প্রথম দুই সপ্তাহ প্রতিদিন এরর আর ফিডব্যাক দেখা।

---

## ৭. নিরাপত্তা চেকলিস্ট (OWASP ASVS Level 1 ভিত্তিক)

- [ ] সব ইনপুট zod দিয়ে যাচাই (body, query, params)
- [ ] কাঁচা SQL নেই। দরকার হলে শুধু Prisma-র `$queryRaw` টেমপ্লেট (parameterized)
- [ ] helmet হেডার, CORS-এ শুধু অনুমোদিত origin, web-এ CSP
- [ ] লগইনে লক (৫ বার ভুলে ১৫ মিনিট) আর IP প্রতি rate limit (memory store)
- [ ] JWT: ছোট মেয়াদ, `alg` নির্দিষ্ট, refresh ঘোরানো আর পুরনোটা বাতিল
- [ ] প্রতিটা endpoint-এ রোল যাচাই আর মালিকানা যাচাই (IDOR টেস্ট)
- [ ] NID নম্বর AES-256-GCM দিয়ে এনক্রিপ্ট (চাবি env-এ)। NID ছবি প্রাইভেট bucket-এ, ৫ মিনিটের signed URL। প্রতিবার দেখা Audit Log-এ
- [ ] ফাইল আপলোডে MIME আর সাইজ যাচাই, নাম randomize, EXIF (লোকেশন) মুছে দেওয়া
- [ ] লগে কখনো পাসওয়ার্ড, টোকেন, NID বা পুরো ফোন নম্বর থাকবে না (pino `redact`)
- [ ] Secret শুধু env-এ, GitHub Actions secrets-এ। `.env` gitignore-এ
- [ ] প্রতি সপ্তাহে Renovate আর `pnpm audit` CI-তে
- [ ] এরর রেসপন্সে stack trace থাকবে না (production)

---

## ৮. টেস্টিং পরিকল্পনা

| স্তর             | টুল                                                              | কী টেস্ট হবে                                                    | লক্ষ্য                                |
| --------------- | --------------------------------------------------------------- | -------------------------------------------------------------- | ----------------------------------- |
| Unit            | Vitest                                                          | booking state machine, কমিশনের হিসাব, টাকার ফরম্যাট, zod schema | ব্যবসায়িক লজিকের ৯০%+                |
| Integration/API | Vitest + Supertest + `mistri_test`                              | প্রতিটা endpoint, auth, RBAC, ভুল ইনপুট                           | প্রতিটা route-এর ভালো আর খারাপ দুই পথ |
| Component       | Testing Library (web), `@testing-library/react-native` (mobile) | ফর্ম, তালিকার loading/empty/error অবস্থা                         | মূল কম্পোনেন্টগুলো                      |
| API mock        | MSW                                                             | backend রেডি হওয়ার আগে frontend চালানো আর টেস্ট                 | —                                   |
| E2E             | Playwright (web)                                                | বুকিংয়ের পুরো যাত্রা, অ্যাডমিনের অনুমোদন                            | ৫টা গুরুত্বপূর্ণ ফ্লো                     |

নিয়ম: বাগ ঠিক করলে সেই বাগের জন্য একটা টেস্ট সাথে যোগ করতে হবে।

---

## ৯. CI/CD

```mermaid
flowchart LR
  PR[Pull Request] --> CI{CI: install → lint → typecheck → test → build}
  CI -- সবুজ + রিভিউ --> MAIN[main]
  MAIN --> STG[Staging-এ নিজে থেকে ডিপ্লয়]
  TAG[v* ট্যাগ] --> PROD[Production ডিপ্লয়<br/>migrate → api → web]
  TAG --> EAS[EAS Build → Play Console]
```

আলাদা workflow `security.yml` (M18): প্রতিটা PR, `main` আর প্রতি সোমবার gitleaks দিয়ে secret খোঁজা আর `pnpm audit --prod --audit-level=high`।

---

## ১০. ডকুমেন্টেশন (`docs/` + রুট)

> সবগুলো লেখা হয়ে গেছে (২০২৬-১২-১২)। rollback, backup আর মনিটরিং আলাদা ফাইলে, `OPERATIONS.md` (M21)।

| ফাইল                            | কী থাকবে                                                                  | কখন               |
| ------------------------------- | ------------------------------------------------------------------------- | ----------------- |
| `README.md`                     | প্রজেক্ট কী, ৫ মিনিটে চালু করার নির্দেশনা                                     | Phase A           |
| `CONTRIBUTING.md`               | branch, commit, PR, রিভিউ, AI-এর নিয়ম                                     | Phase A           |
| `docs/DEVELOPMENT_GUIDE.md`     | লোকাল সেটআপ, script, ডিবাগ                                                | Phase A           |
| `docs/ENVIRONMENT_VARIABLES.md` | প্রতিটা env-এর কাজ আর উদাহরণ                                               | Phase A–B         |
| `docs/ARCHITECTURE.md`          | উপরের ডায়াগ্রাম, module-এর সীমানা, ADR (সিদ্ধান্তের রেকর্ড)                   | Phase B           |
| `docs/DATABASE.md`              | ER ডায়াগ্রাম (Mermaid), index, migration-এর নিয়ম                           | Phase B           |
| `docs/API_DOCUMENTATION.md`     | কনভেনশন + Swagger লিংক (endpoint-এর বিস্তারিত OpenAPI থেকে)                | Phase B থেকে চলবে |
| `docs/DEPLOYMENT.md`            | সার্ভার সেটআপ, ডিপ্লয়, cron                                                 | Phase J           |
| `docs/OPERATIONS.md`            | ব্যাকআপ আর restore, rollback, মনিটরিং, সমস্যা হলে কী করবেন, লঞ্চের checklist | Phase J           |
| `docs/AUDIT.md`                 | শুরুর অবস্থা আর কী বদলানো হলো                                                | Phase A           |

---

## ১১. ঝুঁকির তালিকা

| ঝুঁকি                                             | প্রভাব    | কীভাবে কমাবো                                                                                                    |
| ----------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------- |
| মনোরেপোতে সরানোর সময় কারো কাজ হারানো বা কনফ্লিক্ট | মাঝারি   | আগে সব branch merge, `git mv` দিয়ে ইতিহাস রাখা, এক দিনের মধ্যে শেষ                                               |
| মনোরেপোতে Expo-র Metro ঝামেলা                   | মাঝারি   | Expo-র মনোরেপো গাইড মানা, A1-এ অ্যান্ড্রয়েডে চালিয়ে দেখা                                                           |
| API contract বদলালে frontend ভেঙে যাওয়া         | বেশি     | শেয়ার্ড zod, OpenAPI থেকে টাইপ, breaking change-এ আলাদা PR                                                       |
| AI-এর লেখা কোডের মান অসমান                      | মাঝারি   | `AGENTS.md`, lint, রিভিউ বাধ্যতামূলক, ছোট PR                                                                      |
| অন্যের নম্বরে রেজিস্ট্রেশন (OTP নেই)                | মাঝারি   | মিস্ত্রীর ফোন আর NID অ্যাডমিন যাচাই করেন, সাপোর্টে অভিযোগ এলে অ্যাডমিন ব্লক বা ফেরত দেন                               |
| NID ফাঁস হওয়া                                    | খুব বেশি  | এনক্রিপশন, প্রাইভেট bucket, শুধু অ্যাডমিন, Audit Log                                                                 |
| শপের স্টক মাইনাস বা ভুয়া TrxID                    | মাঝারি   | নিশ্চিতের সময় সারি লক আর স্টক যাচাই, পেমেন্ট যাচাইয়ের আগে অর্ডার নিশ্চিত না ([0006](decisions/0006-product-shop.md)) |
| কমিশন আদায় না হওয়া                              | ব্যবসায়িক | বকেয়ার সীমা, রিমাইন্ডার, সাময়িক নিষ্ক্রিয় করা                                                                      |
| Hostinger shared hosting-এ ভিড়ে 503 বা ধীর      | মাঝারি   | `www` redirect, polling কম, uptime অ্যালার্ট, দরকার হলে Business প্ল্যান                                            |

---

## ১২. "শেষ" বলতে যা বোঝাবে (Definition of Done)

একটা Issue বন্ধ হবে তখনই, যখন:

- [ ] কোড `AGENTS.md`-এর নিয়ম মেনে লেখা
- [ ] lint, typecheck আর test CI-তে সবুজ
- [ ] নতুন বা বদলানো লজিকের জন্য টেস্ট আছে
- [ ] API বদলালে `apps/*/src/contracts` আর OpenAPI আপডেট
- [ ] UI-তে loading, empty আর error অবস্থা আছে, মোবাইলের সাইজে দেখা হয়েছে
- [ ] env বা DB বদলালে ডকুমেন্টেশন আপডেট
- [ ] CODEOWNER approve করেছেন

---

## ১৩. সময়সূচি (আনুমানিক)

প্রতি sprint দুই সপ্তাহের। Sprint 1-এর পর গতি দেখে সময়সূচি ঠিক করা হবে।

| Sprint      | মাহবুব                                      | শিহাব                                      | সাকিব                                   |
| ----------- | ------------------------------------------ | ------------------------------------------ | --------------------------------------- |
| 0 (১ সপ্তাহ) | Phase A                                    | স্থানীয় সেটআপ, B1 শুরু                        | Figma-তে মূল স্ক্রিন, ডিজাইন token         |
| 1           | DB schema, shared, Swagger                 | B1–B3, B6                                  | UI kit (web + mobile), লেআউট, MSW       |
| 2           | রিভিউ, auth-এর নিরাপত্তা                    | Auth আর RBAC                               | লগইন আর রেজিস্ট্রেশনের UI                 |
| 3–4         | আপলোড আর Cloudinary, রিভিউ                 | মিস্ত্রী আর ক্যাটালগের API                    | নিবন্ধন, খোঁজা, প্রোফাইল, অ্যাডমিনের অনুমোদন |
| 5–6         | booking state machine-এর রিভিউ             | বুকিংয়ের API                                | বুকিংয়ের পুরো UI (৩টা রোল)                |
| 7           | কমিশনের নিয়ম আর audit                      | পেমেন্ট আর কমিশন                            | আয়, বকেয়া আর রেটিংয়ের স্ক্রিন             |
| 8           | মনিটরিং, staging, শপের migration আর schema | শপের API, তারপর নোটিফিকেশন, অভিযোগ, রিপোর্ট | শপের UI, পাবলিক সাইট, নোটিফিকেশন        |
| 9           | নিরাপত্তা যাচাই, লোড টেস্ট                   | বাগ ঠিক করা                                | E2E, ডিভাইসে টেস্ট                       |
| 10          | production আর backup                       | রিলিজ সাপোর্ট                               | Play Store রিলিজ                        |

মোট প্রায় **২১–২৩ সপ্তাহ** (শপের জন্য প্রায় ১ সপ্তাহ বেশি), তারপর ফুলবাড়িয়ায় লঞ্চ।
