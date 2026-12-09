# মিস্ত্রী ২৪/৭ — বিস্তারিত বাস্তবায়ন পরিকল্পনা

> অবস্থা: **খসড়া, অনুমোদনের অপেক্ষায়** · তারিখ: ২০২৬-১২-০৯
> সম্পর্কিত ডকুমেন্ট: [PROJECT_STORY.md](PROJECT_STORY.md) · [TECH_STACK.md](TECH_STACK.md)

> **⚠️ সিদ্ধান্ত বদল (২০২৬-১২-০৯): Docker আর Redis ব্যবহার হবে না।** এই ডকুমেন্টের কোথাও Docker, Redis, BullMQ বা ioredis লেখা থাকলে তার বদলে এটা ধরবেন:
>
> - **ডাটাবেস:** TiDB Cloud (MySQL-compatible), Prisma 7 + `@prisma/adapter-mariadb`, TLS বাধ্যতামূলক। প্রত্যেক ডেভেলপারের আলাদা ডাটাবেস: `mistri_dev_<নাম>`, টেস্টের জন্য `mistri_test`। কোড আছে `packages/db`-এ।
> - **OTP rate limit:** `otp_codes` টেবিল থেকে গুনে হিসাব (প্রতি নম্বর আর প্রতি IP)। সাধারণ API rate limit-এর জন্য `express-rate-limit`-এর memory store।
> - **SMS আর পুশ নোটিফিকেশন:** কোনো queue ছাড়া সরাসরি পাঠানো হবে, ব্যর্থ হলে কয়েকবার আবার চেষ্টা।
> - **নির্দিষ্ট সময়ের কাজ** (বকেয়ার রিমাইন্ডার): `node-cron`, API প্রসেসের ভেতরেই।
> - **ডিপ্লয়:** সার্ভারে Node + PM2 + Nginx। একাধিক API instance লাগলে তখন Redis-এর কথা আবার ভাবা হবে।

---

## ০. লক্ষ্য আর মূল নিয়ম

লক্ষ্য হলো তিনজন ডেভেলপার AI ব্যবহার করে একসাথে কাজ করবেন, কনফ্লিক্ট কম হবে, আর কোডবেস এমন হবে যা একটা সিনিয়র টিম নিশ্চিন্তে চালাতে ও বাড়াতে পারে।

কাজের নিয়ম:

1. **স্ট্যাক বদলাবে না:** MySQL + Express + Next.js + Expo (TypeScript)। নতুন প্যাকেজ যোগ করতে হলে মাহবুবের অনুমোদন লাগবে।
2. **বাড়াবাড়ি নয়।** প্রতিটা ফোল্ডার আর abstraction-এর একটা স্পষ্ট কাজ থাকতে হবে। "পরে লাগবে" ভেবে কিছু বানানো হবে না।
3. **ব্যবসায়িক লজিক HTTP থেকে আলাদা থাকবে।** controller শুধু রিকোয়েস্ট পড়বে আর রেসপন্স দেবে, আসল কাজ service-এ।
4. **API contract আগে।** zod schema আর OpenAPI ঠিক না হলে endpoint বা স্ক্রিন বানানো শুরু হবে না।
5. **ডাটাবেস থেকে কিছু মুছে ফেলার মতো migration** (কলাম বা টেবিল drop, rename) মাহবুবের লিখিত অনুমোদন ছাড়া হবে না।
6. **প্রমাণ ছাড়া "টেস্টেড" বলা যাবে না।** PR-এ CI-র ফলাফল থাকতেই হবে।
7. **Secret কখনো Git-এ যাবে না।** রিপোতে শুধু `.env.example` থাকবে।
8. বাইরের কোড বা টেমপ্লেট নেওয়ার আগে তার লাইসেন্স দেখে নিতে হবে। MIT, Apache-2.0 আর BSD চলবে।

---

## ১. টিম আর দায়িত্ব

| সদস্য      | ভূমিকা                      | যে অংশের মালিক (CODEOWNERS)                                                                                        |
| --------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **মাহবুব** | সিস্টেম ডেভেলপার / টিম লিড  | `packages/db`, `packages/shared`, `packages/config`, `.github/`, `docker-compose.yml`, `CLAUDE.md`, `docs/`, ডিপ্লয় |
| **শিহাব** | Backend ডেভেলপার           | `apps/api`                                                                                                         |
| **সাকিব** | Frontend + মোবাইল ডেভেলপার | `apps/web`, `apps/mobile`                                                                                          |

