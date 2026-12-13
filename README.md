# মিস্ত্রী ২৪/৭ (Mistri 24/7)

যাচাই করা স্থানীয় মিস্ত্রী (ইলেকট্রিশিয়ান, প্লাম্বার, রাজমিস্ত্রী…) বুক করার প্ল্যাটফর্ম। প্রথমে চালু হবে ফুলবাড়িয়া উপজেলা, ময়মনসিংহে।
গ্রাহক বুকিং দেন → অ্যাডমিন মিস্ত্রী বরাদ্দ দেন → মিস্ত্রী কাজ করে আগে-পরের ছবি দেন → গ্রাহক নিশ্চিত করে রেটিং দেন → প্ল্যাটফর্মের কমিশন হিসাব হয়।

| ফোল্ডার                 | কী                                                  | মালিক |
| ---------------------- | --------------------------------------------------- | ----- |
| `apps/api`             | Express 5 REST API (`/api/v1`)                      | শিহাব |
| `apps/web`             | Next.js: পাবলিক সাইট, অ্যাডমিন, গ্রাহক/মিস্ত্রীর ওয়েব   | সাকিব |
| `apps/mobile`          | Expo অ্যাপ (গ্রাহক + মিস্ত্রী)                          | সাকিব |
| `apps/api/prisma`      | Prisma 7 schema, migration, seed (TiDB Cloud)       | মাহবুব |
| `apps/*/src/contracts` | zod schema, enum, বাংলা লেবেল, বুকিং আর আপলোডের নিয়ম | মাহবুব |

## ৫ মিনিটে চালু করুন

দরকার: **Node 24** (`.nvmrc`), Git, আর TiDB Cloud-এ নিজের ডাটাবেস (মাহবুবের কাছ থেকে user নিন)। Docker বা Redis লাগবে না।

```bash
corepack enable                      # package.json-এ লেখা pnpm ভার্সন নিজে থেকে আসবে
git clone https://github.com/Shihab177/mistri-service.git && cd mistri-service
pnpm install                         # Husky-র git hook-ও বসে যায়

cp apps/api/.env.example apps/api/.env
# apps/api/.env খুলে TiDB-র তথ্য, নিজের mistri_dev_<নাম> ডাটাবেস আর SEED_PASSWORD বসান

pnpm --filter @mistri/api exec prisma migrate dev   # টেবিল তৈরি
pnpm --filter @mistri/api db:generate                  # Prisma client (migrate-এর পর আলাদা করে লাগে)
pnpm --filter @mistri/api db:seed                      # নকল অ্যাডমিন, মিস্ত্রী, এলাকা, বিভাগ

pnpm dev          # api (http://localhost:5000) + web (http://localhost:3000)
pnpm dev:mobile   # Expo: ফোনে Expo Go দিয়ে QR স্ক্যান, বা w চাপলে ব্রাউজারে
```

ডাটাবেস প্রথমবার বানানোর ধাপ আর বিস্তারিত: [apps/api/prisma/README.md](apps/api/prisma/README.md)। কোনো সমস্যা হলে: [docs/DEVELOPMENT_GUIDE.md](docs/DEVELOPMENT_GUIDE.md)।

## কমান্ড (রুট থেকে)

| কমান্ড                                                | কাজ                                                  |
| ---------------------------------------------------- | ---------------------------------------------------- |
| `pnpm dev` · `dev:api` · `dev:web` · `dev:mobile`    | সব, বা একটা অ্যাপ চালানো                              |
| `pnpm lint` · `pnpm typecheck` · `pnpm test`         | PR খোলার আগে তিনটাই চালান (CI-ও এগুলো চালায়)          |
| `pnpm build`                                         | সব build                                             |
| `pnpm format`                                        | Prettier (commit-এর সময় নিজে থেকেও চলে)              |
| `pnpm --filter @mistri/<api\|web\|mobile> add <pkg>` | একটা অ্যাপে প্যাকেজ যোগ (mobile-এ `pnpm expo install`) |

## কাজের নিয়ম

শুরু করার আগে পড়ুন:

- [AGENTS.md](AGENTS.md): সবার (আর সব AI টুলের) নিয়ম: মালিকানা, কনভেনশন, "শেষ" বলতে কী বোঝায়
- [docs/TEAM_GUIDE.md](docs/TEAM_GUIDE.md): কে কী করবেন, প্রতিদিনের git ধারা, AI-কে কীভাবে কাজ দেবেন
- [docs/PROJECT_STORY.md](docs/PROJECT_STORY.md): প্রোডাক্ট কী করে (ফিচারের মূল সূত্র)
- [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md): কাঠামো, ধাপ, API-র তালিকা
- [docs/TECH_STACK.md](docs/TECH_STACK.md): অনুমোদিত প্যাকেজ
- [CONTRIBUTING.md](CONTRIBUTING.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md), [docs/decisions/](docs/decisions/), [docs/STORAGE.md](docs/STORAGE.md), [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), [docs/ENVIRONMENT_VARIABLES.md](docs/ENVIRONMENT_VARIABLES.md), [docs/OPERATIONS.md](docs/OPERATIONS.md), [docs/AUDIT.md](docs/AUDIT.md)

সংক্ষেপে: `main`-এ সরাসরি push নয় · একটা Issue = একটা branch (`feat/<issue>-short-name`) = একটা ছোট PR · Conventional Commits (`feat(api): …`) · নিজের ফোল্ডারের বাইরে কিছু বদলাতে হলে আগে মালিককে বলুন · secret বা আসল ফোন/NID কখনো কোডে নয়।

## লাইসেন্স

প্রাইভেট প্রজেক্ট, সর্বস্বত্ব সংরক্ষিত।
