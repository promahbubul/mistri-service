# ডিপ্লয় (Hostinger)

> সিদ্ধান্ত: [0003-hostinger-hosting.md](decisions/0003-hostinger-hosting.md)। deploy শুধু মাহবুব করেন। প্রথম deploy ২০২৬-১২-১২।

## এখন কী কোথায় চলছে

| অংশ  | ঠিকানা                        | Hostinger-এ                                      | Node | এখন যা আছে                 |
| ---- | ----------------------------- | ------------------------------------------------ | ---- | -------------------------- |
| ওয়েব | https://mistri24seven.com     | `mistri24seven.com` (Node.js, Next)              | 22   | Next.js-এর খালি পাতা       |
| API  | https://api.mistri24seven.com | `api.mistri24seven.com` (আলাদা website, Express) | 24   | `Hello World!` (শুধু কাঠামো) |

- ডোমেইন কেনা PutulHost-এ, nameserver Hostinger-এর (`lunar.dns-parking.com`, `solar.dns-parking.com`)। DNS আর SSL Hostinger নিজে সামলায়, http থেকে https-এ নিজে থেকে যায়।
- Node.js অ্যাপের জন্য প্রতিটা অংশ Hostinger-এ **আলাদা website**। শুধু subdomain যোগ করলে সেখানে Node চলে না।

## নিয়ম

- **ওয়েব নিজে থেকে deploy হয় `main` থেকে** (M24, নিচে)। Hostinger-এর সেটিং বদলানো, হাতে deploy বা API deploy শুধু মাহবুব করবেন। অন্য কেউ hPanel-এ ফাইল আপলোড বা File Manager দিয়ে repo তুলবেন না।
  - কারণ: একবার পুরো repo (`docs/`, `resources/`-এর WhatsApp ছবি সহ) `public_html`-এ উঠে গিয়েছিল, আর ইন্টারনেটে যে কেউ সেগুলো খুলতে পারছিল। ওয়েব deploy-এর সময় সব মুছে ফেলা হয়েছে।
- secret (`DATABASE_URL`, JWT key, Cloudinary secret) শুধু Hostinger-এর environment variable-এ। কোনো `.env` ফাইল আপলোড হবে না।
- `main`-এ merge মানেই live: তাই `main`-এ শুধু CI সবুজ PR merge হবে ([CONTRIBUTING](../CONTRIBUTING.md), Main guard)।

## ওয়েব: `main` থেকে নিজে থেকে deploy (M24)

hPanel-এ ওয়েবের website GitHub-এর `promahbubul/mistri-service`-এর সাথে জোড়া। `main`-এ প্রতিটা push-এ Hostinger পুরো repo clone করে `apps/web`-এ build চালায়।

| সেটিং           | মান                                                                                    |
| --------------- | -------------------------------------------------------------------------------------- |
| Framework       | Next.js                                                                                |
| Branch          | `main`                                                                                 |
| Node version    | **22.x** (24-এ Tailwind-এর ধাপ ফেল করে, নিচে)                                          |
| Root directory  | `apps/web`                                                                             |
| Package manager | pnpm, build command `pnpm run build`, output `.next`                                   |
| Environment     | `API_URL`, `SITE_URL`, `NEXT_PUBLIC_API_BASE_URL` ([তালিকা](ENVIRONMENT_VARIABLES.md)) |

এটা চলে repo-র তিনটা সেটিংয়ের জন্য:

- `pnpm-workspace.yaml`-এ `pmOnFail: warn`: Hostinger-এর pnpm 11.x (corepack), আমাদের `packageManager` 12.x। না থাকলে install-এই থামে।
- প্রতিটা app স্বয়ংসম্পূর্ণ (M26): `apps/web`-এর নিজের `pnpm-lock.yaml`, `node_modules` আর `src/contracts`। বাইরের কোনো package লাগে না, তাই Root `apps/web` দিলেই চলে।
- `apps/web/next.config.ts`-এ `turbopackPluginRuntimeStrategy: 'workerThreads'` (নিচে)।

`NEXT_PUBLIC_*` build-এর সময় বসে: বদলালে নতুন build লাগে। build ফেল করলে আগের সংস্করণটাই চলতে থাকে; log দেখুন hPanel-এ বা `hosting_get-deployment` দিয়ে।

