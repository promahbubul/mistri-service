# টিম গাইড — কে কী করবেন, AI-কে কীভাবে বলবেন

> পড়বেন: মাহবুব, সাকিব, শিহাব। প্রথম দিনে সবাই একসাথে বসে পড়বেন।

## ১. প্রথম মিটিংয়ে মাহবুব যা বলবেন (৩০ মিনিট)

1. **প্রজেক্ট কী:** [PROJECT_STORY.md](PROJECT_STORY.md)-এর গল্পটা একসাথে পড়া (১০ মিনিট)।
2. **কে কী করবেন:**
   - **মাহবুব:** কাঠামো, ডাটাবেস, শেয়ার্ড schema, CI, ডিপ্লয়, সবার কোড রিভিউ
   - **শিহাব:** শুধু `apps/api` (Express)
   - **সাকিব:** `apps/web` (Next.js) আর `apps/mobile` (Expo)
3. **তিনটা সোনালি নিয়ম:**
   - **API আগে:** শিহাব আর মাহবুব `packages/shared`-এ schema ঠিক করবেন। সাকিব সেটা দেখে MSW-র নকল ডাটা দিয়ে UI বানাবেন। কাউকে কারো জন্য বসে থাকতে হবে না।
   - **নিজের ফোল্ডারে থাকুন:** অন্যের অংশে কিছু বদলাতে হলে আগে তাঁকে জানাতে হবে।
   - **ছোট PR, রোজ rebase:** একটা Issue মানে একটা branch, মানে একটা PR, ১–২ দিনের কাজ।
4. **AI-এর নিয়ম:** রিপোর রুটের [AGENTS.md](../AGENTS.md) (Claude Code পড়ে `CLAUDE.md` হয়ে) সব AI নিজে থেকেই পড়বে। এর বাইরে কিছু করতে বলবেন না।
5. **সবাই সেটআপ করে নেবেন:** Node 24, `corepack enable`, TiDB Cloud-এ নিজের ডাটাবেস (`mistri_dev_<নাম>`), VS Code + ESLint + Prettier extension, GitHub-এ 2FA।
6. **GitHub username দিন:** `CODEOWNERS` ফাইলে বসানোর জন্য।

## ২. প্রতিদিনের কাজের ধারা (সবার জন্য)

```bash
git switch main && git pull --rebase
git switch -c feat/<issue-no>-short-name
# AI দিয়ে কাজ → নিজে চালিয়ে দেখুন
pnpm lint && pnpm typecheck && pnpm test
git commit -m "feat(api): ..."          # commitlint যাচাই করবে
git push -u origin HEAD                  # GitHub-এ PR খুলুন, template পূরণ করুন
```

- সকালে ১০ মিনিটের stand-up (কাল কী করলাম, আজ কী করব, কোথায় আটকে আছি)। WhatsApp-এ লিখে দিলেও হবে।
- PR খুললে CODEOWNER **২৪ ঘণ্টার মধ্যে** রিভিউ করবেন।
- `main`-এ কেউ সরাসরি push করবেন না।

## ৩. AI-কে কাজ দেওয়ার সাধারণ টেমপ্লেট

প্রতিটা কাজে এই কাঠামোয় বলবেন। বাংলায় বা ইংরেজিতে, দুটোই চলবে।

```
Read AGENTS.md, then docs/IMPLEMENTATION_PLAN.md section <X>.

Task: <Issue #NN — এক লাইনে কী বানাতে হবে>
Scope: only files under <apps/api/src/modules/xxx> (and tests). Do not touch other folders.
Acceptance criteria:
- <কখন কাজ শেষ ধরা হবে, ১>
- <২>

First show me a short plan (files to create/change). Wait for my OK.
After coding: run lint, typecheck and tests, and paste the real results.
```

**AI-কে কখনো এভাবে বলবেন না:** "পুরো প্রজেক্ট বানিয়ে দাও", "সব ঠিক করে দাও", "যা ভালো মনে হয় করো"। AI তখন অন্যদের ফোল্ডারেও হাত দেবে, আর কনফ্লিক্ট হবে।