- কেউ অন্যের ফোল্ডারে কিছু বদলালে সেই ফোল্ডারের মালিকের রিভিউ বাধ্যতামূলক।
- `packages/shared`-এর API schema বদলাতে মাহবুব আর শিহাব দুজনেরই অনুমোদন লাগবে, আর সাকিবকে জানাতে হবে।

`.github/CODEOWNERS`:

```
*                    @promahbubul
/apps/api/           @<shihab-github>
/apps/web/           @<sakib-github>
/apps/mobile/        @<sakib-github>
/packages/shared/    @promahbubul @<shihab-github>
```

---

## ২. যে সিদ্ধান্তগুলো বাকি

| #   | প্রশ্ন          | প্রস্তাব                                                                                                            |
| --- | ------------- | ----------------------------------------------------------------------------------------------------------------- |
| D1  | লাইসেন্স       | প্রাইভেট রিপো, proprietary ("All rights reserved")। `apps/mobile/LICENSE`-এ এখন Expo-র লাইসেন্স আছে, সেটা সরাতে হবে |
| D2  | অডিট রিপোর্ট   | একটাই ফাইল, `docs/AUDIT.md`                                                                                       |
| D3  | খোলা branch   | ধাপ A1-এর আগে সবার কাজ `main`-এ merge করে নিতে হবে                                                                |
| D4  | কমিশনের হার   | সব কাজে ডিফল্ট ১০%, অ্যাডমিন বিভাগভেদে বদলাতে পারবেন                                                                |
| D5  | অনলাইন পেমেন্ট | প্রথম রিলিজে নগদ টাকা আর বিকাশে ম্যানুয়াল TrxID। গেটওয়ে ইন্টিগ্রেশন পরের রিলিজে                                        |
| D6  | SMS গেটওয়ে    | SSL Wireless বা BulkSMSBD। দাম দেখে মাহবুব ঠিক করবেন                                                               |
| D7  | হোস্টিং        | একটা VPS (২ vCPU, ৪GB) + Docker Compose। ফাইল রাখা হবে Cloudflare R2-এ                                            |
| D8  | pnpm ভার্সন    | সবাই `corepack` দিয়ে `packageManager`-এ লেখা ভার্সন ব্যবহার করবেন                                                   |

---

## ৩. চূড়ান্ত কাঠামো

```
mistri-service/
├─ apps/
│  ├─ api/                         # Express REST API
│  │  ├─ src/
│  │  │  ├─ config/env.ts          # zod দিয়ে env যাচাই; ভুল থাকলে সার্ভার চালু হবে না
│  │  │  ├─ lib/                   # prisma, redis, logger (pino), storage (R2), sms, push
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
│  │  │  ├─ jobs/                  # bullmq queues + workers (sms, push, commission-reminder)
│  │  │  ├─ shared/                # AppError, pagination, response helper
│  │  │  ├─ app.ts                 # express app (টেস্টে import করা যায়)
│  │  │  └─ server.ts              # listen + graceful shutdown
│  │  ├─ test/                     # integration setup (test DB)
│  │  └─ Dockerfile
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
│  │  └─ Dockerfile
│  └─ mobile/                      # Expo (গ্রাহক + মিস্ত্রী একই অ্যাপে)
│     └─ src/
│        ├─ app/(auth)/ (customer)/ (worker)/   # লগইনের পর রোল দেখে আলাদা tab
│        ├─ features/
│        ├─ components/
│        ├─ lib/                   # api-client, secure-store, notifications
│        └─ theme/                 # রং, spacing, ফন্ট
├─ packages/
│  ├─ db/                          # prisma/schema.prisma · migrations/ · seed.ts
│  ├─ shared/                      # zod schema (request/response), enum, বাংলা লেবেল, OpenAPI জেনারেটর
│  └─ config/                      # tsconfig.base.json, eslint, prettier
├─ docs/
├─ .github/                        # workflows/ci.yml · CODEOWNERS · pull_request_template.md · ISSUE_TEMPLATE/
├─ docker-compose.yml              # লোকাল: mysql, redis, mailpit (ঐচ্ছিক)
├─ docker-compose.prod.yml         # সার্ভার: api, web, mysql, redis, nginx
├─ CLAUDE.md                       # সব AI-এর জন্য একই নিয়ম (AGENTS.md এটাকেই দেখাবে)
├─ turbo.json · pnpm-workspace.yaml · package.json
└─ .editorconfig · .nvmrc · .gitignore
```

