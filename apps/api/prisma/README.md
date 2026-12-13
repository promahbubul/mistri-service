# Database (Prisma, inside apps/api)

Prisma 7 schema, migrations, seed and client for Mistri 24/7. Developers use **TiDB Cloud** (TLS required); production uses **Hostinger MySQL (MariaDB)** on localhost (`docs/decisions/0003-hostinger-hosting.md`). CI applies every migration and the seed on MariaDB 11.4.

`createPrismaClient` reads TLS from `DATABASE_URL`: `?sslaccept=strict` gives verified TLS; without it only `localhost` / `127.0.0.1` is allowed, and a remote host throws instead of connecting in clear text. No Docker, no Redis.

## One-time setup (each developer)

1. `cp .env.example .env` and fill in the TiDB credentials. Use **your own** databases: `mistri_dev_<name>` and `mistri_shadow_<name>`.
2. Create both databases once (connects through TiDB's default `test` database; never `sys`):
   ```bash
   set -a && . ./.env && set +a
   echo "CREATE DATABASE IF NOT EXISTS mistri_dev_<name> CHARACTER SET utf8mb4 COLLATE utf8mb4_bin; CREATE DATABASE IF NOT EXISTS mistri_shadow_<name> CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;" \
     | DATABASE_URL="$BOOTSTRAP_DATABASE_URL" pnpm exec prisma db execute --stdin
   ```
3. Set `SEED_PASSWORD` in `.env` (any dev-only password; every fake user logs in with it). Apply migrations and seed fake data:
   ```bash
   pnpm --filter @mistri/api exec prisma migrate dev
   pnpm --filter @mistri/api db:seed
   ```

## Everyday commands

| Command                                                       | What it does                                                                 |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `pnpm --filter @mistri/api db:generate`                       | Regenerate the client after a pull that changed `schema.prisma`              |
| `pnpm --filter @mistri/api db:migrate -- --name <short_name>` | Create and apply a migration (schema owner: Mahbub; one migration per PR)    |
| `pnpm --filter @mistri/api db:seed`                           | Idempotent fake data; refuses anything except `mistri_dev_*` / `mistri_test` |
| `pnpm --filter @mistri/api db:studio`                         | Browse your database                                                         |

## Using the client (apps/api)

```ts
import { createPrismaClient } from '../db/index.ts';

export const prisma = createPrismaClient({ databaseUrl: env.DATABASE_URL });
```

## Rules

- Money columns are `Int` in **poisha**; rates are basis points (`1000` = 10%).
- Never edit an applied migration. Never make a destructive migration (drop/rename) without approval.
- `SHADOW_DATABASE_URL` must never equal `DATABASE_URL`: `migrate dev` wipes the shadow database.
