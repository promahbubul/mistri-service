# ডাটাবেস

> মূল সূত্র: [`apps/api/prisma/schema.prisma`](../apps/api/prisma/schema.prisma)। এই ডক schema-র সারাংশ। দুটোর মধ্যে অমিল হলে schema ঠিক ধরবেন, আর এই ডক আপডেট করবেন।
> ডাটাবেস: **Hostinger-এর MariaDB**। production একই সার্ভার থেকে `localhost`-এ কানেক্ট করে, ডেভেলপাররা মাহবুবের দেওয়া `.env` দিয়ে দূর থেকে (Remote MySQL, TLS) ([0003](decisions/0003-hostinger-hosting.md))। CI প্রতিটা PR-এ MariaDB-তে migration আর seed চালায় · Prisma 7 · migration: `apps/api/prisma/migrations/` · অবস্থা: ২৭টা টেবিল, ৪টা migration (২০২৬-১২-১২, শপ যোগ হয়েছে M14-এ)

## ১. সম্পর্কের ডায়াগ্রাম (ER)

```mermaid
erDiagram
  users ||--o| workers : "মিস্ত্রী হলে"
  users ||--o{ refresh_tokens : ""
  users ||--o{ push_tokens : ""
  users ||--o{ notifications : ""
  users ||--o{ bookings : "গ্রাহক"
  users ||--o{ audit_logs : "actor"

  workers ||--o{ worker_skills : ""
  skills  ||--o{ worker_skills : ""
  workers ||--o{ worker_areas : ""
  areas   ||--o{ worker_areas : ""
  areas   |o--o{ areas : "parent"
  workers ||--o{ portfolio_items : ""

  skills  ||--o{ bookings : ""
  areas   ||--o{ bookings : ""
  workers |o--o{ bookings : "বরাদ্দ / গ্রাহকের পছন্দ"
  bookings ||--o{ booking_media : "REQUEST / BEFORE / AFTER"
  bookings ||--o{ booking_status_logs : ""
  bookings ||--o{ payments : ""
  bookings ||--o| commissions : "CONFIRMED হলে"
  bookings ||--o| reviews : ""
  bookings |o--o{ complaints : ""

  workers ||--o{ commissions : ""
  workers ||--o{ commission_settlements : ""
  commission_settlements |o--o{ commissions : "পরিশোধ"
  workers ||--o{ reviews : ""

  %% মিস্ত্রী শপ (M14, সিদ্ধান্ত 0006)
  areas    ||--o{ orders : "ডেলিভারির এলাকা"
  products ||--o{ product_images : ""
  products ||--o{ product_skills : ""
  skills   ||--o{ product_skills : ""
  users    ||--o{ orders : "ক্রেতা"
  orders   ||--o{ order_items : ""
  products ||--o{ order_items : ""
  orders   ||--o{ order_status_logs : ""

  users {
    char36 id PK
    varchar phone UK "E.164"
    enum role "CUSTOMER WORKER ADMIN"
    enum status "ACTIVE BLOCKED"
    varchar password_hash "bcrypt"
    tinyint failed_login_count
    datetime locked_until
    bool must_change_password
  }
  workers {
    char36 id PK
    char36 user_id FK,UK
    varchar worker_code UK "M247-001"
    varchar nid_number_enc "AES-256-GCM"
    char64 nid_number_hash UK "HMAC"
    enum status "PENDING_VERIFICATION…"
    enum availability
    int daily_rate "poisha"
    decimal avg_rating
  }
  bookings {
    char36 id PK
    varchar booking_no UK "B26-000123"
    char36 customer_id FK
    char36 worker_id FK "অ্যাডমিন বরাদ্দ দিলে"
    char36 requested_worker_id FK
    enum status
    datetime scheduled_at
    int final_amount "poisha"
  }
  commissions {
    char36 id PK
    char36 booking_id FK,UK
    smallint rate_bps
    int base_amount "poisha"
    int amount "poisha"
    enum status "DUE PAID WAIVED"
  }
```

বাকি টেবিলগুলো ডায়াগ্রামে বিস্তারিত দেখানো হয়নি, শুধু সম্পর্ক আছে। সব কলাম schema-তে।

## ২. টেবিল (৫টা ভাগে)