```mermaid
flowchart TB
  subgraph Clients
    MOB[apps/mobile<br/>Expo · গ্রাহক + মিস্ত্রী]
    WEB[apps/web<br/>Next.js · পাবলিক + অ্যাডমিন + ওয়েব অ্যাপ]
  end
  subgraph Server[VPS · Docker Compose]
    NGX[Nginx · TLS] --> API[apps/api · Express /api/v1]
    NGX --> WEBSRV[Next.js server]
    API --> DB[(MySQL 8)]
    API --> RD[(Redis)]
    RD --> JOBS[BullMQ workers<br/>SMS · Push · রিমাইন্ডার]
  end
  MOB --> NGX
  WEB --> NGX
  API --> R2[(Cloudflare R2<br/>ছবি · NID প্রাইভেট)]
  JOBS --> SMS[SMS গেটওয়ে]
  JOBS --> EXPO[Expo Push]
  SHARED[[packages/shared<br/>zod + টাইপ]] -.-> API & WEB & MOB
```

---

## ৪. কোডিং নিয়ম

### নামকরণ

- ফাইল: `kebab-case` (`booking.service.ts`, `worker-card.tsx`)
- React কম্পোনেন্ট: `PascalCase`। হুক: `useXxx`।
- DB টেবিল আর কলাম: `snake_case` (Prisma-তে `@@map`/`@map`)। কোডে `camelCase`।
- Enum মান: `UPPER_SNAKE` (`IN_PROGRESS`)। ইউজার যা দেখবেন তার বাংলা লেবেল থাকবে `packages/shared/labels.ts`-এ।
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
- ফর্মে react-hook-form + zod, schema আসবে `packages/shared` থেকে।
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
Scope হিসেবে ব্যবহার হবে: `api`, `web`, `mobile`, `db`, `shared`, `ci`, `docs`।

### AI ব্যবহারের নিয়ম (`CLAUDE.md`-এ লেখা থাকবে)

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
| `packages/shared`            | schema শুধু যোগ করা হবে। বিদ্যমান field বদলানো breaking change, আলাদা PR আর তিনজনকে জানিয়ে        |
| route বা নেভিগেশন ফাইল       | প্রতিটা feature নিজের ফোল্ডারে। কেন্দ্রীয় ফাইলে শুধু এক লাইনের import                                |

---

## ৬. ধাপে ধাপে বাস্তবায়ন

প্রতিটা কাজে লেখা আছে কে করবেন, কী তৈরি হবে, আর কখন "শেষ" ধরা হবে।

### Phase A — ভিত্তি (Sprint 0, ~১ সপ্তাহ) · মালিক: মাহবুব

| #   | কাজ                                                                                                                                                                                                                                                            | কখন শেষ ধরা হবে                                           |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| A1  | রুটে `pnpm-workspace.yaml`, `turbo.json`, `package.json`। `git mv backend apps/api`, `frontend apps/web`, `mobile-app apps/mobile`। তিনটা lockfile বাদ দিয়ে একটা। `frontend/pnpm-workspace.yaml`-এর সেটিং রুটে নেওয়া। Expo-র Metro config মনোরেপো অনুযায়ী ঠিক করা | রুট থেকে `pnpm install` চলে। `pnpm dev`-এ তিনটা app চালু হয় |
| A2  | রুটে শেয়ার্ড tsconfig (`strict`, `noUncheckedIndexedAccess`), ESLint flat config, Prettier                                                                                                                                                                       | `pnpm lint` আর `pnpm typecheck` সব জায়গায় পাস করে         |
| A3  | Husky + lint-staged + commitlint, `.editorconfig`, `.nvmrc` (Node 24), `packageManager` ঠিক করা                                                                                                                                                                | ভুল commit মেসেজ দিলে আটকে যায়                             |
| A4  | `docker-compose.yml`-এ MySQL 8 + Redis, `.env.example`                                                                                                                                                                                                         | `docker compose up -d`-এর পর DB-তে কানেক্ট করা যায়         |
| A5  | `CLAUDE.md` (রুট), `apps/*/AGENTS.md` থেকে লিংক। `CODEOWNERS`, PR আর Issue template                                                                                                                                                                             | GitHub-এ PR খুললে template আসে                             |
| A6  | GitHub Actions `ci.yml`: install (pnpm cache) → lint → typecheck → test → build। turbo দিয়ে শুধু বদলানো অংশ চলবে                                                                                                                                                 | একটা ডেমো PR-এ CI সবুজ                                     |
| A7  | Branch protection চালু, Renovate (সপ্তাহে একবার, minor আপডেটগুলো একসাথে)                                                                                                                                                                                          | `main`-এ সরাসরি push করা যায় না                           |
| A8  | `docs/AUDIT.md`: আগের অবস্থা আর কী বদলানো হলো                                                                                                                                                                                                                   | —                                                         |

