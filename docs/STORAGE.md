# ফাইল স্টোরেজ (Cloudinary)

> সিদ্ধান্ত: [0005-cloudinary-uploads.md](decisions/0005-cloudinary-uploads.md)। কোডে নিয়মগুলো আছে `src/contracts`-এর `src/uploads.ts`-এ (`UPLOAD_RULES`)। এই ডক আর ওই ফাইল সবসময় একসাথে বদলাবে।

## কীভাবে আপলোড হয়

```mermaid
sequenceDiagram
  participant App as App (web/mobile)
  participant API as apps/api
  participant CL as Cloudinary
  App->>App: ছবি ছোট করা (দুর্বল নেটে কম ডাটা)
  App->>API: POST /uploads/sign { purpose, contentType, sizeBytes }
  API->>API: UPLOAD_RULES দিয়ে যাচাই, key বানানো, সই করা
  API-->>App: { key, uploadUrl, method: POST, fields, expiresAt }
  App->>CL: POST uploadUrl (multipart: fields + file)
  CL->>CL: সই যাচাই, ধরন যাচাই, ছোট করা + metadata মোছা
  App->>API: যে endpoint-এ ফাইল লাগবে, সেখানে key পাঠানো (যেমন PATCH /me { avatarKey })
  API->>API: isUploadKeyOwnedBy(key, purpose, userId)
  API->>CL: Admin API: ফাইল আছে কিনা, bytes, format
  API->>CL: সীমা না মানলে destroy, তারপর 400
```

ফাইলের বাইট কখনো আমাদের সার্ভারের মধ্য দিয়ে যায় না। Hostinger-এর ১২০ সেকেন্ডের সীমা, ডিস্ক আর মেমরি সব বাঁচে।

## নিয়ম

| purpose           | Cloudinary `type` | ধরন                  | সর্বোচ্চ সাইজ           | দেখার URL                                                                              |
| ----------------- | ----------------- | -------------------- | --------------------- | -------------------------------------------------------------------------------------- |
| `AVATAR`          | `upload` (public) | jpeg, png, webp      | ৫ MB                  | Cloudinary CDN-এর স্থায়ী URL                                                            |
| `PORTFOLIO`       | `upload` (public) | jpeg, png, webp, mp4 | ছবি ৫ MB, ভিডিও ৫০ MB | Cloudinary CDN-এর স্থায়ী URL                                                            |
| `PRODUCT`         | `upload` (public) | jpeg, png, webp      | ৫ MB                  | Cloudinary CDN-এর স্থায়ী URL। আপলোড শুধু অ্যাডমিন ([0006](decisions/0006-product-shop.md)) |
| `SKILL`           | `upload` (public) | jpeg, png, webp      | ২ MB                  | ক্যাটাগরির ছবি। আপলোড শুধু অ্যাডমিন ([0008](decisions/0008-engineers.md))                  |
| `NID`             | `authenticated`   | jpeg, png, webp      | ৫ MB                  | শুধু অ্যাডমিন, ৫ মিনিটের লিংক। প্রতিবার দেখা `audit_logs`-এ                                |
| `BOOKING_REQUEST` | `authenticated`   | jpeg, png, webp      | ৫ MB                  | ওই বুকিংয়ের গ্রাহক, মিস্ত্রী আর অ্যাডমিন, ১৫ মিনিটের লিংক                                   |
| `BOOKING_BEFORE`  | `authenticated`   | jpeg, png, webp      | ৫ MB                  | ওই একই                                                                                 |
| `BOOKING_AFTER`   | `authenticated`   | jpeg, png, webp      | ৫ MB                  | ওই একই                                                                                 |
| `PAYMENT_PROOF`   | `authenticated`   | jpeg, png, webp      | ৫ MB                  | যিনি জমা দিলেন আর অ্যাডমিন, ১৫ মিনিটের লিংক ([0004](decisions/0004-manual-payments.md)) |

