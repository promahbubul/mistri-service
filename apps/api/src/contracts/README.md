# API contracts (`src/contracts`)

zod schemas, domain enums, Bangla labels and display helpers. Each app keeps its own copy and imports it locally:

- `apps/api/src/contracts`: the source (with tests and `openapi.ts`). Imports use `.ts` extensions.
- `apps/web/src/contracts` and `apps/mobile/src/contracts`: copies without tests or `openapi.ts`, imported as `@/contracts`.

Change the API copy first, then copy the file to web and mobile in the same PR. `pnpm contracts:check` (also in CI) fails if the copies differ.

## What's inside

| Import                                                                                                                                                                                           | Use                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ROLES`, `BOOKING_STATUSES`, … + `roleSchema`, `bookingStatusSchema`, … + `type Role`, …                                                                                                         | Enum values. Kept identical to Prisma by `src/db/enums-sync.test.ts`                                                                                                             |
| `ROLE_LABELS`, `BOOKING_STATUS_LABELS`, …                                                                                                                                                        | The **only** place for Bangla enum text. Never hard-code it in UI                                                                                                                |
| `bdPhoneSchema`                                                                                                                                                                                  | Accepts `01…`, `8801…`, `+8801…` and normalises to `+8801XXXXXXXXX`                                                                                                              |
| `idSchema`, `poishaSchema`, `basisPointsSchema`                                                                                                                                                  | ids, money in poisha, rates in basis points                                                                                                                                      |
| `paginationQuerySchema`, `paginatedResponse(item)`, `dataResponse(item)`                                                                                                                         | `?cursor=&limit=` and the `{ data, meta }` envelopes                                                                                                                             |
| `errorResponseSchema`, `API_ERROR_CODES`                                                                                                                                                         | `{ error: { code, message, details? } }`                                                                                                                                         |
| `formatTaka(poisha)`, `toBanglaDigits()`, `formatPhoneLocal()`                                                                                                                                   | `240000` → `৳২,৪০০` (South Asian grouping, no `Intl`)                                                                                                                            |
| `registerBodySchema`, `loginBodySchema`, `authTokensResponseSchema`, `changePasswordBodySchema`, … + `PASSWORD_*` constants                                                                      | Auth contract (Phase C), see the table below                                                                                                                                     |
| `signUploadBodySchema`, `signUploadResponseSchema`, `UPLOAD_RULES`, `buildUploadKey()`, `isUploadKeyOwnedBy()`, `uploadKeySchema`                                                                | Upload contract (Phase D, Cloudinary): allowed types, size limits, public/private, key format. See `docs/STORAGE.md`                                                             |
| `createSettlementBodySchema`, `reviewSettlementBodySchema`, `settlementSchema`, `paymentAccountsSchema`, `SETTLEMENT_METHODS`                                                                    | Manual payments (Phase F): worker submits commission TrxID, admin verifies, platform accounts from `app_settings.payment_accounts`. See `docs/decisions/0004-manual-payments.md` |
| `skillSchema`, `areaSchema`, `create/updateSkillBodySchema`, `create/updateAreaBodySchema`, `buildAreaTree()`, `areaWithDescendants()`                                                           | Catalog (Phase D): `GET /skills`, `GET /areas` and the admin edits. Searching an area includes the areas inside it                                                               |
| `WORKER_TRANSITIONS`, `canChangeWorkerStatus()`, `availableWorkerActions()`, `workerReasonBodySchema`, `WORKER_ACTION_LABELS`                                                                    | Worker account state machine (Phase D): approve, reject, reapply, suspend, reinstate, block (final)                                                                              |
| `applyWorkerBodySchema`, `updateWorkerProfileBodySchema`, `listWorkersQuerySchema`, `workerCardSchema`, `workerProfileSchema`, `adminWorkerSchema`, `workerNidResponseSchema`, `nidNumberSchema` | Workers (Phase D): apply, own profile, availability, portfolio, search, public profile, admin list and NID view. See the table below                                             |
| `BOOKING_TRANSITIONS`, `canTransition(), `availableActions()`, `BOOKING_ACTION_LABELS`                                                                                                           | Booking state machine (Phase E): api refuses with 409, apps decide which buttons to show                                                                                         |
| `createBookingBodySchema`, `bookingSchema`, `bookingSummarySchema`, `listBookingsQuerySchema`, `adminListBookingsQuerySchema`, `buildBookingNo()`, `isSchedulable()`, `canSeeContact()`          | Bookings (Phase E): create, list and detail. See the table below                                                                                                                 |
| `BOOKING_ACTION_BODY_SCHEMAS`, `BOOKING_ACTION_PATHS`, `bookingActionPath()`, `assignCandidateSchema`, `schedulesClash()`                                                                        | Booking actions (Phase E): body and route of each action, the admin assign list. See the booking section                                                                         |
| `src/contracts/openapi.ts`: `createApiRegistry()`, `generateOpenApiDocument()`                                                                                                                   | **API only.** OpenAPI 3.1 for Swagger UI at `/api/v1/docs`                                                                                                                       |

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

## Booking contract (`src/bookings.ts`)

| Endpoint              | Request                                                    | Response (`{ data }`)                        |
| --------------------- | ---------------------------------------------------------- | -------------------------------------------- |
| `POST /bookings`      | `createBookingBodySchema`                                  | `bookingSchema`                              |
| `GET /bookings`       | `listBookingsQuerySchema` (`scope=active\|past`, `status`) | `paginatedResponse(bookingSummarySchema)`    |
| `GET /bookings/:id`   | —                                                          | `bookingSchema` (timeline, media, `actions`) |
| `GET /admin/bookings` | `adminListBookingsQuerySchema`                             | `paginatedResponse(bookingSummarySchema)`    |

