# 0003 — Hostinger-এর shared web hosting (Node.js)

- **অবস্থা:** ✅ গৃহীত (মাহবুব, ২০২৬-১২-১০)
- **বাতিল করে:** আগের পরিকল্পনা "VPS + PM2 + Nginx", আর `node-cron` ও Socket.IO (IMPLEMENTATION_PLAN D7, Phase G, J)

## প্রেক্ষাপট

ক্লায়েন্ট হোস্ট করবেন Hostinger-এর web hosting (**Premium** প্ল্যান)-এ। এই প্ল্যানে Node.js অ্যাপ চলে, আলাদা সার্ভার চালানোর ঝামেলা নেই, খরচও কম।

## Hostinger-এর সীমা (তাদের সাপোর্ট পেজ থেকে, ২০২৬-১২-১০)

| বিষয়                              | Premium-এ                                                                                                                  |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| CPU / RAM                         | ১ core / ২ GB                                                                                                              |
| Process সীমা                      | ৮০টা (সব সাইট মিলিয়ে, thread-ও গোনা হয়)। একটা Next.js অ্যাপ ≈ ১০–১১টা নেয়। `domain` আর `www.domain` আলাদা process চালায়     |
| ওয়েবসাইট                          | ৩টা (প্রতিটা Node.js অ্যাপ একটা সাইট)                                                                                        |
| MySQL (MariaDB)                   | ১০টা ডাটাবেস, প্রতিটা সর্বোচ্চ ৩ GB                                                                                           |
| Request timeout                   | ১২০ সেকেন্ড                                                                                                                 |
| ভেতরে WebSocket আসা               | ❌ চলে না (বাইরে যাওয়া চলে)                                                                                                |
| সবসময় চলা background কাজ বা timer | ❌ চলে না (deploy বা restart হলে থেমে যায়)                                                                                 |
| Cron                              | ✅ hPanel-এ, UTC সময়ে, প্রতিটা কাজ সর্বোচ্চ ৩০ মিনিট                                                                          |
| বাইরে সংযোগ                       | ০ আর ২৫ ছাড়া সব port খোলা (Cloudinary, Expo Push চলবে)। ইমেইল পাঠানো সীমিত                                                 |
| Deploy                            | GitHub থেকে (নির্দিষ্ট branch push হলে নিজে থেকে), Node 18/20/22/24, npm/yarn/**pnpm**, "Root directory" সেটিং, env variable |

## সিদ্ধান্ত

1. **দুটো Node.js অ্যাপ:** `api.<domain>`-এ Express API, `<domain>`-এ Next.js ওয়েব। `www` থেকে মূল ডোমেইনে redirect, যাতে বাড়তি process না লাগে। তিন নম্বর সাইটের জায়গা খালি থাকবে (পরে staging বা অন্য কিছুর জন্য)।
2. **রিয়েল-টাইম আপডেট (Socket.IO বাদ):**
   - অ্যাপ খোলা থাকলে TanStack Query-র `refetchInterval` দিয়ে polling: বুকিংয়ের বিস্তারিত বা তালিকার স্ক্রিনে ৩০ সেকেন্ড, অ্যাডমিনের ড্যাশবোর্ডে ৬০ সেকেন্ড। ট্যাব বা অ্যাপ পেছনে গেলে polling বন্ধ।
   - অ্যাপ বন্ধ থাকলে Expo Push (বাইরে HTTP, চলে)। ওয়েবে শুধু polling আর অ্যাপের ভেতরের নোটিফিকেশনের তালিকা।
3. **নির্দিষ্ট সময়ের কাজ (`node-cron` বাদ):** hPanel-এর Cron Jobs থেকে `curl`-এ একটা সুরক্ষিত endpoint ডাকা হবে: `POST /api/v1/internal/cron/<job>`, হেডার `X-Cron-Secret` (env থেকে)। প্রতিটা কাজ এমনভাবে লিখতে হবে যেন দুবার চললেও ক্ষতি না হয় (idempotent), আর ১২০ সেকেন্ডের মধ্যে শেষ হয়। প্রথম কাজ: প্রতিদিন বকেয়া কমিশনের রিমাইন্ডার।
4. **PM2, Nginx, ufw, Let's Encrypt সব Hostinger নিজে সামলায়।** আমাদের কিছু করতে হবে না।
5. **ডাটাবেস (production):** Hostinger-এর MySQL (MariaDB), একই সার্ভারে, তাই `localhost` সংযোগ আর TLS লাগবে না। ডেভেলপাররাও এই Hostinger ডাটাবেস দূর থেকে ব্যবহার করেন (Remote MySQL, TLS, মাহবুবের দেওয়া `.env`; হালনাগাদ ২০২৬-১২-১৫, আগে TiDB Cloud ছিল)। CI-তে MariaDB-তে migration চালিয়ে দেখা হয়। ১০টা ডাটাবেসের মধ্যে একটা production-এর, একটা staging বা পরীক্ষার জন্য।
6. **ফাইল:** Cloudinary-তে, সার্ভারে না ([0005](0005-cloudinary-uploads.md))। সরাসরি আপলোড হয়, তাই ১২০ সেকেন্ডের সীমা বা ডিস্কের ঝামেলা নেই।
7. **Release:** `main` থেকে সরাসরি production-এ যাবে না। Hostinger দেখবে একটা `release` branch। `main` থেকে `release`-এ merge করলে deploy হবে, আর production DB-তে `prisma migrate deploy` চলবে deploy-এর আগে। মনোরেপো build-এর ঠিক কমান্ড (root directory, build command, entry file) Phase J-তে Hostinger-এর monorepo গাইড দেখে যাচাই করা হবে।

## ঝুঁকি

| ঝুঁকি                                                  | কী করা হবে                                                                                                    |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| ৮০টা process বা ২ GB RAM-এ কুলোবে না, ভিড়ে 503 error  | `www` redirect, Next.js-এ যেখানে সম্ভব static পেজ। Uptime মনিটর। দরকার হলে Business প্ল্যানে (১২০ process, ৩ GB) |
| polling-এ সার্ভারের ওপর চাপ                           | ছোট উত্তর (শুধু বদলানো অংশ), পেছনে গেলে বন্ধ, ইন্টারভ্যাল অ্যাডমিন সেটিং থেকে বাড়ানো যায়                             |
| ~~dev-এ TiDB আর production-এ MariaDB, আচরণে পার্থক্য~~ | মিটে গেছে (২০২৬-১২-১৫): dev-ও এখন Hostinger-এর MariaDB                                                        |
| Hostinger-এ deploy ব্যর্থ বা ভুল build                  | `release` branch আলাদা, আগের commit-এ ফিরে গিয়ে আবার deploy                                                   |
| ভবিষ্যতে রিয়েল-টাইম চ্যাট বা লাইভ লোকেশন লাগলে         | তখন বাইরের সার্ভিস (যেমন Pusher বা Ably) বা VPS-এর কথা ভাবা হবে                                                |

## সূত্র

- [Node.js limits for web and cloud plans](https://www.hostinger.com/support/hostinger-node-js-limits-for-web-and-cloud-plans/)
- [How to deploy a Node.js website](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/)
- [Cron jobs for Node.js websites](https://www.hostinger.com/support/how-to-run-cron-jobs-for-node-js-websites-at-hostinger/)
- [Web standards and connectivity](https://www.hostinger.com/support/which-web-standards-and-connectivity-features-are-supported-at-hostinger/)
- [Parameters and limits of hosting plans](https://www.hostinger.com/support/6976044-parameters-and-limits-of-hosting-plans-in-hostinger/)
