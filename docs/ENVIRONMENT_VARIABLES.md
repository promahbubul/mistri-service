# Environment variables

> লোকালে প্রতিটা অংশের `.env.example` কপি করে `.env` (ওয়েব আর মোবাইলে `.env.local`) বানান। Hostinger-এ এগুলো বসে hPanel-এর environment variable-এ ([DEPLOYMENT.md](DEPLOYMENT.md)), কোনো `.env` ফাইল আপলোড হয় না। আসল মান কখনো git-এ যাবে না।
>
> এই তালিকা নেওয়া হয়েছে শিহাব আর সাকিবের branch-এর `.env.example` থেকে (২০২৬-১২-১২)। সেগুলো এখনো `main`-এ merge হয়নি। নতুন env যোগ করলে নিজের `.env.example` আর এই ফাইল দুটোই বদলাবেন।

## `apps/api/prisma` (Prisma CLI: migrate, seed, studio)

| নাম                      | কী                                                                                             | উদাহরণ / নিয়ম                                                        |
| ------------------------ | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `DATABASE_URL`           | নিজের dev ডাটাবেস। TiDB-তে `?sslaccept=strict` লাগে; production-এ Hostinger MySQL, `localhost` | `mysql://USER:PASSWORD@HOST:4000/mistri_dev_<name>?sslaccept=strict` |
| `SHADOW_DATABASE_URL`    | `prisma migrate dev`-এর আলাদা খালি ডাটাবেস, যেটা মুছে যেতে পারে                                 | কখনো `DATABASE_URL`-এর সমান না                                       |
| `BOOTSTRAP_DATABASE_URL` | ঐচ্ছিক, একবার `CREATE DATABASE` চালানোর জন্য                                                     | TiDB-র `test` ডাটাবেস                                                |
| `SEED_PASSWORD`          | seed-এর নকল ব্যবহারকারীদের পাসওয়ার্ড, শুধু dev                                                     | কমপক্ষে ৬ অক্ষর                                                        |

## `apps/api` (শিহাব)

| নাম                                                                    | কী                                                                                                                                                                        | উদাহরণ / নিয়ম                                                         |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `NODE_ENV`                                                             | `development` / `production` / `test`                                                                                                                                     | Hostinger-এ `production`                                              |
| `PORT`                                                                 | কোন port-এ শোনে                                                                                                                                                           | লোকালে `5000`; Hostinger নিজে দেয়                                     |
| `DATABASE_URL`                                                         | API-র ডাটাবেস                                                                                                                                                             | ওপরের মতো                                                             |
| `DB_CONNECTION_LIMIT`                                                  | connection pool-এর আকার                                                                                                                                                   | `5`; shared hosting-এ ছোট রাখুন                                        |
| `CORS_ORIGINS`                                                         | কোন ব্রাউজার origin API ডাকতে পারে, কমা দিয়ে আলাদা                                                                                                                         | production: `https://mistri24seven.com,https://www.mistri24seven.com` |
| `LOG_LEVEL`                                                            | pino-র লগ লেভেল                                                                                                                                                           | production-এ `info`                                                   |
| `JWT_ACCESS_SECRET`                                                    | access token সই করার HS256 key                                                                                                                                            | ৩২+ অক্ষর, নিচের command দিয়ে বানান                                    |
| `BCRYPT_COST`                                                          | পাসওয়ার্ড hash-এর খরচ                                                                                                                                                      | `10`–`14`                                                             |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | ছবি আপলোড ([STORAGE.md](STORAGE.md))। খালি থাকলে আপলোড 503                                                                                                                | production-এ লাগবেই                                                   |
| `CLOUDINARY_FOLDER`                                                    | Cloudinary-র ফোল্ডার                                                                                                                                                       | লোকালে `mistri-dev`, production-এ `mistri-prod`                       |
| `NID_ENCRYPTION_KEY`, `NID_HASH_KEY`                                   | NID নম্বর লুকিয়ে রাখার (AES-256-GCM) আর ডুপ্লিকেট খোঁজার (HMAC) key                                                                                                            | ৩২ র‍্যান্ডম byte, base64url। **বদলালে পুরনো NID আর পড়া যাবে না**        |
| `CRON_SECRET`                                                          | hPanel cron যে `X-Cron-Secret` header পাঠায় (M16, `system.ts`)                                                                                                            | ৩২+ অক্ষর (`cronSecretSchema`)। শুধু API আর hPanel cron-এ                |
| `TEST_DATABASE_URL`                                                    | শুধু integration test। নামে `test` থাকতে হবে (টেস্ট সারি মুছে দেয়)। না থাকলে DB-র test skip হয়। CI নিজে MariaDB-তে `mistri_test` দেয় (M22)। লোকালে আগে `migrate:deploy` চালান | `mistri_test_<name>`                                                  |

গোপন key বানানো:

```sh
node -e "console.log(crypto.randomBytes(48).toString('base64url'))"   # JWT_ACCESS_SECRET, CRON_SECRET
node -e "console.log(crypto.randomBytes(32).toString('base64url'))"   # NID_ENCRYPTION_KEY, NID_HASH_KEY
```

`JWT_ACCESS_SECRET`, `NID_*` আর `CRON_SECRET` password manager-এ রাখুন। dev আর production-এ আলাদা মান।

## `apps/web` (সাকিব)

| নাম                         | কী                                                          | উদাহরণ                                      |
| --------------------------- | ----------------------------------------------------------- | ------------------------------------------- |
| `API_URL`                   | শুধু server-এ: Next.js-এর BFF (`/api/v1/*`) কোন API-তে পাঠাবে | production: `https://api.mistri24seven.com` |
| `NEXT_PUBLIC_API_BASE_URL`  | ব্রাউজার কোথায় API ডাকবে। সাধারণত নিজের BFF                  | `/api/v1`                                   |
| `NEXT_PUBLIC_API_MOCKING`   | `enabled` হলে নকল API (MSW), API ছাড়াই স্ক্রিন চলে            | production-এ খালি                           |
| `NEXT_PUBLIC_SUPPORT_PHONE` | "পাসওয়ার্ড ভুলে গেছি"-তে দেখানো নম্বর, E.164                   | খালি = "নম্বর শীঘ্রই"                         |

`NEXT_PUBLIC_*` ব্রাউজারে চলে যায়, এখানে কখনো গোপন কিছু না। এগুলো build-এর সময় বসে, তাই বদলালে নতুন build লাগে।

## `apps/mobile` (সাকিব)

| নাম                         | কী                                       | উদাহরণ                                             |
| --------------------------- | ---------------------------------------- | -------------------------------------------------- |
| `EXPO_PUBLIC_API_URL`       | API-র ঠিকানা। আসল ফোনে কম্পিউটারের LAN IP | production: `https://api.mistri24seven.com/api/v1` |
| `EXPO_PUBLIC_SUPPORT_PHONE` | সাপোর্ট নম্বর, E.164                       | খালি = "নম্বর শীঘ্রই"                                |
| `EXPO_PUBLIC_API_MOCKING`   | `enabled` হলে নকল API                    | production-এ খালি                                  |

`EXPO_PUBLIC_*` অ্যাপের ভেতরে চলে যায়, এখানে কখনো গোপন কিছু না।