- `scheduledAt` must pass `isSchedulable(at, now)`: at least `BOOKING_MIN_LEAD_MINUTES` ahead, at most `BOOKING_MAX_DAYS_AHEAD` days. The api checks with its own clock; apps use `SCHEDULE_PROBLEM_MESSAGES` in the form.
- `location` is optional and needs both `lat` and `lng` inside Bangladesh. Up to `BOOKING_MAX_PHOTOS` `BOOKING_REQUEST` photos.
- Phone numbers: `canSeeContact(status, role)`. Customer and worker see each other from `ACCEPTED` until the job is confirmed or cancelled; the admin always does.
- `actions` is `availableActions(status, role)` for the caller, so apps render buttons straight from the response.
- Errors: `BOOKING_NOT_FOUND` (also for a booking that is not yours), `BOOKING_STATUS_CONFLICT` (409), `WORKER_SCHEDULE_CLASH`.

### Booking actions (`src/booking-actions.ts`)

| Action                          | Route (`BOOKING_ACTION_PATHS`)                         | Body                                                                    |
| ------------------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------- |
| `ASSIGN`                        | `POST /admin/bookings/:id/assign`                      | `assignBookingBodySchema` (`workerId`, `note?`)                         |
| `UNASSIGN`                      | `POST /admin/bookings/:id/unassign`                    | `bookingReasonBodySchema`                                               |
| `RESOLVE`                       | `POST /admin/bookings/:id/resolve`                     | `resolveBookingBodySchema` (`note`, `paymentMethod`)                    |
| `ACCEPT`                        | `POST /bookings/:id/accept`                            | none                                                                    |
| `REJECT` · `DISPUTE` · `CANCEL` | `POST /bookings/:id/reject` · `…/dispute` · `…/cancel` | `bookingReasonBodySchema`                                               |
| `START`                         | `POST /bookings/:id/start`                             | `startBookingBodySchema` (1–5 `BOOKING_BEFORE` photos)                  |
| `COMPLETE`                      | `POST /bookings/:id/complete`                          | `completeBookingBodySchema` (`finalAmount`, 1–5 `BOOKING_AFTER` photos) |
| `CONFIRM`                       | `POST /bookings/:id/confirm`                           | `confirmBookingBodySchema` (`paymentMethod`)                            |

- Every action returns the updated `bookingSchema`. A status that does not allow the action: `BOOKING_STATUS_CONFLICT` (409).
- `BOOKING_ACTION_BODY_SCHEMAS[action]` gives the body schema, so the api can validate generically.
- `GET /admin/bookings/:id/candidates?includeOtherAreas=` returns `assignCandidateSchema[]`: worker card plus phone, `isRequested`, `inArea` and `clashingBookingNos`. Two jobs clash when they start less than `BOOKING_CLASH_WINDOW_MINUTES` apart (`schedulesClash`).

## Worker contract (`src/workers.ts`)

| Endpoint                                        | Request                                                      | Response (`{ data }`)                                        |
| ----------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------ |
| `POST /workers/apply`                           | `applyWorkerBodySchema`                                      | `myWorkerProfileSchema`                                      |
| `GET /workers/me` · `PATCH /workers/me`         | — · `updateWorkerProfileBodySchema`                          | `myWorkerProfileSchema`                                      |
| `PATCH /workers/me/availability`                | `updateAvailabilityBodySchema`                               | `myWorkerProfileSchema`                                      |
| `POST /workers/me/portfolio` · `DELETE …/:id`   | `createPortfolioItemBodySchema` · —                          | `portfolioItemSchema` · `204`                                |
| `GET /workers`                                  | `listWorkersQuerySchema` (`skill`, `area`, `online`, `sort`) | `paginatedResponse(workerCardSchema)`                        |
| `GET /workers/:id`                              | —                                                            | `workerProfileSchema`                                        |
| `GET /admin/workers` · `GET /admin/workers/:id` | `adminListWorkersQuerySchema` · —                            | `paginatedResponse(adminWorkerSchema)` · `adminWorkerSchema` |
| `GET /admin/workers/:id/nid`                    | —                                                            | `workerNidResponseSchema` (audited)                          |

- Apply creates the worker as `PENDING_VERIFICATION` and makes the user a `WORKER` in one transaction. A `REJECTED` worker re-applies with the same body. Errors: `WORKER_ALREADY_APPLIED`, `NID_ALREADY_REGISTERED` (409).
- The NID number is stored encrypted plus an HMAC hash for the duplicate check. It is only ever returned by the admin NID call, which writes `audit_logs`.
- Public responses (`workerCardSchema`, `workerProfileSchema`) never contain the phone number or NID. Only `APPROVED` workers are listed.
- Availability and portfolio changes need an `APPROVED` worker (`WORKER_NOT_APPROVED`). At most `PORTFOLIO_MAX_ITEMS` items (`PORTFOLIO_LIMIT_REACHED`).
- `online` is the string `true`/`false`; `area` includes the areas inside it (`areaWithDescendants`). Sort labels: `WORKER_SORT_LABELS`.

## Adding an API contract (contract first)

1. Add request/response schemas to a new file, e.g. `src/auth.ts`, and export it from `src/index.ts`.
2. Give reusable schemas an OpenAPI name with `.meta({ id: 'LoginRequest' })`.
3. Add tests in `src/*.test.ts`.
4. PR reviewed by Mahbub **and** Shihab (CODEOWNERS). Tell Sakib, so the web/mobile code and MSW mocks use the same schema.

Rules: only **add** fields. Renaming or removing a field is a breaking change (separate PR, whole team informed). No runtime dependencies besides `zod` (mobile bundle size).

## Commands

Tests run with the API: `pnpm --filter @mistri/api test`.