**কাজ শেষে নিজের PR-এর রিভিউ (Claude Code-এ):** `/code-review`। তারপর মানুষের রিভিউ।

---

## ৪. মাহবুবের কাজ আর AI prompt

### Prompt M1 — মনোরেপো (Phase A1) ✅ করা হয়েছে

```
Read AGENTS.md and docs/IMPLEMENTATION_PLAN.md sections 3 and 6 (Phase A1).
Task: convert this repo into a pnpm workspace + Turborepo monorepo.
- git mv backend → apps/api, frontend → apps/web, mobile-app → apps/mobile (keep history).
- Root package.json (packageManager pnpm), pnpm-workspace.yaml (apps/*, packages/*), turbo.json with dev/build/lint/typecheck/test tasks.
- Remove the 3 per-app lockfiles and create one root lockfile. Move settings from frontend/pnpm-workspace.yaml to the root.
- Configure Expo Metro for the monorepo according to the Expo docs for the installed SDK version.
- Rename the mobile app: name "Mistri 24/7", slug "mistri247", scheme "mistri247". Delete apps/mobile/LICENSE (it is Expo's template license).
Do not change app source code beyond what the move requires.
Show the plan first. After: run pnpm install, and start api, web and mobile (web target) to prove they boot. Report the results.
```

### Prompt M2 — কোডের মান আর CI (Phase A2, A3, A5, A6) ✅ করা হয়েছে

```
Read AGENTS.md and IMPLEMENTATION_PLAN.md Phase A.
Task: add root tooling (tsconfig.base.json with strict + noUncheckedIndexedAccess, per-app ESLint flat config, Prettier),
Husky + lint-staged + commitlint (conventional, scopes: api, web, mobile, db, shared, config, ci, docs, deps, repo), .editorconfig, .nvmrc (24),
.github/CODEOWNERS (owners from AGENTS.md; usernames: <sakib>, <shihab>), pull_request_template.md, issue templates (feature, bug),
and .github/workflows/ci.yml (pnpm cache, format:check, turbo lint/typecheck/test/build).
Fix any lint or type errors this introduces in existing code, without changing behaviour.
Show the plan first. Run everything locally and report.
```

### Prompt M3 — ডাটাবেস (Phase B4) ✅ করা হয়েছে

```
Read AGENTS.md, PROJECT_STORY.md section 7 and IMPLEMENTATION_PLAN.md Phase B4 (including the index list).
Task: packages/db with Prisma 7 (MySQL provider) against TiDB Cloud, .env.example (no Docker, no Redis).
Create packages/db with the Prisma schema for all tables (22 in the end): snake_case @map, FKs with explicit onDelete,
unique constraints and indexes from the plan, money as Int (poisha), enums from the story.
Add seed.ts: skills, Fulbaria areas, 1 admin, 5 fake workers (fake data only).
Show me the schema for review BEFORE creating the migration.
```

### Prompt M4 — Shared contract (Phase B5) ✅ করা হয়েছে

```
Read AGENTS.md and IMPLEMENTATION_PLAN.md sections 4 and B5.
Task: create packages/shared with enums (roles, booking status, worker status, availability, payment method),
Bangla labels for each enum value, common zod schemas (pagination, error response, phone E.164 BD),
and OpenAPI generation with @asteasolutions/zod-to-openapi, so apps/api can serve Swagger UI at /api/v1/docs.
Export types for web and mobile. Show the plan first.
```

### Prompt M5 — ডকুমেন্ট আপডেট ✅ করা হয়েছে

Docker আর Redis বাদ দেওয়ার পর `IMPLEMENTATION_PLAN.md`, `TECH_STACK.md` আর এই গাইড নতুন সিদ্ধান্ত অনুযায়ী ঠিক করা, আর M6–M9-এর prompt যোগ করা।

