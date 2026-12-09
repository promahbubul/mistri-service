# @mistri/shared

Shared code for `apps/api`, `apps/web` and `apps/mobile`: zod schemas, domain enums, Bangla labels and display helpers. The package compiles to `dist/` (ESM + `.d.ts`), so every app consumes plain JavaScript. No Next.js `transpilePackages` or Metro config is needed.

```bash
pnpm --filter @mistri/<api|web|mobile> add @mistri/shared@workspace:*
```

## What's inside

| Import                                                                                   | Use                                                                           |
| ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `ROLES`, `BOOKING_STATUSES`, … + `roleSchema`, `bookingStatusSchema`, … + `type Role`, … | Enum values. Kept identical to Prisma by `packages/db/src/enums-sync.test.ts` |
| `ROLE_LABELS`, `BOOKING_STATUS_LABELS`, …                                                | The **only** place for Bangla enum text. Never hard-code it in UI             |
| `bdPhoneSchema`                                                                          | Accepts `01…`, `8801…`, `+8801…` and normalises to `+8801XXXXXXXXX`           |
| `idSchema`, `poishaSchema`, `basisPointsSchema`                                          | ids, money in poisha, rates in basis points                                   |
| `paginationQuerySchema`, `paginatedResponse(item)`, `dataResponse(item)`                 | `?cursor=&limit=` and the `{ data, meta }` envelopes                          |
| `errorResponseSchema`, `API_ERROR_CODES`                                                 | `{ error: { code, message, details? } }`                                      |
| `formatTaka(poisha)`, `toBanglaDigits()`, `formatPhoneLocal()`                           | `240000` → `৳২,৪০০` (South Asian grouping, no `Intl`)                         |
| `@mistri/shared/openapi`: `createApiRegistry()`, `generateOpenApiDocument()`             | **API only.** OpenAPI 3.1 for Swagger UI at `/api/v1/docs`                    |

## Adding an API contract (contract first)

1. Add request/response schemas to a new file, e.g. `src/auth.ts`, and export it from `src/index.ts`.
2. Give reusable schemas an OpenAPI name with `.meta({ id: 'LoginRequest' })`.
3. Add tests in `src/*.test.ts`.
4. PR reviewed by Mahbub **and** Shihab (CODEOWNERS). Tell Sakib, so the web/mobile code and MSW mocks use the same schema.

Rules: only **add** fields. Renaming or removing a field is a breaking change (separate PR, whole team informed). No runtime dependencies besides `zod` (mobile bundle size).

## Commands

`pnpm --filter @mistri/shared build | dev (watch) | test | typecheck`. `pnpm dev` at the root builds it first automatically (turbo).