### Phase B — Backend কাঠামো আর ডাটাবেস (Sprint 1, ~২ সপ্তাহ) · শিহাব + মাহবুব

| #   | কাজ                                                                                                                                                              | মালিক         | কখন শেষ ধরা হবে                                |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ---------------------------------------------- |
| B1  | `apps/api` সাজানো: `config/env.ts` (zod), `lib/logger` (pino), `app.ts`/`server.ts` আলাদা, graceful shutdown, `build`/`start` script। ডেমো `/` আর `/profile` বাদ | শিহাব         | `pnpm --filter api build && start` চলে         |
| B2  | Middleware: helmet, CORS (শুধু অনুমোদিত origin), JSON body সীমা ১MB, `requestId`, `errorHandler` (`AppError`), `validate(zodSchema)`, `notFound`                    | শিহাব         | ভুল ইনপুটে ৪০০ আর একই error ফরম্যাট (টেস্টে যাচাই) |
| B3  | `GET /health` (process চালু আছে কিনা) আর `GET /ready` (DB আর Redis-এর সাথে যোগাযোগ)                                                                               | শিহাব         | Docker healthcheck এগুলো ব্যবহার করে             |
| B4  | `packages/db`: Prisma schema, গল্পের ১৯টা টেবিল। FK, unique আর index ঠিকঠাক। প্রথম migration আর `seed.ts` (বিভাগ, ফুলবাড়িয়ার এলাকা, একজন অ্যাডমিন, নকল মিস্ত্রী)       | মাহবুব         | `pnpm db:migrate && pnpm db:seed` চলে          |
| B5  | `packages/shared`: enum, বাংলা লেবেল, pagination আর error schema। OpenAPI জেনারেটর → `/api/v1/docs`-এ Swagger UI                                                 | মাহবুব + শিহাব | Swagger পেজ খোলে                               |
| B6  | Vitest + Supertest সেটআপ, আলাদা টেস্ট ডাটাবেস (CI-তে MySQL service)                                                                                               | শিহাব         | CI-তে integration টেস্ট চলে                     |

**গুরুত্বপূর্ণ index:** `users(phone)` unique · `workers(worker_code)` unique · `workers(verification_status, availability)` · `worker_skills(skill_id, worker_id)` · `worker_areas(area_id, worker_id)` · `bookings(customer_id, created_at)` · `bookings(worker_id, status)` · `bookings(status, created_at)` · `commissions(worker_id, status)` · `notifications(user_id, read_at)` · `reviews(booking_id)` unique

### Phase C — লগইন আর অনুমতি (Sprint 2) · শিহাব (API), সাকিব (UI)

- **API:** `POST /auth/otp/request` → `POST /auth/otp/verify` → access token (১৫ মিনিট, `jose`) + refresh token (৩০ দিন, ঘোরানো হয়, DB-তে হ্যাশ রাখা)। `POST /auth/refresh`, `POST /auth/logout`, `GET/PATCH /me`।
- **OTP:** ৬ অঙ্ক, bcrypt হ্যাশ, মেয়াদ ৫ মিনিট, সর্বোচ্চ ৫ বার চেষ্টা। প্রতি নম্বরে ৬০ সেকেন্ডে ১টা, ঘণ্টায় ৫টা। প্রতি IP-তেও সীমা। SMS যাবে BullMQ দিয়ে। dev মোডে OTP শুধু লগে দেখাবে।
- **RBAC:** `authorize('ADMIN')`-এর মতো middleware। মালিকানা যাচাই service-এ হবে (মিস্ত্রী শুধু নিজের বুকিং দেখবেন)।
- **অ্যাডমিন লগইন:** ফোন + OTP, সাথে পাসওয়ার্ড (argon2/bcrypt)। পরের রিলিজে TOTP।
- **Web:** টোকেন থাকবে httpOnly + Secure + SameSite=Lax cookie-তে। Next.js server-এর মধ্য দিয়ে API-তে যাবে (BFF), তাই browser-এ টোকেন খোলা থাকবে না। ফর্মে CSRF token।
- **Mobile:** টোকেন `expo-secure-store`-এ, 401 পেলে নিজে থেকে refresh।
- **UI:** লগইন স্ক্রিন, OTP দেওয়ার স্ক্রিন, রোল বাছাই (প্রথমবার), রোল অনুযায়ী নেভিগেশন।
- **টেস্ট:** OTP-র মেয়াদ, ভুল কোড, rate limit, refresh ঘোরানো, ভুল রোলে ৪০৩।

