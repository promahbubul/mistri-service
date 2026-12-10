# @mistri/shared

Shared code for `apps/api`, `apps/web` and `apps/mobile`: zod schemas, domain enums, Bangla labels and display helpers. The package compiles to `dist/` (ESM + `.d.ts`), so every app consumes plain JavaScript. No Next.js `transpilePackages` or Metro config is needed.

```bash
pnpm --filter @mistri/<api|web|mobile> add @mistri/shared@workspace:*
```

## What's inside

| Import                                                                                                                                 | Use                                                                                                                                                                              |
| -------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ROLES`, `BOOKING_STATUSES`, … + `roleSchema`, `bookingStatusSchema`, … + `type Role`, …                                               | Enum values. Kept identical to Prisma by `packages/db/src/enums-sync.test.ts`                                                                                                    |
| `ROLE_LABELS`, `BOOKING_STATUS_LABELS`, …                                                                                              | The **only** place for Bangla enum text. Never hard-code it in UI                                                                                                                |
| `bdPhoneSchema`                                                                                                                        | Accepts `01…`, `8801…`, `+8801…` and normalises to `+8801XXXXXXXXX`                                                                                                              |
| `idSchema`, `poishaSchema`, `basisPointsSchema`                                                                                        | ids, money in poisha, rates in basis points                                                                                                                                      |
| `paginationQuerySchema`, `paginatedResponse(item)`, `dataResponse(item)`                                                               | `?cursor=&limit=` and the `{ data, meta }` envelopes                                                                                                                             |
| `errorResponseSchema`, `API_ERROR_CODES`                                                                                               | `{ error: { code, message, details? } }`                                                                                                                                         |
| `formatTaka(poisha)`, `toBanglaDigits()`, `formatPhoneLocal()`                                                                         | `240000` → `৳২,৪০০` (South Asian grouping, no `Intl`)                                                                                                                            |
| `registerBodySchema`, `loginBodySchema`, `authTokensResponseSchema`, `changePasswordBodySchema`, … + `PASSWORD_*` constants            | Auth contract (Phase C), see the table below                                                                                                                                     |
| `signUploadBodySchema`, `signUploadResponseSchema`, `UPLOAD_RULES`, `buildUploadKey()`, `isUploadKeyOwnedBy()`, `uploadKeySchema`      | Upload contract (Phase D, Cloudinary): allowed types, size limits, public/private, key format. See `docs/STORAGE.md`                                                             |
| `createSettlementBodySchema`, `reviewSettlementBodySchema`, `settlementSchema`, `paymentAccountsSchema`, `SETTLEMENT_METHODS`          | Manual payments (Phase F): worker submits commission TrxID, admin verifies, platform accounts from `app_settings.payment_accounts`. See `docs/decisions/0004-manual-payments.md` |
| `skillSchema`, `areaSchema`, `create/updateSkillBodySchema`, `create/updateAreaBodySchema`, `buildAreaTree()`, `areaWithDescendants()` | Catalog (Phase D): `GET /skills`, `GET /areas` and the admin edits. Searching an area includes the areas inside it                                                               |
| `WORKER_TRANSITIONS`, `canChangeWorkerStatus()`, `availableWorkerActions()`, `workerReasonBodySchema`, `WORKER_ACTION_LABELS`          | Worker account state machine (Phase D): approve, reject, reapply, suspend, reinstate, block (final)                                                                              |
| `BOOKING_TRANSITIONS`, `canTransition(), `availableActions()`, `BOOKING_ACTION_LABELS`                                                 | Booking state machine (Phase E): api refuses with 409, apps decide which buttons to show                                                                                         |
| `@mistri/shared/openapi`: `createApiRegistry()`, `generateOpenApiDocument()`                                                           | **API only.** OpenAPI 3.1 for Swagger UI at `/api/v1/docs`                                                                                                                       |

## Auth contract (`src/auth.ts`)

Login is **phone + password** (no SMS OTP, see `docs/decisions/0002-password-login.md`).

| Endpoint                               | Request                                         | Response (`{ data }`)              |
| -------------------------------------- | ----------------------------------------------- | ---------------------------------- |
| `POST /auth/register`                  | `registerBodySchema` (phone, name, password)    | `authTokensResponseSchema`         |
| `POST /auth/login`                     | `loginBodySchema`                               | `authTokensResponseSchema`         |
| `POST /auth/refresh`                   | `refreshBodySchema` (mobile: body, web: cookie) | `authTokensResponseSchema`         |
| `POST /auth/logout`                    | `logoutBodySchema`                              | `204`                              |
| `GET /me` · `PATCH /me`                | — · `updateMeBodySchema`                        | `meResponseSchema`                 |
| `POST /me/password`                    | `changePasswordBodySchema`                      | `204`                              |
| `POST /admin/users/:id/reset-password` | —                                               | `adminResetPasswordResponseSchema` |

- Register creates a `CUSTOMER`. Becoming a worker goes through `/workers/apply` (Phase D); no endpoint changes a role directly.
- Wrong phone **or** password always gives the same `INVALID_CREDENTIALS` message, so nobody can find out which numbers are registered. After `LOGIN_MAX_FAILED_ATTEMPTS` wrong passwords the account is locked for `LOGIN_LOCK_MINUTES` (`ACCOUNT_LOCKED`).
- Forgotten password: the user calls support, the admin resets it and reads the temporary password out. `mustChangePassword: true` makes the app ask for a new password first.
- `PATCH /me` takes `avatarKey` (from `/uploads/sign`); responses return the full `avatarUrl`.
- Use `PASSWORD_MIN_LENGTH` / `PASSWORD_MAX_LENGTH` (bytes, bcrypt limit) instead of hard-coding numbers.

## Adding an API contract (contract first)

1. Add request/response schemas to a new file, e.g. `src/auth.ts`, and export it from `src/index.ts`.
2. Give reusable schemas an OpenAPI name with `.meta({ id: 'LoginRequest' })`.
3. Add tests in `src/*.test.ts`.
4. PR reviewed by Mahbub **and** Shihab (CODEOWNERS). Tell Sakib, so the web/mobile code and MSW mocks use the same schema.

Rules: only **add** fields. Renaming or removing a field is a breaking change (separate PR, whole team informed). No runtime dependencies besides `zod` (mobile bundle size).

## Commands

`pnpm --filter @mistri/shared build | dev (watch) | test | typecheck`. `pnpm dev` at the root builds it first automatically (turbo).
