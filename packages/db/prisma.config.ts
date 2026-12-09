import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Prisma 7 does not load .env by itself; dotenv reads packages/db/.env (git-ignored).
// `?? ''` keeps `prisma generate` / `prisma validate` working in CI where no DB URL exists.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: process.env.DATABASE_URL ?? '',
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL,
  },
});