| ভাগ               | টেবিল                                                                                        | কাজ                                                                                                                    |
| ----------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| পরিচয় আর লগইন     | `users`, `refresh_tokens`                                                                    | ফোন + পাসওয়ার্ড লগইন ([0002](decisions/0002-password-login.md)), ঘোরানো refresh token (`family_id` দিয়ে পুনর্ব্যবহার ধরা)  |
| মিস্ত্রী আর ক্যাটালগ | `workers`, `skills`, `worker_skills`, `areas`, `worker_areas`, `portfolio_items`             | মিস্ত্রীর প্রোফাইল আর যাচাই, কাজের বিভাগ, এলাকার গাছ (পৌরসভা → ওয়ার্ড, ইউনিয়ন → গ্রাম/বাজার)                                |
| বুকিং              | `bookings`, `booking_media`, `booking_status_logs`                                           | বুকিং, ছবি, আর প্রতিটা অবস্থা বদলের ইতিহাস                                                                                |
| টাকা              | `payments`, `commissions`, `commission_settlements`                                          | গ্রাহকের পেমেন্ট, প্রতি বুকিংয়ে একটা কমিশন, মিস্ত্রীর বকেয়া পরিশোধ (বিকাশ/নগদ/রকেট/ব্যাংকের TrxID, অ্যাডমিন যাচাই)             |
| মতামত আর সাপোর্ট   | `reviews`, `complaints`, `notifications`, `push_tokens`, `contact_messages`                  | রেটিং (প্রতি বুকিংয়ে একটা), অভিযোগ, অ্যাপের নোটিফিকেশন, Expo push token, ওয়েবসাইটের যোগাযোগ ফর্মের বার্তা (লগইন ছাড়া)       |
| শপ (M14)          | `products`, `product_images`, `product_skills`, `orders`, `order_items`, `order_status_logs` | প্ল্যাটফর্মের পণ্য, ছবি আর বিভাগ, অর্ডার (দাম কপি করে রাখা), অর্ডারের অবস্থার ইতিহাস ([0006](decisions/0006-product-shop.md)) |
| সিস্টেম            | `audit_logs`, `counters`, `app_settings`                                                     | সংবেদনশীল কাজের রেকর্ড, `M247-001` আর বুকিং নম্বরের ক্রম, অ্যাডমিনের সেটিং                                                  |

## ৩. কনভেনশন

- **নাম:** টেবিল আর কলাম `snake_case` (Prisma-তে `@@map` / `@map`), কোডে `camelCase`।
- **id:** ইউজারের সাথে জড়িত সারিতে UUIDv7 (`CHAR(36)`)। সময় অনুযায়ী সাজানো থাকে, অনুমান করা যায় না। ছোট lookup টেবিলে (`skills`, `areas`) `INT AUTO_INCREMENT`।
- **টাকা:** সবসময় `INT UNSIGNED`, **পয়সায়** (৳১ = ১০০)। কখনো float বা decimal নয়। হার basis point-এ (`1000` = ১০%)।
- **সময়:** `DATETIME(3)`, **UTC**-তে রাখা। দেখানো হবে `Asia/Dhaka` সময়ে।
- **ফোন:** E.164 (`+8801XXXXXXXXX`), `users.phone` unique।
- **ফাইল:** শুধু storage key (`avatar_key`, `media_key`, `nid_front_key` …), কখনো URL না। নিয়ম: [STORAGE.md](STORAGE.md)।
- **NID:** নম্বর AES-256-GCM দিয়ে এনক্রিপ্ট (`nid_number_enc`), আর একই NID দুবার ঠেকাতে HMAC-SHA256 (`nid_number_hash`, unique)। চাবি থাকে শুধু env-এ।
- **Enum:** মান `UPPER_SNAKE`। `src/contracts`-এর enum-এর সাথে হুবহু মিলতে হবে (`apps/api/src/db/enums-sync.test.ts` না মিললে ফেল করবে)। নতুন enum মান যোগ করলে shared আর বাংলা লেবেলও যোগ করবেন।

## ৪. মুছে ফেলার নিয়ম (`onDelete`)

| নিয়ম       | কোথায়                                                                                                                                        | কেন                                                               |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `Restrict` | বুকিং, টাকা, রিভিউ, অভিযোগ থেকে ইউজার/মিস্ত্রী/বুকিং (যেমন `bookings.customer_id`)                                                               | টাকা আর ইতিহাস কখনো হারাবে না। ইউজার মোছা হয় না, `BLOCKED` করা হয় |
| `Cascade`  | `refresh_tokens`, `push_tokens`, `notifications`, `worker_skills`, `worker_areas`, `portfolio_items`, `booking_media`, `booking_status_logs` | মালিক চলে গেলে এগুলোর আলাদা মূল্য নেই                                |
| `SetNull`  | "কে করেছেন" ধরনের কলাম (`approved_by_id`, `verified_by_id`, `resolved_by_id`, `audit_logs.actor_id` …)                                       | অ্যাডমিন চলে গেলেও রেকর্ড থাকবে                                     |

বাস্তবে ইউজার বা বুকিং মোছা হয় না। অ্যাকাউন্ট বন্ধ = `status: BLOCKED`, বুকিং বন্ধ = `CANCELLED`।

