# AGENTS.md — Rules for every AI coding assistant in this repo

These rules apply to every AI tool used here: Claude Code, Codex, Cursor, Copilot and others. Humans follow them too.
Sub-folders may have their own `AGENTS.md` (Next.js and Expo specific). Read those as well when working inside them.

## Project

**Mistri 24/7 (মিস্ত্রী ২৪/৭):** a platform for booking verified local workers (electricians, plumbers, masons…), launching in Fulbaria Upazila, Mymensingh, Bangladesh.
Roles: CUSTOMER, WORKER, ADMIN. Booking flow: customer books → admin assigns a worker → worker accepts → work done with before/after photos → customer confirms and rates → platform commission recorded.

Read before any non-trivial task:

- `docs/PROJECT_STORY.md`: product behaviour (source of truth for features)
- `docs/IMPLEMENTATION_PLAN.md`: architecture, conventions, phases, API list
- `docs/TECH_STACK.md`: approved packages

## Stack (do not change without approval from @promahbubul)

pnpm workspace (`apps/*` only, one lockfile per app) + Turborepo · TypeScript strict everywhere

- `apps/api`: Express 5, Prisma 7 (MySQL provider, Hostinger MariaDB), zod, jose, pino, cloudinary. **No Docker, no Redis** (team decision 2026-12-09): rate limits use the DB. **Hosting is Hostinger shared Node.js hosting** (`docs/decisions/0003-hostinger-hosting.md`): no Socket.IO (use polling + Expo push), no node-cron or in-process timers (Hostinger cron calls a protected endpoint). Uploads go straight to Cloudinary (`docs/STORAGE.md`). Payments are manual TrxID (`docs/decisions/0004-manual-payments.md`).
- `apps/web`: Next.js (App Router), Tailwind, shadcn/ui, TanStack Query/Table, react-hook-form + zod, lucide-react
- `apps/mobile`: Expo + expo-router, TanStack Query, react-hook-form + zod, lucide-react-native
- **Every app is self-contained** (no `packages/`): its own code, `package.json`, `pnpm-lock.yaml` and `node_modules` inside its folder, so Hostinger can deploy `apps/<name>` alone.
- `apps/api/prisma` (schema, migrations, seed) + `apps/api/src/db` (`createPrismaClient`, generated client). Only the API uses the database.
- `apps/<app>/src/contracts`: zod schemas, enums, Bangla labels, `formatTaka`. `apps/api/src/contracts` is the source (see its README); web and mobile hold copies (`@/contracts`). Change the API copy, then `pnpm contracts:sync`; CI runs `pnpm contracts:check`. Enum values and Bangla enum text come ONLY from `src/contracts`.
- Each app has its own full `tsconfig.json` and `pnpm-workspace.yaml` (settings for a standalone install; keep them in step with the root one). Tooling at the repo root: `.prettierrc.json`, `commitlint.config.mjs`, `.editorconfig`. ESLint config is per app (Next / Expo / Node rules differ).

Commands (run from the repo root): `pnpm install` · `pnpm dev` (all) · `pnpm dev:api` · `pnpm dev:web` · `pnpm dev:mobile` · `pnpm build` · `pnpm lint` · `pnpm typecheck` · `pnpm test` · `pnpm format`. Git hooks (Husky) format staged files and check the commit message on every commit. CI (`.github/workflows/ci.yml`) runs format:check, lint, typecheck, test and build on every PR. To add a dependency to one app: `pnpm --filter @mistri/<api|web|mobile> add <pkg>`.

## Ownership. Only touch what your task needs.

| Path                                                                                              | Owner  |
| ------------------------------------------------------------------------------------------------- | ------ |
| `apps/api`                                                                                        | Shihab |
| `apps/web`, `apps/mobile`                                                                         | Sakib  |
| `apps/*/src/contracts`, `apps/api/prisma` (schema + migrations), `.github/`, root config, `docs/` | Mahbub |

Need a change outside your task's area (especially `apps/*/src/contracts` or `apps/api/prisma`)? **Stop and tell the human.** Do not edit it yourself.

## Hard rules

1. Work only on the assigned issue. No drive-by refactors, renames or reformatting of unrelated code.
2. Do not add a dependency that is not in `docs/TECH_STACK.md` without asking. Use `pnpm`. In `apps/mobile` use `pnpm expo install`.
3. Never write secrets, tokens or real personal data (phone numbers, NID) into code, tests, logs or commits. Use `.env` (git-ignored) and update `.env.example`.
4. Never create destructive DB migrations (drop/rename column or table) without explicit human approval. One migration per PR. Rebase on `main` before generating it.
5. Do not change an existing API contract in `apps/*/src/contracts` silently. Add fields instead. Breaking changes need a separate PR and team notice.
6. Never claim something works or is tested unless you ran the command and saw it pass. Report the real output.
7. For a task touching more than about 3 files or any architecture decision: show a short plan first and wait for approval.

## Conventions

- Files `kebab-case`, components `PascalCase`, hooks `useXxx`, DB `snake_case` (Prisma `@map`), enum values `UPPER_SNAKE`.
- **User-facing text is Bangla** (labels in `apps/*/src/contracts`). Code, identifiers, comments and commits are English.
- API base `/api/v1`. Success `{ data, meta? }`. Error `{ error: { code, message, details? } }`. Cursor pagination `?cursor=&limit=` (max 100).
- Money is an integer in **poisha** (৳1 = 100). Never float. Dates are stored in UTC and displayed in `Asia/Dhaka`. Phones are E.164 `+8801…`.
- **API layering:** `*.routes.ts` → `*.controller.ts` (HTTP only) → `*.service.ts` (business logic, no `req`/`res`) → Prisma. Validate every input with zod via the `validate()` middleware. Throw `AppError`. Never `res.status(500)` by hand.
- Status changes to bookings or money run inside a Prisma transaction and write `audit_logs` / `booking_status_logs`.
- **Web/Mobile:** pages and screens only compose feature components. Logic lives in `features/<name>/{api,hooks,components,schemas}`. Server state goes in TanStack Query. Zustand is only for UI/session. Every list has loading, empty and error states. Colours and fonts come only from theme tokens (green `#0B7D45`, orange `#F28C1B`, red `#D62828`, bg `#F2F3F5`, web fonts Noto Sans Bengali for text and Anek Bangla for headings; mobile still Hind Siliguri).
- No `any`, no `// @ts-ignore`, no commented-out code, no `console.log` (use the logger).

## Git

- Branch: `feat/<issue>-short-name` | `fix/…` | `chore/…`. Never commit to `main`.
- Conventional Commits with scope: `feat(api): …`, `fix(mobile): …`, `chore(db): …`.
- Small PRs (< ~400 lines). Fill the PR template. Squash merge after CI is green and a CODEOWNER approves.

## Definition of done (check before saying "done")

- [ ] lint, typecheck and tests pass locally (show the commands you ran)
- [ ] new or changed logic has tests (API: Supertest happy path, validation error, 401/403)
- [ ] shared schemas / OpenAPI updated if the API changed
- [ ] UI has loading, empty and error states and was checked at mobile width
- [ ] docs and `.env.example` updated if config or DB changed
