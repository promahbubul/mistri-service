## What & why

<!-- What does this PR change, and why? Link the issue. -->

Closes #

## How to test

<!-- Steps a reviewer can follow. -->

## Checklist

- [ ] Scoped to one issue; no unrelated changes
- [ ] `pnpm lint`, `pnpm typecheck` and `pnpm test` pass locally
- [ ] Tests added or updated for new or changed logic
- [ ] API change: `src/contracts` updated in api, web and mobile (`pnpm contracts:check`) / OpenAPI updated (no silent breaking change)
- [ ] DB change: one migration, nothing destructive without approval
- [ ] UI: loading, empty and error states; checked at mobile width
- [ ] Docs / `.env.example` updated if config changed
- [ ] No secrets or real personal data (phone, NID) in code, logs or fixtures