## ৫. গুরুত্বপূর্ণ index আর কোন কুয়েরির জন্য

| Index                                                                     | কুয়েরি                                                            |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `workers(status, availability, avg_rating)`                               | মিস্ত্রী খোঁজা: অনুমোদিত + অনলাইন, রেটিং অনুযায়ী                      |
| `worker_skills(skill_id, worker_id)`, `worker_areas(area_id, worker_id)`  | বিভাগ আর এলাকা দিয়ে ফিল্টার                                       |
| `bookings(customer_id, created_at)`                                       | গ্রাহকের "আমার বুকিং"                                              |
| `bookings(worker_id, status)`                                             | মিস্ত্রীর নতুন বা চলমান বুকিং                                        |
| `bookings(status, created_at)`                                            | অ্যাডমিনের বুকিং টেবিল                                             |
| `bookings(worker_id, scheduled_at)`                                       | বরাদ্দের সময় একই সময়ে দুটো বুকিং ঠেকানো                             |
| `commissions(worker_id, status)`                                          | মিস্ত্রীর বকেয়া                                                    |
| `notifications(user_id, read_at)`                                         | না-পড়া নোটিফিকেশন                                                |
| `audit_logs(entity, entity_id)`                                           | একটা জিনিসের পুরো ইতিহাস                                          |
| `products(is_active, sort_order)`, `product_skills(skill_id, product_id)` | শপের তালিকা, বিভাগ দিয়ে ফিল্টার                                   |
| `orders(buyer_id, created_at)`                                            | ক্রেতার "আমার অর্ডার"                                              |
| `orders(status, created_at)`                                              | অ্যাডমিনের অর্ডার টেবিল                                            |
| `orders(payment_method, trx_id)`                                          | একই TrxID দুবার ঠেকানো (`commission_settlements`-এর সাথেও মিলিয়ে) |

সব তালিকায় cursor pagination (`id` বা `created_at` দিয়ে)। নতুন তালিকা বানালে আগে দেখুন কোন index লাগবে।

## ৬. Transaction-এর নিয়ম (apps/api)

এগুলো সবসময় **একটা Prisma transaction**-এর ভেতরে হবে:

- **বুকিংয়ের অবস্থা বদল:** `bookings` আপডেট + `booking_status_logs`-এ সারি + `notifications`-এ সারি। কোন বদল চলবে তা ঠিক করে `src/contracts`-এর `canTransition()`। push পাঠানো হবে transaction শেষ হওয়ার পর।
- **বরাদ্দ (ASSIGN):** মিস্ত্রীর সারি `SELECT … FOR UPDATE` দিয়ে লক করে একই সময়ের অন্য বুকিং আছে কিনা দেখা।
- **CONFIRMED হলে:** `payments` + `commissions` (হার = বিভাগের `commission_rate_bps`, না থাকলে `app_settings.default_commission_rate_bps`, হিসাব `calculateCommission()`) + `workers.total_jobs` আপডেট।
- **রিভিউ দিলে (গ্রাহক):** `reviews` সারি (`booking_id` unique, দ্বিতীয়বার হলে `REVIEW_ALREADY_EXISTS`) → ওই মিস্ত্রীর সব রিভিউ থেকে `rating_count` আর `avg_rating = averageRating(SUM, COUNT)` + `audit_logs`। রেটিং CONFIRMED-এ না, কারণ তখনো রিভিউ থাকে না।
- **কমিশন মওকুফ (অ্যাডমিন):** সারি `FOR UPDATE` দিয়ে লক → `canWaiveCommission()` (না হলে `COMMISSION_NOT_DUE`) → `WAIVED` + `audit_logs`-এ কারণ।
- **কমিশন পরিশোধ জমা (মিস্ত্রী):** বাছাই করা `commissions` `FOR UPDATE` দিয়ে লক → সবগুলো ওই মিস্ত্রীর আর `DUE` কিনা, যোগফল `amount`-এর সমান কিনা (না হলে `SETTLEMENT_AMOUNT_MISMATCH`) → একই `method` + `trx_id` আগে `PENDING` বা `VERIFIED` থাকলে `TRX_ID_ALREADY_USED` → `commission_settlements` সারি + কমিশনগুলোতে `settlement_id`।
- **কমিশন পরিশোধ যাচাই (অ্যাডমিন):** `VERIFIED` হলে কমিশনগুলো `PAID`। `REJECTED` হলে `settlement_id` খালি, কমিশন আবার `DUE`। আগেই যাচাই হয়ে থাকলে `SETTLEMENT_ALREADY_REVIEWED`। দুটোতেই `audit_logs`।
- **বিরোধ (DISPUTE):** বুকিং `DISPUTED` + `complaints` সারি (গ্রাহক → বরাদ্দকৃত মিস্ত্রী, বিবরণ = কারণ)। `RESOLVE` বা `DISPUTED` থেকে `CANCEL` হলে ওই অভিযোগ `RESOLVED`, `resolution` = নোট বা কারণ।
- **অভিযোগের অবস্থা বদল (অ্যাডমিন):** সারি `FOR UPDATE` দিয়ে লক → `canChangeComplaintStatus()` আর `canCloseComplaint()` (না হলে `COMPLAINT_STATUS_CONFLICT`) → `resolved_by_id`, `resolved_at` + `audit_logs`।
- **অর্ডার দেওয়া (শপ):** দাম `products` থেকে (client-এর দাম কখনো না) → `order_items`-এ নাম আর দাম কপি → `counters` (`order_no`) `FOR UPDATE` → `O26-000123` + প্রথম `order_status_logs` সারি।
- **অর্ডার নিশ্চিত (অ্যাডমিন):** অর্ডারের পণ্যগুলো `FOR UPDATE` দিয়ে লক → স্টক যথেষ্ট কিনা দেখে কমানো → `CONFIRMED` + `order_status_logs`। অনলাইন পেমেন্ট যাচাই (`PAID`) না হলে নিশ্চিত হবে না। বাতিল হলে স্টক ফেরত। TrxID যাচাই `orders` আর `commission_settlements` দুই জায়গায়।
- **মিস্ত্রী অনুমোদন:** `counters` (`worker_code`) `FOR UPDATE` দিয়ে বাড়িয়ে `M247-NNN` বসানো + `audit_logs`।
- **টাকা বা অ্যাডমিনের যেকোনো কাজ** (কমিশন পরিশোধ, ব্লক, পাসওয়ার্ড রিসেট, NID দেখা): `audit_logs`-এ আগের আর পরের মান। action-এর নাম `src/contracts`-এর `AUDIT_ACTIONS` থেকে; `before`/`after` লেখার আগে `redactAuditValue()`।