- বুকিংয়ের ছবি private, কারণ এগুলো মানুষের বাড়ির ভেতরের ছবি। পেমেন্টের স্ক্রিনশটে অ্যাকাউন্ট নম্বর থাকে, তাই ওটাও private।
- ভিডিও শুধু portfolio-তে। `booking_media` টেবিলে media type-এর কলাম নেই, তাই বুকিংয়ে শুধু ছবি।
- Free প্ল্যানে Cloudinary নিজেই ছবি ১০ MB আর ভিডিও ১০০ MB-এর বেশি নেয় না। আমাদের সীমা এর চেয়ে কম, সেটা API যাচাই করে।

## Key-এর নিয়ম

`<prefix>/<userId>/<fileId>`, যেমন `avatars/0193…/0194…` (শেষে extension নেই, Cloudinary-র `public_id`-তে লাগে না)

- `prefix` purpose থেকে আসে (`avatars`, `portfolio`, `nid`, `booking-request`, `booking-before`, `booking-after`, `payment-proof`, `products`)।
- `userId` হলো আপলোড যিনি করলেন তাঁর UUID। `fileId` সার্ভারের বানানো নতুন র‍্যান্ডম UUID।
- ফোন নম্বর, নাম বা আসল ফাইলের নামের মতো কোনো ব্যক্তিগত তথ্য key-তে থাকবে না।
- Cloudinary-তে আসল `public_id` হয় `<CLOUDINARY_FOLDER>/<key>` (যেমন `mistri-prod/avatars/…`)। ফোল্ডার যোগ করে শুধু API। DB আর client শুধু key জানে।
- Client যখন কোনো key ফেরত পাঠায়, API **অবশ্যই** `isUploadKeyOwnedBy(key, purpose, currentUserId)` দিয়ে যাচাই করবে। এতে কেউ অন্যের ফাইলের key বসাতে পারবে না, আর এর জন্য আলাদা DB টেবিল লাগে না।
- DB-তে শুধু key রাখা হয় (`avatar_key`, `media_key`, `nid_front_key`, `proof_key` …), পুরো URL কখনো না। API উত্তরে URL বানিয়ে দেয়।

## সই কীভাবে হয় (শিহাবের জন্য)

API-র উত্তরে `fields`-এ যা থাকবে, app সেগুলো হুবহু `multipart/form-data`-তে পাঠাবে, শেষে `file`:

| field             | মান                                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------------- |
| `api_key`         | `CLOUDINARY_API_KEY` (গোপন না)                                                                                |
| `timestamp`       | এখনকার Unix সেকেন্ড                                                                                            |
| `public_id`       | `<CLOUDINARY_FOLDER>/<key>`                                                                                   |
| `type`            | `upload` বা `authenticated` (উপরের টেবিল)                                                                     |
| `allowed_formats` | যেমন `jpg,png,webp` (ভিডিওতে `mp4`)                                                                           |
| `overwrite`       | `false`                                                                                                       |
| `transformation`  | শুধু ছবিতে: `c_limit,w_1600,h_1600/fl_force_strip`                                                              |
| `signature`       | `api_key`, `file`, `cloud_name`, `resource_type` বাদে বাকিগুলো দিয়ে, SDK-র `cloudinary.utils.api_sign_request` |

- `uploadUrl` = `https://api.cloudinary.com/v1_1/<cloud>/image/upload` (ভিডিও হলে `video/upload`)।
- Cloudinary একটা সই এক ঘণ্টা মানে। আমরা `expiresAt` দেব ৫ মিনিট (`UPLOAD_URL_TTL_SECONDS`), app তার আগেই আপলোড শুরু করবে।
- `upload_preset` বা unsigned আপলোড কখনো চালু হবে না।

## নিরাপত্তা

