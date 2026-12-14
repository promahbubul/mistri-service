# ডেভেলপমেন্ট গাইড

শুরুর ধাপ রুটের [README.md](../README.md)-এ আছে। এখানে আছে প্রতিদিনের কাজ, পরিবেশ (env) আর সাধারণ সমস্যার সমাধান।

## ১. প্রথমবার সেটআপ (একবারই)

1. **Node 24:** `nvm use` (বা `fnm use`)। `.nvmrc` দেখে ঠিক ভার্সন নেবে।
2. **pnpm:** `corepack enable`। কখনো `npm install -g pnpm` দিয়ে অন্য ভার্সন বসাবেন না। `package.json`-এর `packageManager` ভার্সনটাই সবাই ব্যবহার করবেন।
3. **VS Code extension:** ESLint, Prettier, Prisma। Save করলে Prettier চালু রাখুন।
4. **GitHub:** 2FA চালু রাখুন। `gh` CLI থাকলে PR খোলা সহজ হয়।
5. **ডাটাবেস:** [apps/api/prisma/README.md](../apps/api/prisma/README.md) অনুযায়ী নিজের `mistri_dev_<নাম>` আর `mistri_shadow_<নাম>` তৈরি করুন। অন্য কারো ডাটাবেস কখনো ব্যবহার করবেন না।

## ২. প্রতিদিনের ধারা

```bash
git switch main && git pull --rebase
pnpm install                                   # lockfile বদলে থাকলে
pnpm --filter @mistri/api exec prisma migrate dev   # নতুন migration এসে থাকলে
pnpm --filter @mistri/api db:generate              # schema বদলে থাকলে (Prisma 7-এ নিজে থেকে হয় না)
git switch -c feat/<issue>-short-name
pnpm dev
# … কাজ …
pnpm lint && pnpm typecheck && pnpm test
git commit -m "feat(api): …"                   # Husky: Prettier + commitlint
git push -u origin HEAD                        # তারপর PR খুলে template পূরণ
```

Commit scope শুধু এগুলো: `api`, `web`, `mobile`, `db`, `shared`, `config`, `ci`, `docs`, `deps`, `repo`। commit body-র প্রতিটা লাইন ১০০ অক্ষরের মধ্যে।

## ৩. পরিবেশ (env)

| ফাইল            | কে ব্যবহার করে                                    | উদাহরণ ফাইল                         |
| --------------- | ------------------------------------------------ | ----------------------------------- |
| `apps/api/.env` | Prisma CLI (migrate, seed, studio)               | `apps/api/.env.example`             |
| `apps/api/.env` | API সার্ভার (`DATABASE_URL`, পরে JWT, Cloudinary) | `apps/api/.env.example` (B1-এ আসবে) |

- `.env` কখনো commit হয় না (`.gitignore`-এ আছে)। নতুন ভেরিয়েবল যোগ করলে `.env.example`-এ নাম আর মন্তব্য যোগ করুন, আসল মান না।
- দূরের ডাটাবেসের (Hostinger Remote MySQL) URL-এ `?sslaccept=strict` রাখতে হবে (TLS বাধ্যতামূলক)। `sslaccept` ছাড়া URL শুধু `localhost`-এ চলে (Hostinger MySQL বা নিজের MariaDB), দূরের সার্ভারে `createPrismaClient` error দেবে।
- `SHADOW_DATABASE_URL` কখনো `DATABASE_URL`-এর সমান হবে না। `migrate dev` shadow ডাটাবেস মুছে ফেলে।
- `SEED_PASSWORD`: নকল ইউজারদের পাসওয়ার্ড (শুধু dev)। seed-এর অ্যাডমিন `+8801000000000`, মিস্ত্রী `+8801000000001` থেকে `…05`। এই নম্বর কোনো অপারেটর দেয় না, তাই কোনো আসল মানুষের হতে পারে না।

## ৪. শেয়ার্ড প্যাকেজ ব্যবহার

- enum, বাংলা লেবেল, zod schema, টাকার ফরম্যাট: সব `src/contracts` থেকে নেবেন। নিজে কপি করে লিখবেন না। কী আছে: [apps/*/src/contracts/README.md](../apps/*/src/contracts/README.md)।
- `src/contracts` `dist/`-এ build হয়। `pnpm dev` নিজে থেকে প্রথমে build করে আর watch চালায়। শুধু একটা অ্যাপ চালালে পুরনো টাইপ দেখালে `pnpm --filter src/contracts build` চালান।
- shared-এ কিছু লাগলে মাহবুবকে বলুন। নিজে বদলাবেন না (AGENTS.md)।

## ৫. সাধারণ সমস্যা

| সমস্যা                                           | সমাধান                                                                                                              |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Prisma: `Unknown field …` বা নতুন কলাম টাইপে নেই | `pnpm --filter @mistri/api db:generate`                                                                             |
| `P3004` (system database)                       | `sys` বা `mysql` ডাটাবেসে migrate চলে না। নিজের `mistri_dev_<নাম>` ব্যবহার করুন                                       |
| ডাটাবেসে কানেক্ট হয় না / TLS error               | URL-এ `?sslaccept=strict` আছে কিনা, `.env` মাহবুবের দেওয়াটাই কিনা, আর hPanel-এর Remote MySQL-এ আপনার IP যোগ আছে কিনা |
| seed বলে "Refusing to seed"                     | ডাটাবেসের নাম `mistri_dev_*` বা `mistri_test` হতে হবে (নিরাপত্তার জন্য)                                               |
| seed বলে `SEED_PASSWORD is not set`             | `apps/api/.env`-এ ৬ অক্ষরের বেশি একটা dev পাসওয়ার্ড দিন                                                               |
| commit আটকে গেল (commitlint)                    | মেসেজ `type(scope): বিবরণ` ফরম্যাটে, scope উপরের তালিকা থেকে, body-র লাইন ১০০ অক্ষরের কম                              |
| `ERR_PNPM_IGNORED_BUILDS`                       | নতুন প্যাকেজের install script অনুমোদন লাগে। মাহবুবকে বলুন (`pnpm-workspace.yaml`-এর `allowBuilds`)                       |
| `pnpm-lock.yaml`-এ কনফ্লিক্ট                      | `git checkout origin/main -- pnpm-lock.yaml && pnpm install`, তারপর commit                                          |
| Expo প্যাকেজের ভার্সন মেলে না                     | `apps/mobile`-এ `pnpm expo install --fix`                                                                           |
| web/mobile-এ shared-এর পুরনো টাইপ দেখায়          | `pnpm --filter src/contracts build`, তারপর editor-এ TS server restart                                               |

## ৬. PR খোলার আগে

[AGENTS.md](../AGENTS.md)-এর "Definition of done" দেখুন। সংক্ষেপে: lint, typecheck আর test পাস · নতুন লজিকের টেস্ট আছে · API বদলালে shared schema আর OpenAPI আপডেট · UI-তে loading, empty আর error অবস্থা আছে · env বা DB বদলালে ডক আপডেট।
