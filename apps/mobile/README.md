# @mistri/mobile

Mistri 24/7 app for customers and workers (Expo + expo-router). Admins use the web app.

## Run

```bash
cd apps/mobile
pnpm install
pnpm start             # Expo dev server; scan the QR code with Expo Go, or press w for web
```

Copy `.env.example` to `.env.local` first. `EXPO_PUBLIC_API_MOCKING=enabled` runs the app without `apps/api`: the fake
logins and what they have are listed at the top of `src/mocks/mock-api.ts`.

Add packages with `npx expo install <pkg>` (picks the SDK-compatible version) and only from `docs/TECH_STACK.md`.

Before a pull request: `pnpm lint`, `pnpm typecheck`. Route names are typed, and the types are written to `.expo/types`
when the dev server starts: after adding a screen, start it once before `pnpm typecheck`.

## Structure

```
src/
├─ app/                 # routes only (expo-router); _layout.tsx has the fonts, session and role guards
│  ├─ (auth)/           # login, register
│  ├─ (customer)/       # customer tabs: home, bookings, profile
│  ├─ (worker)/         # worker tabs: dashboard, jobs, worker-profile
│  └─ …                 # screens over the tabs: booking, shop, orders, complaints, notifications, …
├─ features/<name>/     # api.ts, hooks.ts, schemas and components of one part of the app
├─ components/          # shared: ui/ (Text, Button, Card, PagedList, …), form/
├─ contracts/           # copy of the api's contracts, written by a script: never edit it here
├─ lib/                 # api client, session, uploads, formatting
├─ mocks/               # the fake api
└─ theme/               # colours, spacing, radius, fonts: the only place colours are written
```

Rules: colours and fonts only from `src/theme`; always use `Text` from `components/ui` (it sets the Bangla font);
every list shows loading, empty (`EmptyState`) and error (`ErrorState`) states (`PagedList` does all three).

## Push notifications

The app always has its own notification list, with the unread count polled while it is open. Push on top of that
(`src/features/notifications/push.ts`) stays off until the app has:

1. an EAS project: `npx eas-cli init` writes `extra.eas.projectId` to `app.json`;
2. Firebase (FCM v1) credentials for Android, uploaded with `npx eas-cli credentials`, and `google-services.json`;
3. a development or release build: Expo Go and the web cannot receive push.