### Prompt M6 — Auth-এর shared schema (Phase C, শিহাবের S2-এর আগে) ✅ করা হয়েছে, পরে OTP বাদ দিয়ে পাসওয়ার্ডে বদলানো (PR #10)

```
Read AGENTS.md, packages/shared/README.md and IMPLEMENTATION_PLAN.md Phase C.
Task: add the auth contract to packages/shared (new file src/auth.ts, exported from the index):
- otpRequestBody { phone }, otpVerifyBody { phone, code (6 digits) }, refreshBody { refreshToken } (mobile only; web uses the cookie)
- authTokensResponse { accessToken, accessTokenExpiresAt, refreshToken?, user }
- meResponse (id, phone, name, role, avatarUrl, createdAt) and updateMeBody (name, avatarUrl; all optional, at least one)
- Bangla validation messages. Register each schema with .meta({ id }) so it shows in OpenAPI.
- New error codes in API_ERROR_CODES only if needed (OTP_EXPIRED, OTP_INVALID, OTP_RATE_LIMITED); adding is fine, never rename.
Tests for valid and invalid inputs. Additive change only. Show the schema list first and wait for my OK.
```

শেষ হলে শিহাব আর সাকিবকে জানাবেন: "auth schema `@mistri/shared`-এ আছে, S2 আর K2 শুরু করা যায়।"

### Prompt M7 — SMS গেটওয়ে বাছাই (সিদ্ধান্ত D6) ⏸️ করা হয়েছে, পরে স্থগিত (OTP বাদ, সিদ্ধান্ত 0002)

```
Read IMPLEMENTATION_PLAN.md section 2 (D6) and Phase C.
Task: write docs/decisions/0001-sms-gateway.md comparing SSL Wireless and BulkSMSBD (and one more Bangladeshi option if relevant):
price per SMS (masking and non-masking), OTP delivery speed, sender ID / masking approval process, REST API shape, sandbox,
minimum recharge, and how to read delivery status. Cite the official pages with dates. End with a recommendation.
Do not write code. Do not sign up or contact any provider.
```

খরচের কারণে OTP বাদ দেওয়া হয়েছে, তাই এখন `lib/sms` লাগবে না।

### Prompt M8 — আপলোড আর R2-এর নিয়ম (Phase D-র আগে) ✅ করা হয়েছে

> R2 পরে বাদ, এখন Cloudinary ([0005](decisions/0005-cloudinary-uploads.md))। shared-এর contract পরের PR-এ বদলাবে।

```
Read AGENTS.md, IMPLEMENTATION_PLAN.md Phase D and the security checklist.
Task: add the uploads contract to packages/shared: presignUploadBody (purpose: AVATAR | NID | PORTFOLIO | BOOKING_BEFORE | BOOKING_AFTER,
contentType, sizeBytes), presignUploadResponse (uploadUrl, key, expiresAt), and per-purpose limits (allowed MIME types, max size)
as exported constants so api, web and mobile use the same numbers. NID goes to the private bucket.
Also write docs/STORAGE.md: bucket layout, key naming (random, no user data), signed URL lifetimes, EXIF stripping.
Additive change only. Show the plan first.
```

### Prompt M9 — বুকিংয়ের অবস্থা বদলের টেবিল (Phase E-র আগে) ✅ করা হয়েছে

```
Read PROJECT_STORY.md section 5 and IMPLEMENTATION_PLAN.md Phase E.
Task: add packages/shared/src/booking-transitions.ts: a pure, typed table (from status × action → to status, allowed roles)
plus canTransition(from, action, role). No I/O. Exhaustive tests for every valid and invalid pair.
apps/api (S4) will import it so the server, web and mobile agree on which buttons to show.
Show the table for review before writing code.
```

পরের কাজগুলো (prompt পরে লেখা হবে): কমিশনের নিয়ম আর audit (Sprint 7), মনিটরিং আর staging (Sprint 8), নিরাপত্তা যাচাই আর লোড টেস্ট (Sprint 9), production, ব্যাকআপ আর `docs/DEPLOYMENT.md` (Sprint 10), `docs/AUDIT.md` (A8)।

