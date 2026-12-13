# কীভাবে কাজ জমা দেবেন

মানুষ আর AI টুল সবার জন্য একই নিয়ম। পুরো নিয়ম [AGENTS.md](AGENTS.md)-এ, এখানে শুধু কাজের ধারা।

- প্রথমবার সেটআপ আর প্রতিদিনের command: [docs/DEVELOPMENT_GUIDE.md](docs/DEVELOPMENT_GUIDE.md)
- কে কী করবেন আর AI-কে কীভাবে কাজ দেবেন: [docs/TEAM_GUIDE.md](docs/TEAM_GUIDE.md)
- কাঠামো আর কোন নিয়ম কোথায়: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

## ধাপগুলো

1. **একটা issue = একটা branch = একটা PR।** `main` থেকে branch নিন: `feat/<issue>-short-name`, `fix/…` বা `chore/…`। `main`-এ সরাসরি push নয়। GitHub এখন এটা আটকায় না (Free প্ল্যান), কিন্তু main guard ধরে ফেলে আর issue খোলে। লাল CI নিয়ে merge করলেও একই।
2. **শুধু নিজের অংশ।** `apps/api` শিহাব, `apps/web` আর `apps/mobile` সাকিব, `apps/*/src/contracts`, `apps/api/prisma`, `.github/`, রুটের config আর `docs/` মাহবুব। অন্যের অংশে কিছু বদলাতে হলে আগে তাঁকে বলুন, নিজে বদলাবেন না।
3. **commit:** Conventional Commits: `feat(api): add complaint routes`, `fix(mobile): …`, `docs: …`। scope দিলে এগুলোর একটা: `api`, `web`, `mobile`, `db`, `shared`, `config`, `ci`, `docs`, `deps`, `repo`। Husky প্রতিটা commit-এ Prettier চালায় আর commitlint মেসেজ দেখে (প্রতিটা লাইন ১০০ অক্ষরের মধ্যে)। hook কখনো `--no-verify` দিয়ে এড়াবেন না।
4. **PR খোলার আগে নিজে চালান** (রুট থেকে):

   ```sh
   pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build
   ```

   কী চালালেন আর ফল কী এল, PR-এ লিখুন। না চালিয়ে "পাস করেছে" লিখবেন না।

5. **PR ছোট রাখুন** (~৪০০ লাইনের মধ্যে), template পুরো ভরুন। CI (format, lint, typecheck, test, build, MariaDB-তে migration) সবুজ হলে আর CODEOWNER অনুমোদন দিলে merge। যে branch-এর ওপর অন্য PR দাঁড়িয়ে আছে, merge-এর সময় সেটা মুছবেন না।

## যখন shared contract বা ডাটাবেস বদলাতে হবে

- **`apps/*/src/contracts`:** API-র request বা response বদলালে আগে মাহবুবকে বলুন। শুধু নতুন field যোগ করা যায়। কিছু ভাঙলে আলাদা PR আর টিমকে জানানো। নতুন error code যায় `common.ts`-এর `API_ERROR_CODES`-এ।
- **`apps/api/prisma`:** PR-প্রতি একটাই migration, `main`-এ rebase করে তারপর বানানো। কলাম বা টেবিল মোছা বা নাম বদলানো শুধু অনুমতি নিয়ে। নতুন enum হলে shared-এর `enums.ts`-এও একই মান (টেস্ট মিলিয়ে দেখে)।
- pull করার পর migration বা schema বদলে থাকলে: `pnpm --filter @mistri/api db:migrate:deploy` আর `pnpm --filter @mistri/api db:generate`।

## কখনো না

- secret, token, আসল ফোন নম্বর বা NID কোড, টেস্ট, লগ বা commit-এ। `.env` git-এ যায় না; নতুন env হলে `.env.example` আর [docs/ENVIRONMENT_VARIABLES.md](docs/ENVIRONMENT_VARIABLES.md) দুটোই বদলান। CI-র gitleaks secret পেলে PR লাল হয়। সত্যিই secret হলে **সেটা বদলে ফেলুন** (নতুন key), শুধু commit থেকে মুছলে ইতিহাসে থেকে যায়। ভুল করে ধরলে মাহবুবকে বলুন, তিনি `.gitleaks.toml`-এ ছাড় দেবেন।
- [docs/TECH_STACK.md](docs/TECH_STACK.md)-এ নেই এমন package অনুমতি ছাড়া। মোবাইলে `pnpm expo install`।
- `any`, `// @ts-ignore`, মন্তব্য করে রাখা কোড, `console.log` (logger ব্যবহার করুন)।
- Hostinger-এ নিজে কিছু আপলোড বা deploy। deploy শুধু মাহবুব করেন ([docs/DEPLOYMENT.md](docs/DEPLOYMENT.md))।