## হাতে deploy (API, আর দরকার হলে ওয়েব)

এখন API-র deploy হয় মাহবুবের কম্পিউটার থেকে, Hostinger-এর `hosting_deploy` দিয়ে (Claude Code-এর Hostinger MCP টুল)। Hostinger কপিটা zip করে নেয়, সার্ভারে `npm install` আর build চালায়, তারপর অ্যাপ restart করে।

১. `main`-এর সর্বশেষ commit থেকে কপি বানানো (repo-র বাইরে, যেমন `F:\programming\project\mistri-web-deploy`):

```sh
git archive HEAD apps/web | tar -x -C <কপির-ফোল্ডার> --strip-components=2
```

২. কপিটা লোকালি `npm install` আর build করে দেখা, যেমন Hostinger করবে (pnpm workspace ছাড়া)।

৩. deploy:

| অংশ  | `appType` | `nodeVersion` | `buildScript` | `outputDirectory` | `entryFile`      |
| ---- | --------- | ------------- | ------------- | ----------------- | ---------------- |
| ওয়েব | `next`    | **22**        | `build`       | `.next`           | (লাগে না)        |
| API  | `express` | 24            | `build`       | `dist`            | `dist/server.js` |

API-র সারিটা এখনকার খালি কাঠামোর জন্য। শিহাবের আসল API এলে বদলাবে, নিচে দেখুন।

`packageManager: npm`। প্রতিবার `nodeVersion` বলে দিতে হবে: Hostinger-এর রাখা সেটিংয়ে ওয়েবের জন্যও 24 লেখা থাকে।

৪. যাচাই: `curl -s -o /dev/null -w "%{http_code}" https://mistri24seven.com/` থেকে 200, আর `https://api.mistri24seven.com/` থেকে উত্তর। build ফেল করলে Hostinger-এর deployment log দেখা (`hosting_get-deployment`)।

## Hostinger-এর জন্য বিশেষ সেটিং

**ওয়েব (`apps/web`, M24-এ বসানো):**

- `next.config.ts`-এ:

  ```ts
  experimental: {
    // Hostinger's build server blocks the loopback TCP that Turbopack's loader child processes use.
    turbopackPluginRuntimeStrategy: 'workerThreads',
  },
  ```

  এটা না থাকলে Hostinger-এ `globals.css`-এর Tailwind ধাপে `ECONNREFUSED 127.0.0.1` দিয়ে build ফেল করে।