**মাহবুবের রিভিউ চেকলিস্ট:** ফোল্ডারের নিয়ম মানা হয়েছে · কোনো secret বা `any` নেই · টেস্ট আছে · migration-এ কিছু মুছে ফেলা হচ্ছে না · shared schema-য় breaking change নেই।

---

## ৫. শিহাবের কাজ (Backend) আর AI prompt

শিহাবকে বলবেন: "তুমি শুধু `apps/api`-তে কাজ করবে। schema বা DB বদলাতে হলে আমাকে (মাহবুব) বলবে। প্রতিটা endpoint-এর সাথে Supertest-এ ভালো আর খারাপ দুই পথের টেস্ট থাকতে হবে।"

### Prompt S1 — API-র ভিত্তি (B1–B3, B6)

```
Read AGENTS.md and IMPLEMENTATION_PLAN.md Phase B (B1, B2, B3, B6).
Task: restructure apps/api: src/config/env.ts (zod-validated env, fail fast), src/lib/logger.ts (pino with redact for
authorization, password, nid, phone), app.ts (exports the express app) and server.ts (listen + graceful shutdown on SIGTERM).
Middlewares: helmet, cors (origins from env), json limit 1mb, requestId, validate(zodSchema), notFound, errorHandler with an AppError class
and the error format from AGENTS.md. Add GET /health and GET /ready (checks the DB with SELECT 1). Remove the demo "/" and "/profile" routes.
Use createPrismaClient from @mistri/db (one client per process). Serve Swagger UI at /api/v1/docs from
generateOpenApiDocument() in @mistri/shared/openapi (finishes task B5). Tests run against the mistri_test database.
Add build/start/test scripts, plus Vitest + Supertest with tests for health, 404 format and validation error format.
Scope: apps/api only. Show the plan first, then run lint/typecheck/test and report.
```

### Prompt S2 — পাসওয়ার্ড লগইন আর RBAC (Phase C)

```
Read AGENTS.md, docs/decisions/0002-password-login.md, IMPLEMENTATION_PLAN.md Phase C and the security checklist (section 7).
Task: modules/auth: POST /auth/register, POST /auth/login, POST /auth/refresh, POST /auth/logout;
modules/users: GET/PATCH /me, POST /me/password; admin: POST /admin/users/:id/reset-password (writes audit_logs).
Passwords: bcryptjs (cost 10+). Same INVALID_CREDENTIALS message for unknown phone and wrong password (also compare against a
dummy hash so timing does not leak). After LOGIN_MAX_FAILED_ATTEMPTS lock for LOGIN_LOCK_MINUTES (users.failed_login_count,
locked_until; reset on success). Per-IP rate limit with express-rate-limit. No SMS.
Admin reset: random temporary password shown once, never logged; sets must_change_password; revoke all refresh tokens.
Password change also revokes all other refresh tokens.
Tokens: jose, access 15 min, refresh 30 days, rotated, stored hashed, reuse detection revokes the family.
Middlewares authenticate() and authorize(...roles).
Tests: register + duplicate phone 409, wrong password, lock after 5 failures, mustChangePassword flow, refresh rotation,
password change revokes sessions, 401 without token, 403 wrong role.
Use the request/response schemas from @mistri/shared (added by Mahbub in M6). If one is missing, ask Mahbub; do not edit packages/shared.
```

### Prompt S3 — মিস্ত্রী module (Phase D)

```
Read AGENTS.md, PROJECT_STORY.md chapter 1–2 and IMPLEMENTATION_PLAN.md Phase D.
Task: implement the API endpoints listed in Phase D (catalog, uploads/sign for Cloudinary per docs/STORAGE.md, workers, admin worker approval).
worker_code M247-001 is generated on approval inside a transaction. NID number is encrypted with AES-256-GCM.
GET /admin/workers/:id/nid returns 5-min signed URLs and writes audit_logs. Search uses cursor pagination and the planned indexes. Avoid N+1 (use include/select).
Tests per endpoint, including IDOR (a worker editing another worker → 403).
```