### Phase D — মিস্ত্রী, বিভাগ, এলাকা (Sprint 3–4)

| API (শিহাব)                                                                                                                                         | Web/Mobile (সাকিব)                                     |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `GET /skills`, `GET /areas`                                                                                                                         | বিভাগ আর এলাকা বাছাইয়ের UI                             |
| `POST /uploads/presign` (ধরন: jpeg/png/webp/mp4, সাইজের সীমা, NID প্রাইভেট bucket-এ)                                                                 | ছবি তোলা বা বাছা, ছোট করা, সরাসরি R2-এ আপলোড           |
| `POST /workers/apply`, `PATCH /workers/me`, `PATCH /workers/me/availability`                                                                        | মিস্ত্রী নিবন্ধন wizard (ধাপে ধাপে), অনলাইন/ব্যস্ত/ছুটি সুইচ  |
| `POST/DELETE /workers/me/portfolio`                                                                                                                 | "আমার দক্ষতা ও কাজের ছবি"                               |
| `GET /workers?skill=&area=&online=&sort=rating&cursor=`                                                                                             | মিস্ত্রী খোঁজা আর তালিকা (ফিল্টার bottom sheet)            |
| `GET /workers/:id`, `GET /workers/:id/reviews`                                                                                                      | মিস্ত্রীর প্রোফাইল (মোবাইল আর SEO পেজ)                    |
| `GET /workers/me/dashboard`                                                                                                                         | মিস্ত্রীর ড্যাশবোর্ড (চারটা কার্ড, স্ক্রিনশট অনুযায়ী)          |
| Admin: `GET /admin/workers?status=`, `POST /admin/workers/:id/approve\|reject\|suspend\|block`, `GET /admin/workers/:id/nid` (Audit Log-এ লেখা হবে) | অ্যাডমিন: আবেদনের তালিকা, NID দেখা, অনুমোদন বা প্রত্যাখ্যান |

`worker_code` (`M247-001`) তৈরি হবে অনুমোদনের সময়, transaction-এর ভেতরে একটা counter থেকে।

### Phase E — বুকিং (Sprint 5–6) · সবচেয়ে গুরুত্বপূর্ণ

- **অবস্থা বদলানোর নিয়ম এক জায়গায়:** `bookings/booking-state.ts`-এ লেখা থাকবে কোন অবস্থা থেকে কোথায় যাওয়া যায়, আর কে নিতে পারবে সেই পদক্ষেপ। ভুল পদক্ষেপে `409`।
- **API:** `POST /bookings` · `GET /bookings` (রোল অনুযায়ী) · `GET /bookings/:id` · `/cancel` · Admin `/assign` · Worker `/accept` `/reject` `/start` (আগের ছবি) `/complete` (বিল + পরের ছবি) · Customer `/confirm` `/dispute`
- প্রতিটা পরিবর্তনে `booking_status_logs` + notification-এর কাজ queue-তে + socket event। সব একসাথে transaction-এ।
- একই মিস্ত্রীকে একই সময়ে দুটো বুকিং দেওয়া ঠেকাতে assign-এর সময় সারি লক করে (`SELECT … FOR UPDATE`) যাচাই।
- **UI:** বুকিং ফর্ম (ম্যাপে পিন, ছবি, সময়), "আমার বুকিং", বুকিংয়ের টাইমলাইন, মিস্ত্রীর "নতুন বুকিং" আর গ্রহণ/প্রত্যাখ্যান, কাজ শুরু আর শেষ করার ফ্লো, গ্রাহকের নিশ্চিত করা আর রেটিং।
- **Admin:** বুকিং টেবিল (ফিল্টার, অবস্থা), বরাদ্দের dialog (ওই বিভাগ, এলাকা আর সময়ে ফাঁকা মিস্ত্রীদের তালিকা)।
- **টেস্ট:** প্রতিটা বৈধ আর অবৈধ অবস্থা পরিবর্তন, অন্যের বুকিং ছুঁলে ৪০৩, দুজন একসাথে assign করলে কী হয়।

### Phase F — পেমেন্ট, কমিশন, রেটিং (Sprint 7)

