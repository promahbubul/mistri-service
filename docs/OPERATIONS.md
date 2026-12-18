# চালানো (Operations)

> production চালু রাখার নিয়ম: ব্যাকআপ, restore, rollback, মনিটরিং, সমস্যা হলে কী করবেন, আর লঞ্চের আগের checklist। deploy-এর ধাপ আর cron [DEPLOYMENT.md](DEPLOYMENT.md)-এ, env-এর তালিকা [ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md)-এ। production-এ হাত দেন শুধু মাহবুব।

এই ডকে কোনো পাসওয়ার্ড, ডাটাবেসের নাম বা user, Hostinger-এর username বা অর্ডার নম্বর লেখা হবে না। নিচে `<DB_NAME>`-এর মতো জায়গায় আসল মান শুধু hPanel-এ বা সার্ভারের ফাইলে থাকবে।

## ১. ব্যাকআপ

দুই স্তর। একটা নষ্ট হলে আরেকটা থেকে ফেরা যায়।

| কী                        | কখন                        | কোথায় থাকে                                | কে দেখবেন |
| ------------------------- | -------------------------- | ----------------------------------------- | --------- |
| Hostinger-এর নিজের ব্যাকআপ | Hostinger-এর নিয়মে         | hPanel → Files → Backups                  | মাহবুব     |
| `mysqldump` (আমাদের)      | প্রতি রবিবার রাত ২টা (ঢাকা) | সার্ভারে `~/backups`, শেষ ৮টা (প্রায় ২ মাস) | মাহবুব     |
| বাইরে একটা কপি            | মাসের প্রথম সপ্তাহে          | মাহবুবের কাছে (encrypted ড্রাইভ বা ক্লাউড)   | মাহবুব     |

- Premium প্ল্যানে Hostinger কত দিন পরপর ব্যাকআপ নেয় আর কতদিন রাখে, hPanel-এর Backups পাতায় একবার মিলিয়ে নিয়ে এখানে লিখে রাখুন।
- ছবি আর ফাইল Cloudinary-তে, ডাটাবেসে শুধু তাদের key ([STORAGE.md](STORAGE.md))। তাই ডাটাবেসের ব্যাকআপেই কাজ চলে, Cloudinary-র আলাদা ব্যাকআপ লাগে না। শুধু Cloudinary থেকে কিছু মুছবেন না।
- কোড GitHub-এ, তাই কোডের ব্যাকআপ আলাদা লাগে না।

### `mysqldump` বসানো (একবার)

hPanel → Advanced → SSH Access দিয়ে সার্ভারে ঢুকে:

**১. পাসওয়ার্ডের ফাইল** `~/.my.cnf` (command-এ পাসওয়ার্ড দিলে process তালিকায় দেখা যায়, তাই ফাইলে):

```ini
[client]
user=<DB_USER>
password=<DB_PASSWORD>
host=127.0.0.1
```

```sh
chmod 600 ~/.my.cnf
```

**২. script** `~/bin/db-backup.sh`:

```bash
#!/usr/bin/env bash
# Weekly database dump. Keeps the newest 8 files in ~/backups (outside public_html).
set -euo pipefail
mkdir -p "$HOME/backups"
chmod 700 "$HOME/backups"
file="$HOME/backups/mistri-$(date -u +%Y%m%d).sql.gz"
mysqldump --defaults-extra-file="$HOME/.my.cnf" --single-transaction --no-tablespaces <DB_NAME> | gzip > "$file"
ls -1t "$HOME"/backups/mistri-*.sql.gz | tail -n +9 | xargs -r rm --
```

```sh
chmod 700 ~/bin/db-backup.sh
bash ~/bin/db-backup.sh && ls -lh ~/backups   # একবার হাতে চালিয়ে দেখুন
```

**৩. cron** (hPanel → Advanced → Cron Jobs, UTC সময়ে):

| কাজ         | hPanel-এ (UTC) | ঢাকায়          | command                   |
| ----------- | -------------- | -------------- | ------------------------- |
| `db-backup` | `0 20 * * 6`   | রবিবার রাত ২টা | `bash ~/bin/db-backup.sh` |