- Node 24-এ Next.js এই সেটিং নিজেই বন্ধ করে দেয় (Node-এর একটা worker-thread bug, [nodejs/node#65100](https://github.com/nodejs/node/issues/65100)), তাই ওয়েব Hostinger-এ **Node 22**-এ build হয়। `forceWorkerThreads` দিয়ে জোর করা যায়, কিন্তু Next.js সেটাকে ঝুঁকির বলেছে, তাই নেওয়া হয়নি। লোকাল কাজে কিছু বদলাতে হবে না।

**API (শিহাব, `apps/api`):** শিহাবের branch-এ (`chore/i1-api-security` পর্যন্ত, M22-এ দেখা) পদ্ধতি বদলেছে, তাই আগের `dist`-এর নোট আর লাগবে না:

- `"build": "tsc -p tsconfig.build.json"` (M25): `src/` থেকে `dist/`-এ JavaScript বানায় (test ফাইল বাদে)। Hostinger-এ Entry file `dist/server.js`, Node **24**। লোকালে `dev`/`start` আগের মতো `src/server.ts` চালায়।
- port আর বাকি সব env থেকে (`src/config/env.ts`, ভুল হলে চালুই হয় না)। `.env` ফাইল লাগবে না, Hostinger-এর env-ই যথেষ্ট।
- **API-ও `main` থেকে নিজে থেকে deploy (M26):** hPanel-এ Express, branch `main`, Node 24, Root `apps/api`, pnpm, build `pnpm run build`, Entry `dist/server.js`। `apps/api` স্বয়ংসম্পূর্ণ: নিজের `pnpm-lock.yaml` আর `node_modules` (`sharedWorkspaceLockfile: false`), `src/contracts` আর `src/db` ভেতরেই, build-এ `prisma generate` তারপর `tsc`। তাই Hostinger শুধু `apps/api` রাখলেও চলে। env-এর তালিকা: [ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md)।
- **Hostinger শুধু Root ফোল্ডারটাই build করে** (repo-র বাকি অংশ ছাড়া)। তাই প্রতিটা app-এর বাইরের কিছু লাগে না: `tsconfig.json`-এ নিজের সব সেটিং (root-এ `tsconfig.base.json` নেই), আর নিজের `pnpm-workspace.yaml` (allowBuilds, overrides, `pmOnFail`)। root-এর `pnpm-workspace.yaml` বদলালে app-এরটাও মিলিয়ে বদলান।
- Hostinger-এ সবসময় চলা timer বা node-cron চলে না। নিয়মিত কাজ Hostinger-এর cron একটা সুরক্ষিত endpoint ডেকে করবে (0003)।

## Cron (hPanel → Advanced → Cron Jobs)

নিয়ম আর সময় `src/contracts`-এর `system.ts`-এ (`CRON_SCHEDULES`)। hPanel UTC সময়ে চলে।

| কাজ                   | hPanel-এ (UTC) | ঢাকায় | কী করে                                                                 |
| --------------------- | -------------- | ----- | ---------------------------------------------------------------------- |
| `commission-reminder` | `0 4 * * *`    | ১০:০০ | বকেয়া সীমা পার হওয়া মিস্ত্রীদের রিমাইন্ডার, অ্যাডমিনদের একটা সারাংশ        |
| `cleanup`             | `0 21 * * *`   | ০৩:০০ | ৯০ দিনের পুরনো নোটিফিকেশন, পুরনো refresh token আর অব্যবহৃত push token মোছা |

command (প্রতিটা কাজের জন্য একটা):

```sh
curl -fsS -X POST -H "X-Cron-Secret: <CRON_SECRET>" https://api.mistri24seven.com/api/v1/internal/cron/commission-reminder
```

- `<CRON_SECRET>`-এর জায়গায় API-র env-এর মানটাই ([ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md))। cron-এর command শুধু hPanel-এ দেখা যায়।
- দুবার চললেও ক্ষতি নেই। এক ডাকে সর্বোচ্চ ১০০০ সারি, বাকি থাকলে পরের দিন।
- API deploy হওয়ার পর একবার হাতে চালিয়ে দেখুন: উত্তরে `{ data: { job, …, hasMore } }`।

## মোবাইল অ্যাপ (EAS Build)

- **কোথায়:** Expo organization `mistri24seven`, প্রজেক্ট `mistri247`, Android package `com.mistri24seven.app`। signing key Expo-র server-এ (মুছবেন না, হারালে একই অ্যাপ আর update করা যায় না)। টিমের কাউকে লাগলে expo.dev-এ organization-এ invite করুন।
- **এখন শুধু test-এর APK**, Play Store-এ দেওয়া হচ্ছে না। `apps/mobile` থেকে:

  ```
  npx eas-cli build -p android --profile preview
  ```

  শেষ হলে APK-র লিংক terminal-এ আর expo.dev → Builds-এ আসে। ফোনে খুলে install করুন ("অজানা উৎস" অনুমতি লাগে)।

- **profile** (`apps/mobile/eas.json`): `preview` = APK, `production` = Play Store-এর AAB (versionCode EAS নিজে বাড়ায়)। দুটোতেই `EXPO_PUBLIC_API_URL` live API। support নম্বর, ইমেইল, ঠিকানা build-এ নয়, admin-এর সেটিং → "যোগাযোগের তথ্য" থেকে বসে।
- **upload ছোট রাখা:** EAS repo-র root থেকে ফাইল তোলে, `.gitignore`-এর বদলে root-এর `.easignore` মানে। ওখানে secret (`.env`, key) আর সব build ফাইল (`.next`, `node_modules`…) বাদ। নতুন কোনো secret বা বড় build ফোল্ডার এলে `.easignore`-এও যোগ করুন।

## পরে যা হবে (Phase J)

- production DB-তে deploy-এর আগে `pnpm --filter @mistri/api db:migrate:deploy`।
- API আর ওয়েবের environment variable Hostinger-এ বসানো। পুরো তালিকা: [ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md)।
- rollback, backup, restore, মনিটরিং আর লঞ্চের checklist: [OPERATIONS.md](OPERATIONS.md)।