- `CONFIRMED` হলে একই transaction-এ: `payments` রেকর্ড + `commissions` (হার = বিভাগের হার, না থাকলে ডিফল্ট) + মিস্ত্রীর `avg_rating` আর `total_jobs` আপডেট।
- নগদে দিলে কমিশন `DUE` হবে। মিস্ত্রী বিকাশে TrxID দিয়ে `POST /commissions/settlements` → অ্যাডমিন যাচাই করে `PAID`।
- BullMQ cron প্রতিদিন: বকেয়া > ৳৫,০০০ বা ৩০ দিন পার হলে রিমাইন্ডার, আর অ্যাডমিনকে তালিকা।
- `POST /bookings/:id/review` (একটা বুকিংয়ে একটাই রিভিউ, শুধু `CONFIRMED` হলে)।
- **UI:** "আয় ও পেমেন্ট হিসাব", "কমিশন ও বকেয়া", "গ্রাহকের রেটিং"। অ্যাডমিনের কমিশন সেটিং আর বকেয়া আদায়ের পেজ।
- টাকা সংক্রান্ত প্রতিটা পরিবর্তন `audit_logs`-এ (আগের আর পরের মান)।

### Phase G — নোটিফিকেশন, অভিযোগ, রিপোর্ট (Sprint 8)

- `push_tokens` + Expo Push (BullMQ দিয়ে, ব্যর্থ হলে আবার চেষ্টা)। অ্যাপের ভেতরে notification তালিকা, পড়া হলে চিহ্ন।
- Socket.IO: প্রতিটা ইউজারের নিজস্ব room-এ বুকিংয়ের আপডেট। socket-এ ঢোকার সময় JWT যাচাই।
- অভিযোগ: `POST /complaints`, অ্যাডমিনের নিষ্পত্তি ফ্লো, বুকিং `DISPUTED` থেকে বের হওয়া।
- রিপোর্ট: `GET /admin/reports/:type?from=&to=&format=xlsx|pdf` (বুকিং, আয়, কমিশন, মিস্ত্রী)। বড় রিপোর্ট queue-তে বানিয়ে ডাউনলোড লিংক।
- `GET /admin/stats` (ড্যাশবোর্ডের চার্ট) আর `GET /admin/audit-logs`।

### Phase H — পাবলিক ওয়েবসাইট (Sprint 8, সমান্তরালে) · সাকিব

ল্যান্ডিং, সেবার বিভাগ, কীভাবে কাজ করে, মিস্ত্রী হিসেবে যোগ দিন, অ্যাপ ডাউনলোড, যোগাযোগ, **Privacy Policy, Terms** (Play Store-এর জন্য বাধ্যতামূলক)। মিস্ত্রীর প্রোফাইল পেজে SEO metadata, sitemap আর OG ইমেজ।

### Phase I — QA আর নিরাপত্তা যাচাই (Sprint 9)

- Playwright E2E (web): লগইন → বুকিং → অ্যাডমিন বরাদ্দ → নিশ্চিত করা।
- মোবাইল: কম দামি Android ফোনে হাতে টেস্ট করার চেকলিস্ট, দুর্বল নেটওয়ার্কেও।
- নিচের নিরাপত্তা চেকলিস্ট পুরোটা দেখা, `pnpm audit`, OWASP ZAP baseline স্ক্যান।
- লোড টেস্ট: এক মিনিটে ১০০টা বুকিং তৈরি (k6 বা autocannon)। ধীর কুয়েরির লগ দেখা।

### Phase J — ডিপ্লয় আর রিলিজ (Sprint 10)

- VPS: Docker Compose (api, web, mysql, redis, nginx), Let's Encrypt দিয়ে TLS, `ufw` firewall। MySQL বাইরে থেকে দেখা যাবে না।
- CD: `main`-এ merge হলে staging-এ ডিপ্লয়। `v*` ট্যাগ দিলে production-এ। ছবি রাখা হবে GHCR-এ। migration (`prisma migrate deploy`) চলবে ডিপ্লয়ের আগে।
- ব্যাকআপ: প্রতিদিন `mysqldump` → R2-এ, ৩০ দিন রাখা। **প্রতি মাসে একবার ব্যাকআপ থেকে restore করে দেখা।**
- মনিটরিং: Sentry (api, web, mobile), Uptime Kuma (`/health`), pino লগ ফাইলে + logrotate।
- মোবাইল: EAS Build → প্রথমে Play Console-এর internal testing, তারপর closed testing, তারপর production।