শনিবার ২০:০০ UTC = রবিবার ০২:০০ ঢাকা। `cleanup` কাজ রাত ৩টায় পুরনো সারি মোছে, তাই ব্যাকআপ তার আগে।

- `~/backups` কখনো `public_html`-এর ভেতরে রাখবেন না। ভেতরে থাকলে ব্রাউজার দিয়ে যে কেউ নামাতে পারবে।
- ফাইলের সাইজ হঠাৎ অনেক কমে গেলে (`ls -lh ~/backups`) ব্যাকআপ ভেঙেছে ধরে নিন।

### বাইরে কপি (মাসে একবার)

hPanel → File Manager থেকে সবচেয়ে নতুন `mistri-*.sql.gz` নামিয়ে নিজের encrypted ড্রাইভে বা ক্লাউডে রাখুন। এতে গ্রাহকের ফোন নম্বর আর ঠিকানা আছে, তাই খোলা জায়গায় (WhatsApp, খোলা Drive লিংক) কখনো না।

## ২. Restore আর মাসিক পরীক্ষা

ব্যাকআপ থেকে কখনো restore করে না দেখলে জানা যায় না ব্যাকআপ কাজ করে কিনা। **মাসে একবার** পরীক্ষা করুন, আসল DB-তে না।

1. hPanel → Databases-এ একটা আলাদা খালি DB বানান, যেমন `<DB_NAME>_restore`, একই user-কে অনুমতি দিন।
2. SSH-এ:

   ```sh
   gunzip -c ~/backups/mistri-<তারিখ>.sql.gz | mysql --defaults-extra-file="$HOME/.my.cnf" <DB_NAME>_restore
   ```

3. দুটো DB-তে কয়েকটা টেবিলের সারি গুনে মেলান (`users`, `bookings`, `commissions`, `orders`)। ব্যাকআপের পরের নতুন সারির জন্য সামান্য কম হতে পারে:

   ```sh
   mysql --defaults-extra-file="$HOME/.my.cnf" -e "SELECT COUNT(*) FROM <DB_NAME>_restore.bookings"
   ```

4. পরীক্ষার DB মুছে ফেলুন (hPanel → Databases)।
5. নিচের টেবিলে একটা সারি যোগ করুন (PR দিয়ে)।

**আসল DB নষ্ট হলে:** আগে নষ্ট অবস্থারও একটা dump নিন (পরে কী হয়েছিল বোঝার জন্য)। তারপর ওপরের command-এ `<DB_NAME>_restore`-এর জায়গায় আসল DB দিয়ে restore। শেষ ব্যাকআপের পরের ডেটা হারাবে, তাই গ্রাহক আর মিস্ত্রীদের জানাতে হবে।

| তারিখ | কোন ব্যাকআপ | সারি মিলেছে? | কে  |
| ----- | ---------- | ------------ | --- |
| —     | —          | —            | —   |

## ৩. Rollback (ভুল deploy হলে)

- **প্রতিটা release-এ একটা tag:** production-এ যা গেল, `main`-এর সেই commit-এ `vYYYY.MM.DD` (একই দিনে দুবার হলে `vYYYY.MM.DD-2`)। `git tag v2026.12.20 && git push origin v2026.12.20`।
- **ফেরার উপায়:** আগের tag থেকে deploy কপি বানিয়ে [DEPLOYMENT.md](DEPLOYMENT.md)-এর একই ধাপে deploy। Hostinger-এর hPanel-এ আগের build আবার চালানোর ব্যবস্থা থাকলে সেটা আরও তাড়াতাড়ি, প্রথম deploy-এর সময় দেখে এখানে লিখে রাখুন। ওয়েব আর API `main` থেকে নিজে থেকে deploy হয়, তাই দ্রুত ফেরার উপায়: ভুল PR-টা GitHub-এ revert করে `main`-এ merge করা।
- **ডাটাবেস ফেরানো হয় না।** migration শুধু সামনে যায়। আমাদের নিয়মে migration কিছু মোছে না বা নাম বদলায় না (AGENTS.md), তাই পুরনো কোড নতুন DB-তে চলে। এজন্যই নিয়মটা কড়া।
- **যে migration কিছু মোছে** (অনুমতি নিয়ে): deploy-এর ঠিক আগে হাতে একটা ব্যাকআপ নিন (`bash ~/bin/db-backup.sh`), আর PR-এ লিখে দিন এর পরে rollback মানে ব্যাকআপ থেকে restore।
- rollback-এর পর কারণ খুঁজে `main`-এ নতুন PR দিয়ে ঠিক করুন। production-এ সরাসরি ফাইল বদলাবেন না।