### Prompt S4 — বুকিং (Phase E)

```
Read AGENTS.md, PROJECT_STORY.md section 5 (status flow) and IMPLEMENTATION_PLAN.md Phase E.
Task: modules/bookings. The transition table already exists: canTransition() / availableActions() from @mistri/shared
(booking-transitions.ts, read its header for what YOU must still check: ownership, photos, finalAmount, reasons).
Implement the endpoints from Phase E on top of it; never re-encode the rules in apps/api. Each transition runs in one Prisma transaction:
update the booking, insert booking_status_logs, enqueue a notification. An invalid transition returns 409.
Assign locks the worker row (SELECT … FOR UPDATE) to prevent double booking.
Show the plan (files, endpoints) before writing code.
```

পরে একই ধাঁচে Phase F (কমিশন) আর Phase G (নোটিফিকেশন, রিপোর্ট)-এর prompt লিখবেন।

---

## ৬. সাকিবের কাজ (Web + Mobile) আর AI prompt

সাকিবকে বলবেন: "তুমি `apps/web` আর `apps/mobile`-এ কাজ করবে। API রেডি না থাকলে `packages/shared`-এর schema দেখে MSW দিয়ে নকল ডাটা বানাবে। রং আর ফন্ট শুধু theme token থেকে নেবে। প্রতিটা স্ক্রিনে loading, empty আর error অবস্থা দেখাতে হবে।"

### Prompt K1 — ডিজাইন সিস্টেম (Sprint 0–1)

```
Read AGENTS.md (conventions) and PROJECT_STORY.md section 10 (design).
Task (apps/web): replace the create-next-app boilerplate. Set html lang="bn", Hind Siliguri via next/font (bengali + latin subsets),
Tailwind theme tokens (primary green #0B7D45, accent orange #F28C1B, danger red #D62828, background #F2F3F5), initialise shadcn/ui
with these tokens (no default purple, no gradients), and add lib/format.ts (৳ currency from poisha, Bangla digits, Asia/Dhaka dates) with unit tests.
Layouts: (public), (auth), (customer), (worker), admin with a sidebar.
Scope: apps/web only. Show the plan first.
```

```
Same for apps/mobile: remove Expo template demo screens/components/assets, add src/theme (colors, spacing, radius, typography with
@expo-google-fonts/hind-siliguri), base components (Button, Card, StatCard, ListItem, Badge, EmptyState, ErrorState, Screen)
and route groups (auth), (customer), (worker) with role-based redirect (stubbed session for now).
Use `pnpm expo install` for packages. Show the plan first.
```

### Prompt K2 — API client আর MSW

```
Task: in apps/web and apps/mobile create lib/api-client (fetch/axios wrapper: base URL from env, attaches the token,
on 401 refreshes once then logs out, parses the {data}/{error} format into a typed ApiError), lib/query-client (TanStack Query defaults),
and MSW handlers built from packages/shared schemas, so screens work before the API exists.
```

### Prompt K3 — লগইন (Phase C)

```
Read PROJECT_STORY.md and IMPLEMENTATION_PLAN.md Phase C.
Task: features/auth in web and mobile: login (phone + password), register (phone, name, password), "set a new password"
screen when user.mustChangePassword is true, "forgot password?" showing the support phone number, customer/worker choice
after registering (worker → the worker application), session store (mobile: expo-secure-store; web: httpOnly cookie via a Next.js route handler / BFF),
and role-based navigation. Use the shared zod schemas. Include loading, error and account-locked messages in Bangla.
```

### Prompt K4 — মিস্ত্রীর ড্যাশবোর্ড (screenshot অনুযায়ী)