### Phase K — ফুলবাড়িয়ায় লঞ্চ

২০–৩০ জন মিস্ত্রীকে আগে থেকে নিবন্ধন আর যাচাই করে রাখা, সাপোর্টের ফোন নম্বর চালু, প্রথম দুই সপ্তাহ প্রতিদিন এরর আর ফিডব্যাক দেখা।

---

## ৭. নিরাপত্তা চেকলিস্ট (OWASP ASVS Level 1 ভিত্তিক)

- [ ] সব ইনপুট zod দিয়ে যাচাই (body, query, params)
- [ ] কাঁচা SQL নেই। দরকার হলে শুধু Prisma-র `$queryRaw` টেমপ্লেট (parameterized)
- [ ] helmet হেডার, CORS-এ শুধু অনুমোদিত origin, web-এ CSP
- [ ] OTP আর লগইনে rate limit (Redis store)
- [ ] JWT: ছোট মেয়াদ, `alg` নির্দিষ্ট, refresh ঘোরানো আর পুরনোটা বাতিল
- [ ] প্রতিটা endpoint-এ রোল যাচাই আর মালিকানা যাচাই (IDOR টেস্ট)
- [ ] NID নম্বর AES-256-GCM দিয়ে এনক্রিপ্ট (চাবি env-এ)। NID ছবি প্রাইভেট bucket-এ, ৫ মিনিটের signed URL। প্রতিবার দেখা Audit Log-এ
- [ ] ফাইল আপলোডে MIME আর সাইজ যাচাই, নাম randomize, EXIF (লোকেশন) মুছে দেওয়া
- [ ] লগে কখনো OTP, টোকেন, NID বা পুরো ফোন নম্বর থাকবে না (pino `redact`)
- [ ] Secret শুধু env-এ, GitHub Actions secrets-এ। `.env` gitignore-এ
- [ ] প্রতি সপ্তাহে Renovate আর `pnpm audit` CI-তে
- [ ] এরর রেসপন্সে stack trace থাকবে না (production)

---

## ৮. টেস্টিং পরিকল্পনা

| স্তর             | টুল                                                              | কী টেস্ট হবে                                                    | লক্ষ্য                                |
| --------------- | --------------------------------------------------------------- | -------------------------------------------------------------- | ----------------------------------- |
| Unit            | Vitest                                                          | booking state machine, কমিশনের হিসাব, টাকার ফরম্যাট, zod schema | ব্যবসায়িক লজিকের ৯০%+                |
| Integration/API | Vitest + Supertest + টেস্ট MySQL                                 | প্রতিটা endpoint, auth, RBAC, ভুল ইনপুট                           | প্রতিটা route-এর ভালো আর খারাপ দুই পথ |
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

---

## ১০. ডকুমেন্টেশন (`docs/` + রুট)

| ফাইল                            | কী থাকবে                                                   | কখন               |
| ------------------------------- | ---------------------------------------------------------- | ----------------- |
| `README.md`                     | প্রজেক্ট কী, ৫ মিনিটে চালু করার নির্দেশনা                      | Phase A           |
| `CONTRIBUTING.md`               | branch, commit, PR, রিভিউ, AI-এর নিয়ম                      | Phase A           |
| `docs/DEVELOPMENT_GUIDE.md`     | লোকাল সেটআপ, script, ডিবাগ                                 | Phase A           |
| `docs/ENVIRONMENT_VARIABLES.md` | প্রতিটা env-এর কাজ আর উদাহরণ                                | Phase A–B         |
| `docs/ARCHITECTURE.md`          | উপরের ডায়াগ্রাম, module-এর সীমানা, ADR (সিদ্ধান্তের রেকর্ড)    | Phase B           |
| `docs/DATABASE.md`              | ER ডায়াগ্রাম (Mermaid), index, migration-এর নিয়ম            | Phase B           |
| `docs/API_DOCUMENTATION.md`     | কনভেনশন + Swagger লিংক (endpoint-এর বিস্তারিত OpenAPI থেকে) | Phase B থেকে চলবে |
| `docs/DEPLOYMENT.md`            | সার্ভার সেটআপ, ডিপ্লয়, rollback, backup/restore              | Phase J           |
| `docs/AUDIT.md`                 | শুরুর অবস্থা আর কী বদলানো হলো                                 | Phase A           |

---

## ১১. ঝুঁকির তালিকা

