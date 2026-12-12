# @mistri/mobile

Mistri 24/7 app for customers and workers (Expo + expo-router). Admins use the web app.

## Run

From the repo root:

```bash
pnpm install
pnpm dev:mobile        # Expo dev server; scan the QR code with Expo Go, or press w for web
```

Add packages with `pnpm expo install <pkg>` (picks the SDK-compatible version) and only from `docs/TECH_STACK.md`.

## Structure

```
src/
├─ app/                 # routes only (expo-router)
│  ├─ _layout.tsx       # fonts, splash, session, role guards
│  ├─ index.tsx         # sends the user to login or their role's tabs
│  ├─ (auth)/           # login (K3)
│  ├─ (customer)/       # customer tabs: home, bookings, profile
│  └─ (worker)/         # worker tabs: dashboard, jobs, worker-profile
├─ components/ui/       # Text, Button, Card, Badge, ListItem, StatCard, EmptyState, ErrorState, Screen
├─ lib/session.tsx      # stub session until K3 (in memory, no API)
└─ theme/               # colours, spacing, radius, fonts: the only place colours are written
```

Rules: colours and fonts only from `src/theme`; always use `Text` from `components/ui` (it sets the Bangla font);
every list shows loading, empty (`EmptyState`) and error (`ErrorState`) states.