```
Look at resources/ screenshots (worker dashboard + menu).
Task (apps/mobile, features/worker-dashboard): "আমার ড্যাশবোর্ড" with an online/offline badge, verified badge, profile header
(photo, name, Mistri ID) and 4 StatCards (নতুন বুকিং, সম্পন্ন কাজ, মোট আয়, কমিশন বকেয়া in red), plus the "আমার মেনু" list
(9 items as in the screenshot). Data comes from GET /workers/me/dashboard (MSW for now). Match the screenshot layout, but use our theme tokens.
```

পরে একই ধাঁচে: মিস্ত্রী নিবন্ধন, খোঁজা আর প্রোফাইল, বুকিংয়ের ফ্লো, অ্যাডমিন টেবিল (TanStack Table), পাবলিক সাইট।

---

## ৭. কোনো সমস্যা হলে

| সমস্যা                            | কী করবেন                                                                                                                                                   |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| merge conflict                   | `git pull --rebase origin main`। lockfile-এ কনফ্লিক্ট হলে `main`-এর ভার্সন নিয়ে `pnpm install`। বুঝতে না পারলে মাহবুবকে ডাকবেন, AI-কে দিয়ে আন্দাজে ঠিক করাবেন না |
| AI অন্যের ফোল্ডারে হাত দিয়েছে      | `git restore <path>` দিয়ে ফেরত আনুন, prompt-এ Scope আরও পরিষ্কার করে লিখুন                                                                                    |
| API-তে নতুন field লাগবে           | Issue খুলে শিহাব আর মাহবুবকে tag করুন, নিজে `packages/shared` বদলাবেন না                                                                                      |
| CI লাল                           | লগ পড়ুন, নিজের মেশিনে একই কমান্ড চালান। CI বন্ধ করে merge করবেন না                                                                                            |
| AI বলছে "done" কিন্তু টেস্ট চালায়নি | বিশ্বাস করবেন না। "Run the tests and show me the output" বলুন                                                                                                |

## ৮. প্যাকেজ আপডেট (Renovate)

Renovate প্রতি **সোমবার সকাল ৯টার আগে** (ঢাকার সময়) প্যাকেজ আপডেটের PR খোলে। নিয়মগুলো `renovate.json`-এ।

| PR                                                      | কী করবেন                                                                              |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| **"all non-major dependencies"** (patch + minor একসাথে) | CI সবুজ হলে মাহবুব একবার দেখে merge করবেন                                               |
| **major** লেবেল (একটা প্যাকেজ)                           | changelog পড়ুন। যার app-এ প্রভাব পড়বে, তিনি নিজের মেশিনে চালিয়ে দেখবেন, তারপর merge     |
| **security** লেবেল                                      | যত দ্রুত সম্ভব। এগুলো ৩ দিন অপেক্ষা না করে সাথে সাথে আসে                                   |
| **prisma** / **next** গ্রুপ                               | সংশ্লিষ্ট প্যাকেজ একসাথে আপডেট হয়। Prisma আপডেটের পর `pnpm --filter @mistri/db generate` |
| মাসে একবার **lock file maintenance**                    | শুধু `pnpm-lock.yaml` নতুন করে বানায়। CI সবুজ হলে merge                                   |

- নতুন রিলিজ অন্তত **৩ দিন পুরনো** না হলে Renovate PR খোলে না। এটা নষ্ট বা ক্ষতিকর রিলিজ থেকে সুরক্ষা।
- **Expo-র প্যাকেজ** (`expo`, `react-native`, `react` ইত্যাদি, `apps/mobile`-এ) Renovate আপডেট করে না। সাকিব `pnpm expo install --fix` বা Expo SDK upgrade দিয়ে করবেন।
- **TypeScript 7** আর **ESLint 10** আপাতত আটকানো আছে, কারণ typescript-eslint আর eslint-config-next এখনো সমর্থন করে না। সমর্থন এলে `renovate.json` থেকে `allowedVersions` নিয়ম সরিয়ে দেবেন।
- সব আপডেটের অবস্থা দেখা যায় GitHub Issues-এর **"Dependency Dashboard"**-এ।