| ঝুঁকি                                             | প্রভাব    | কীভাবে কমাবো                                                      |
| ----------------------------------------------- | -------- | ----------------------------------------------------------------- |
| মনোরেপোতে সরানোর সময় কারো কাজ হারানো বা কনফ্লিক্ট | মাঝারি   | আগে সব branch merge, `git mv` দিয়ে ইতিহাস রাখা, এক দিনের মধ্যে শেষ |
| মনোরেপোতে Expo-র Metro ঝামেলা                   | মাঝারি   | Expo-র মনোরেপো গাইড মানা, A1-এ অ্যান্ড্রয়েডে চালিয়ে দেখা             |
| API contract বদলালে frontend ভেঙে যাওয়া         | বেশি     | শেয়ার্ড zod, OpenAPI থেকে টাইপ, breaking change-এ আলাদা PR         |
| AI-এর লেখা কোডের মান অসমান                      | মাঝারি   | `CLAUDE.md`, lint, রিভিউ বাধ্যতামূলক, ছোট PR                        |
| SMS খরচ বা OTP দিয়ে আক্রমণ                       | মাঝারি   | rate limit, প্রতিদিনের SMS সীমা, খরচের অ্যালার্ট                     |
| NID ফাঁস হওয়া                                    | খুব বেশি  | এনক্রিপশন, প্রাইভেট bucket, শুধু অ্যাডমিন, Audit Log                   |
| কমিশন আদায় না হওয়া                              | ব্যবসায়িক | বকেয়ার সীমা, রিমাইন্ডার, সাময়িক নিষ্ক্রিয় করা                        |
| একটা VPS বন্ধ হয়ে যাওয়া                          | মাঝারি   | রোজ ব্যাকআপ, restore-এর মহড়া, uptime অ্যালার্ট                       |

---

## ১২. "শেষ" বলতে যা বোঝাবে (Definition of Done)

একটা Issue বন্ধ হবে তখনই, যখন:

- [ ] কোড `CLAUDE.md`-এর নিয়ম মেনে লেখা
- [ ] lint, typecheck আর test CI-তে সবুজ
- [ ] নতুন বা বদলানো লজিকের জন্য টেস্ট আছে
- [ ] API বদলালে `packages/shared` আর OpenAPI আপডেট
- [ ] UI-তে loading, empty আর error অবস্থা আছে, মোবাইলের সাইজে দেখা হয়েছে
- [ ] env বা DB বদলালে ডকুমেন্টেশন আপডেট
- [ ] CODEOWNER approve করেছেন

---

## ১৩. সময়সূচি (আনুমানিক)

প্রতি sprint দুই সপ্তাহের। Sprint 1-এর পর গতি দেখে সময়সূচি ঠিক করা হবে।

| Sprint      | মাহবুব                          | শিহাব                      | সাকিব                                   |
| ----------- | ------------------------------ | -------------------------- | --------------------------------------- |
| 0 (১ সপ্তাহ) | Phase A                        | স্থানীয় সেটআপ, B1 শুরু        | Figma-তে মূল স্ক্রিন, ডিজাইন token         |
| 1           | DB schema, shared, Swagger     | B1–B3, B6                  | UI kit (web + mobile), লেআউট, MSW       |
| 2           | রিভিউ, SMS গেটওয়ে              | Auth আর RBAC               | লগইন আর OTP-র UI                        |
| 3–4         | আপলোড আর R2, অ্যাডমিন রিভিউ     | মিস্ত্রী আর ক্যাটালগের API    | নিবন্ধন, খোঁজা, প্রোফাইল, অ্যাডমিনের অনুমোদন |
| 5–6         | booking state machine-এর রিভিউ | বুকিংয়ের API                | বুকিংয়ের পুরো UI (৩টা রোল)                |
| 7           | কমিশনের নিয়ম আর audit          | পেমেন্ট আর কমিশন            | আয়, বকেয়া আর রেটিংয়ের স্ক্রিন             |
| 8           | মনিটরিং আর staging             | নোটিফিকেশন, অভিযোগ, রিপোর্ট | পাবলিক সাইট, নোটিফিকেশন                 |
| 9           | নিরাপত্তা যাচাই, লোড টেস্ট       | বাগ ঠিক করা                | E2E, ডিভাইসে টেস্ট                       |
| 10          | production আর backup           | রিলিজ সাপোর্ট               | Play Store রিলিজ                        |

মোট প্রায় **২০–২২ সপ্তাহ**, তারপর ফুলবাড়িয়ায় লঞ্চ।