## ৭. Migration-এর নিয়ম

- schema আর migration-এর মালিক মাহবুব। একটা PR-এ একটাই migration। migration বানানোর আগে `main`-এর ওপর rebase।
- বানানো: `pnpm --filter @mistri/api db:migrate -- --name <short_name>`। তারপর `pnpm --filter @mistri/api db:generate` (Prisma 7-এ নিজে থেকে হয় না)।
- **কিছু মুছে ফেলে এমন migration** (কলাম বা টেবিল drop, rename) মাহবুবের লিখিত অনুমোদন ছাড়া হবে না। নিরাপদ পথ: নতুন কলাম যোগ → কোড বদল → পরের রিলিজে পুরনোটা মোছা।
- চালু হয়ে যাওয়া migration ফাইল কখনো বদলাবেন না। ভুল হলে নতুন migration।
- production-এ শুধু `prisma migrate deploy` চলবে, ডিপ্লয়ের আগে (Phase J)।

| Migration                                          | কী হলো                                                                                                                                                                  |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `20261209174544_init`                              | প্রথম schema: ২২টা টেবিল, FK আর index                                                                                                                                    |
| `20261209221656_replace_otp_with_password`         | `otp_codes` মোছা (অনুমোদিত, খালি ছিল), `users`-এ `failed_login_count`, `locked_until`, `must_change_password`                                                            |
| `20261210005713_add_rocket_bank_and_payment_proof` | `PaymentMethod`-এ `ROCKET`, `BANK_TRANSFER`। `payments` আর `commission_settlements`-এ `sender_account`, `proof_key` (শুধু যোগ, [0004](decisions/0004-manual-payments.md)) |

## ৮. Seed আর ডাটাবেসের নাম

- প্রত্যেক ডেভেলপারের নিজস্ব `mistri_dev_<নাম>` আর `mistri_shadow_<নাম>`। টেস্টের জন্য `mistri_test`। সেটআপ: [apps/api/prisma/README.md](../apps/api/prisma/README.md)।
- `pnpm --filter @mistri/api db:seed` বারবার চালালেও সমস্যা নেই। এতে আসে ৮টা বিভাগ, ফুলবাড়িয়ার পৌরসভা + ৯টা ওয়ার্ড + ১৩টা ইউনিয়ন, একজন নকল অ্যাডমিন, ৫ জন নকল মিস্ত্রী (`M247-001`…`005`), counter আর সেটিং।
- seed শুধু `mistri_dev_*` বা `mistri_test` নামের ডাটাবেসে চলে, অন্য কোথাও না। নকল নম্বরগুলো `+88010…`, যা কোনো অপারেটর দেয় না।