- **API secret** শুধু `apps/api/.env`-এ। app, লগ বা Git-এ কখনো না।
- **EXIF/GPS:** incoming transformation-এর `fl_force_strip` দিয়ে Cloudinary জমা করার আগেই সব metadata মুছে ফেলে, তাই app ভুলে গেলেও লোকেশন থাকে না। তবু app আগে ছবি ছোট করবে (লম্বা দিক `CLIENT_IMAGE_MAX_DIMENSION` = ১৬০০px, quality `CLIENT_IMAGE_QUALITY` = ০.৮), যাতে কম ডাটা খরচ হয়।
  - মোবাইল: `expo-image-manipulator` (`manipulateAsync` → resize → `SaveFormat.WEBP` বা `JPEG`)
  - ওয়েব: `<canvas>`-এ এঁকে `toBlob('image/webp', 0.8)`
  - ভিডিও থেকে metadata মোছা হয় না। portfolio ভিডিও public, তাই app-এ মিস্ত্রীকে জানাতে হবে যে ভিডিওতে বাড়ির ঠিকানা বা মুখ দেখা যেতে পারে।
- **সাইজ:** Cloudinary-তে আপলোডের সর্বোচ্চ সাইজ সই করে দেওয়া যায় না। তাই key জমা দেওয়ার সময় API Admin API (`api.resource`) থেকে আসল `bytes` আর `format` দেখে। বেশি হলে `uploader.destroy` করে `400 VALIDATION_ERROR`।
- **Private ফাইল** (`authenticated`): দেখার লিংক `cloudinary.utils.private_download_url(public_id, format, { type: 'authenticated', expires_at })`। NID ৫ মিনিট, বাকি ১৫ মিনিট (`readUrlTtlSeconds`)। সাধারণ সই করা delivery URL-এর মেয়াদ শেষ হয় না, তাই private ফাইলে ব্যবহার হবে না।
- SVG, GIF বা অন্য কোনো ধরন চলবে না (SVG-তে স্ক্রিপ্ট থাকতে পারে)।
- private ফাইলের লিংক কখনো লগে বা DB-তে রাখা হবে না।
- আপলোড হয়েছে কিন্তু কোথাও ব্যবহার হয়নি এমন ফাইল: Hostinger cron দিয়ে দিনে একবার Admin API থেকে ২৪ ঘণ্টার পুরোনো, DB-তে নেই এমন ফাইল মোছা হবে (Phase J)।
- পুরোনো avatar বা মুছে ফেলা portfolio আইটেমের ফাইল: নতুনটা সেভ হওয়ার পর API `destroy` করবে।

## `.env` (apps/api)

```
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
CLOUDINARY_FOLDER=mistri-dev
```

production-এ `CLOUDINARY_FOLDER=mistri-prod`। আসল মান কখনো Git-এ যাবে না, শুধু `apps/api/.env.example`-এ খালি নাম থাকবে।

## খরচ

Free প্ল্যান: মাসে ২৫ credit (১ credit = ১ GB storage, অথবা ১ GB bandwidth, অথবা ১,০০০টা transformation)। ছবি ছোট করে রাখায় একটা ছবি সাধারণত ২০০–৪০০ KB। মাহবুব মাসে একবার Cloudinary ড্যাশবোর্ডে ব্যবহার দেখবেন।

## কে কী করবেন

- **শিহাব (Phase D):**
  - `lib/storage` (`cloudinary` SDK): সই, Admin API দিয়ে যাচাই, destroy, private লিংক
  - `POST /uploads/sign` (`signUploadBodySchema` → `buildUploadKey` → সই)
  - key গ্রহণ করে এমন প্রতিটা endpoint-এ `isUploadKeyOwnedBy` + Admin API যাচাই
  - private ফাইলের জন্য সময়সীমাসহ লিংক (`readUrlTtlSeconds`)
- **সাকিব:**
  - ছবি বাছা বা তোলা → ছোট করা → sign → Cloudinary-তে POST → key পাঠানো
  - আপলোড চলার সময়, ব্যর্থ হলে আর "ফাইল অনেক বড়" হলে বাংলা বার্তা (সীমা `UPLOAD_RULES` থেকে নেবেন, হাতে লিখবেন না)
- **মাহবুব:** Cloudinary অ্যাকাউন্ট আর API key তৈরি, dev আর prod-এর জন্য আলাদা key, Terms of Use দেখে Free প্ল্যান ব্যবসায় চলবে কিনা নিশ্চিত করা, মাসিক ব্যবহার দেখা।