## ৪. মনিটরিং

**সাইট চালু আছে কিনা: [UptimeRobot](https://uptimerobot.com)** (বাইরের ফ্রি সার্ভিস, সাইট বন্ধ হলে email দেয়। শর্তে ব্যবসার কাজেও চলে, ২০২৬-১২-এ দেখা)। নিজের সার্ভার লাগে এমন টুল (Uptime Kuma) Hostinger-এ চলে না।

| monitor  | ঠিকানা                                 | কী বোঝায়                               |
| -------- | -------------------------------------- | -------------------------------------- |
| API চালু  | `https://api.mistri24seven.com/health` | Node process চলছে                      |
| DB চালু   | `https://api.mistri24seven.com/ready`  | API ডাটাবেসে পৌঁছাতে পারছে (না হলে 503) |
| ওয়েব চালু | `https://mistri24seven.com`            | ওয়েবসাইট খুলছে                          |

- ধরন HTTP(s), সতর্কবার্তা মাহবুবের email-এ। ফ্রিতে কতগুলো monitor আর কত মিনিট পরপর দেখে, sign-up-এর সময় মিলিয়ে নিন।
- `/health` আর `/ready` শিহাবের API-তে আসবে (contract `system.ts`, M16)। আসার আগে শুধু ওয়েবের monitor বসান।
- UptimeRobot-এর লগইন মাহবুবের নিজের, repo বা ডকে না।

**লগ:** API-র লগ (pino) hPanel-এ Node.js অ্যাপের লগ পাতায়। লগে পাসওয়ার্ড, token, NID বা পুরো ফোন নম্বর থাকে না (redact)। কেউ লগের অংশ শেয়ার করলে তবু আগে দেখে নিন।

**Error ধরা (Sentry):** এখন নেই। যোগ করতে হলে API, ওয়েব আর মোবাইলে package লাগবে, তাই আলাদা সিদ্ধান্ত আর TECH_STACK-এ অনুমোদন লাগবে। লঞ্চের আগে আবার ভাবা হবে।

## ৫. সমস্যা হলে

| কী দেখছেন                          | আগে দেখুন                                                           | তারপর                                                                                                                                                                                                        |
| ---------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| UptimeRobot বলছে API বন্ধ           | hPanel → Node.js অ্যাপের অবস্থা আর লগ। শেষ deploy কখন হয়েছিল         | অ্যাপ restart। নতুন deploy-এর পরে শুরু হলে rollback (§৩)                                                                                                                                                         |
| `/health` ঠিক, `/ready` 503        | hPanel → Databases-এ DB চালু কিনা, API-র `DATABASE_URL` বদলেছে কিনা | DB-র পাসওয়ার্ড বদলে থাকলে env ঠিক করে restart। Hostinger-এর দিকে সমস্যা হলে তাদের সাপোর্ট                                                                                                                       |
| ভিড়ের সময় 503 বা খুব ধীর            | hPanel-এর resource usage (process আর RAM-এর সীমা, 0003 দেখুন)       | polling-এর সময় বাড়ানো, ভারী পাতা static করা ([0003](decisions/0003-hostinger-hosting.md))। বারবার হলে প্ল্যান বড় করা                                                                                           |
| cron চলেনি (রিমাইন্ডার আসেনি)       | hPanel → Cron Jobs-এর আউটপুট, API-র লগে `/internal/cron/…`          | 401 হলে `CRON_SECRET` মেলেনি। হাতে একবার `curl` চালিয়ে দেখুন ([DEPLOYMENT.md](DEPLOYMENT.md#cron-hpanel--advanced--cron-jobs))                                                                                |
| ছবি আপলোড হচ্ছে না                  | Cloudinary ড্যাশবোর্ডে সীমা পার হয়েছে কিনা, API-র Cloudinary env     | key বদলে থাকলে env ঠিক করে restart                                                                                                                                                                           |
| ভুল ডেটা বা কেউ ডেটা মুছে ফেলেছে     | `audit_logs`-এ কে কখন কী করেছে                                     | ছোট হলে অ্যাডমিন প্যানেল থেকে ঠিক। বড় হলে restore (§২), তার আগে টিমকে জানান                                                                                                                                    |
| secret ফাঁস হয়েছে (repo, লগ, চ্যাটে) | কোন secret                                                         | **সাথে সাথে বদলান** (নতুন key/পাসওয়ার্ড), env-এ বসিয়ে restart। শুধু মুছে দিলে হয় না। `NID_ENCRYPTION_KEY` বদলালে পুরনো NID আর খোলা যায় না: আগে পুরনো key দিয়ে খুলে নতুন key দিয়ে আবার এনক্রিপ্ট করতে হবে (শিহাবের সাথে) |

যেকোনো বড় সমস্যার পরে একটা GitHub Issue-তে ছোট করে লিখুন: কী হলো, কতক্ষণ, কেন, আর যাতে আবার না হয় তার জন্য কী বদলানো হলো।

## ৬. লঞ্চের আগের checklist

একটা একটা করে টিক দিন। সব হলে তবেই Play Store আর প্রচার।

**সার্ভার আর ডেটা**

- [ ] API আর ওয়েবের সব production env Hostinger-এ বসানো ([ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md)), dev-এর কোনো মান নেই
- [ ] `NODE_ENV=production`। `CRON_SECRET`, `JWT_ACCESS_SECRET` আর `NID_ENCRYPTION_KEY` নতুন করে বানানো, dev-এর থেকে আলাদা
- [ ] Cloudinary-র production key, dev-এর আলাদা
- [ ] production DB-তে `pnpm --filter @mistri/api db:migrate:deploy` চলেছে
- [ ] seed-এ শুধু আসল বিভাগ আর এলাকা। নকল অ্যাডমিন আর নকল মিস্ত্রী নেই, `SEED_PASSWORD` শক্ত আর অ্যাডমিন প্রথম লগইনে পাসওয়ার্ড বদলেছেন
- [ ] `www` থেকে মূল ডোমেইনে redirect, https চলছে
- [ ] দুটো cron (DEPLOYMENT.md) আর `db-backup` (§১) বসানো, প্রতিটা একবার হাতে চালিয়ে দেখা
- [ ] প্রথম ব্যাকআপ নেওয়া আর একবার restore পরীক্ষা (§২)
- [ ] UptimeRobot-এর তিনটা monitor সবুজ (§৪)
- [ ] production-এ যাওয়া commit-এ প্রথম tag (§৩)

**নিরাপত্তা**

- [ ] [IMPLEMENTATION_PLAN.md §৭](IMPLEMENTATION_PLAN.md)-এর নিরাপত্তা checklist পুরোটা দেখা (Phase I)
- [ ] CI-তে gitleaks আর `pnpm audit` সবুজ, খোলা কোনো `main-guard` issue নেই
- [ ] production-এর error response-এ stack trace নেই (ভুল একটা request পাঠিয়ে দেখা)

**ব্যবসা**

- [ ] সাপোর্টের ফোন নম্বর চালু (পাসওয়ার্ড রিসেট এই নম্বরেই হয়), `NEXT_PUBLIC_SUPPORT_PHONE` আর `EXPO_PUBLIC_SUPPORT_PHONE`-এ বসানো
- [ ] Privacy Policy আর Terms পাতা ওয়েবসাইটে (Play Store-এর জন্য বাধ্যতামূলক)
- [ ] ২০–৩০ জন মিস্ত্রী আগে থেকে নিবন্ধিত আর যাচাই করা (Phase K)
- [ ] প্রথম দুই সপ্তাহ প্রতিদিন কে UptimeRobot, লগ আর অভিযোগ দেখবেন, ঠিক করা
