# ফাইল স্টোরেজ (Cloudflare R2)

> কোডে নিয়মগুলো আছে `@mistri/shared`-এর `src/uploads.ts`-এ (`UPLOAD_RULES`)। এই ডক আর ওই ফাইল সবসময় একসাথে বদলাবে।

## কীভাবে আপলোড হয়

```mermaid
sequenceDiagram
  participant App as App (web/mobile)
  participant API as apps/api
  participant R2 as Cloudflare R2
  App->>App: ছবি ছোট করা + নতুন করে encode (EXIF মুছে যায়)
  App->>API: POST /uploads/presign { purpose, contentType, sizeBytes }
  API->>API: UPLOAD_RULES দিয়ে যাচাই, key বানানো
  API-->>App: { key, uploadUrl, method: PUT, headers, expiresAt }
  App->>R2: PUT uploadUrl (ঠিক ওই headers দিয়ে)
  App->>API: যে endpoint-এ ফাইল লাগবে, সেখানে key পাঠানো (যেমন PATCH /me { avatarKey })
  API->>API: isUploadKeyOwnedBy(key, purpose, userId) + R2-এ HEAD দিয়ে ফাইল আছে কিনা দেখা
```

ফাইলের বাইট কখনো API সার্ভারের মধ্য দিয়ে যায় না। এতে VPS-এর ব্যান্ডউইথ আর মেমরি বাঁচে।

## Bucket আর নিয়ম

| purpose           | bucket  | ধরন                  | সর্বোচ্চ সাইজ           | দেখার URL                                                     |
| ----------------- | ------- | -------------------- | --------------------- | ------------------------------------------------------------- |
| `AVATAR`          | public  | jpeg, png, webp      | ৫ MB                  | CDN-এর স্থায়ী URL                                              |
| `PORTFOLIO`       | public  | jpeg, png, webp, mp4 | ছবি ৫ MB, ভিডিও ৫০ MB | CDN-এর স্থায়ী URL                                              |
| `NID`             | private | jpeg, png, webp      | ৫ MB                  | শুধু অ্যাডমিন, ৫ মিনিটের signed URL। প্রতিবার দেখা `audit_logs`-এ |
| `BOOKING_REQUEST` | private | jpeg, png, webp      | ৫ MB                  | ওই বুকিংয়ের গ্রাহক, মিস্ত্রী আর অ্যাডমিন, ১৫ মিনিটের signed URL    |
| `BOOKING_BEFORE`  | private | jpeg, png, webp      | ৫ MB                  | ওই একই                                                        |
| `BOOKING_AFTER`   | private | jpeg, png, webp      | ৫ MB                  | ওই একই                                                        |

- **দুটো bucket:** `mistri-public` (CDN বা custom domain দিয়ে খোলা) আর `mistri-private` (কখনো public না)। dev আর production-এর bucket আলাদা।
- বুকিংয়ের ছবি private, কারণ এগুলো মানুষের বাড়ির ভেতরের ছবি।
- ভিডিও শুধু portfolio-তে। `booking_media` টেবিলে media type-এর কলাম নেই, তাই বুকিংয়ে শুধু ছবি।

## Key-এর নিয়ম

`<prefix>/<userId>/<fileId>.<ext>`, যেমন `avatars/0193…/0194….webp`

- `prefix` purpose থেকে আসে (`avatars`, `portfolio`, `nid`, `booking-request`, `booking-before`, `booking-after`)।
- `userId` হলো আপলোড যিনি করলেন তাঁর UUID। `fileId` সার্ভারের বানানো নতুন র‍্যান্ডম UUID।
- ফোন নম্বর, নাম বা আসল ফাইলের নামের মতো কোনো ব্যক্তিগত তথ্য key-তে থাকবে না।
- Client যখন কোনো key ফেরত পাঠায়, API **অবশ্যই** `isUploadKeyOwnedBy(key, purpose, currentUserId)` দিয়ে যাচাই করবে। এতে কেউ অন্যের ফাইলের key বসাতে পারবে না, আর এর জন্য আলাদা DB টেবিল লাগে না।
- DB-তে শুধু key রাখা হয় (`avatar_key`, `media_key`, `nid_front_key` …), পুরো URL কখনো না। API উত্তরে URL বানিয়ে দেয়।

## নিরাপত্তা

- **presign-এর সময় সইয়ের মধ্যে `Content-Type` আর `Content-Length` থাকবে।** ফলে অন্য সাইজ বা অন্য ধরনের ফাইল পাঠালে R2 নিজেই আটকে দেবে। upload URL ৫ মিনিট চলবে (`UPLOAD_URL_TTL_SECONDS`)।
- **EXIF/GPS:** সার্ভার বাইট দেখে না, তাই app আপলোডের আগে ছবি ছোট করে নতুন করে encode করবে (লম্বা দিক `CLIENT_IMAGE_MAX_DIMENSION` = ১৬০০px, quality `CLIENT_IMAGE_QUALITY` = ০.৮)। নতুন করে encode করলে EXIF আর লোকেশন মুছে যায়, ছবিও ছোট হয়।
  - মোবাইল: `expo-image-manipulator` (`manipulateAsync` → resize → `SaveFormat.WEBP` বা `JPEG`)
  - ওয়েব: `<canvas>`-এ এঁকে `toBlob('image/webp', 0.8)`
  - ভিডিও নতুন করে encode করা হয় না। portfolio ভিডিও public, তাই app-এ মিস্ত্রীকে জানাতে হবে যে ভিডিওতে বাড়ির ঠিকানা বা মুখ দেখা যেতে পারে।
- SVG, GIF বা অন্য কোনো ধরন চলবে না (SVG-তে স্ক্রিপ্ট থাকতে পারে)।
- private bucket-এর signed URL কখনো লগে বা DB-তে রাখা হবে না।
- আপলোড হয়েছে কিন্তু কোথাও ব্যবহার হয়নি এমন ফাইল: R2-এর lifecycle rule দিয়ে পরে মোছা হবে (Phase J)।

## `.env` (apps/api)

```
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_PUBLIC_BUCKET=mistri-public-dev
R2_PRIVATE_BUCKET=mistri-private-dev
R2_PUBLIC_BASE_URL=https://<public-bucket-domain>
```

API token-এর অনুমতি শুধু ওই দুটো bucket-এ Object Read & Write। আসল মান কখনো Git-এ যাবে না, শুধু `apps/api/.env.example`-এ খালি নাম থাকবে।

## কে কী করবেন

- **শিহাব (Phase D):**
  - `lib/storage` (`@aws-sdk/client-s3` + `s3-request-presigner`, endpoint `https://<account>.r2.cloudflarestorage.com`)
  - `POST /uploads/presign` (`presignUploadBodySchema` → `buildUploadKey` → presigned PUT)
  - key গ্রহণ করে এমন প্রতিটা endpoint-এ `isUploadKeyOwnedBy` + `HeadObject`
  - private ফাইলের জন্য signed GET (`readUrlTtlSeconds`)
- **সাকিব:**
  - ছবি বাছা বা তোলা → ছোট করা → presign → PUT → key পাঠানো
  - আপলোড চলার সময়, ব্যর্থ হলে আর "ফাইল অনেক বড়" হলে বাংলা বার্তা (সীমা `UPLOAD_RULES` থেকে নেবেন, হাতে লিখবেন না)
- **মাহবুব:** R2-এ bucket আর API token তৈরি, CORS (শুধু আমাদের web origin থেকে PUT), lifecycle rule।
