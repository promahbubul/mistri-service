# 0005 — ছবি আর ভিডিও Cloudinary-তে

- **অবস্থা:** ✅ গৃহীত (মাহবুব, ২০২৬-১২-১০)
- **বাতিল করে:** Cloudflare R2 (PR #12-এর presigned PUT)
- **বিস্তারিত নিয়ম:** [STORAGE.md](../STORAGE.md)

## প্রেক্ষাপট

ক্লায়েন্ট ছবি আপলোডের জন্য Cloudinary ব্যবহার করতে চান। Hostinger-এর shared hosting-এ ফাইল রাখলে ডিস্ক, ১২০ সেকেন্ডের timeout আর process-এর সীমায় সমস্যা হতো, তাই ফাইল সার্ভারের বাইরে রাখাই ঠিক।

## সিদ্ধান্ত

- **সই করা সরাসরি আপলোড:** অ্যাপ আমাদের API থেকে সই (signature) নিয়ে ফাইল সরাসরি `https://api.cloudinary.com/v1_1/<cloud>/<image|video>/upload`-এ পাঠায়। API secret শুধু সার্ভারে।
- সার্ভার যা সই করে: `public_id` (আমাদের key), `timestamp`, `allowed_formats`, `overwrite=false`, `type`, আর ছবির জন্য incoming transformation। সই এক ঘণ্টা চলে (Cloudinary-র নিয়ম), কিন্তু একটা সই শুধু একটা নির্দিষ্ট `public_id`-এ কাজ করে, আর `overwrite=false` থাকায় আগের ফাইল ঢাকা যায় না।
- **EXIF/GPS:** ছবিতে আপলোডের সময় incoming transformation `c_limit,w_1600,h_1600/fl_force_strip`। ছবি ছোট হয়, আর লোকেশনসহ সব metadata মুছে তারপর জমা হয়। অ্যাপও আগে ছোট করবে (দুর্বল নেটে কম ডাটা)।
- **Private ফাইল** (NID, বুকিংয়ের ছবি, পেমেন্টের প্রমাণ): `type=authenticated`। দেখানোর জন্য সার্ভার সময়সীমাসহ লিংক দেবে (`private_download_url`, `expires_at`): NID ৫ মিনিট, বাকি ১৫ মিনিট। Cloudinary-র সাধারণ সই করা URL-এর মেয়াদ শেষ হয় না, তাই private ফাইলে ব্যবহার হবে না।
- **সাইজের সীমা:** Cloudinary-তে প্রতি আপলোডে সর্বোচ্চ সাইজের সেটিং নেই (Free প্ল্যানের নিজস্ব সীমা ছবি ১০ MB, ভিডিও ১০০ MB)। তাই অ্যাপ key জমা দিলে সার্ভার Cloudinary Admin API থেকে আসল `bytes`, `format` আর ফোল্ডার দেখে। আমাদের সীমা না মানলে ফাইল মুছে (`destroy`) `400` দেয়।
- **পরিবেশ আলাদা:** dev আর production-এর ফাইল আলাদা মূল ফোল্ডারে (`CLOUDINARY_FOLDER` = `mistri-dev` / `mistri-prod`)। DB-তে শুধু আমাদের key থাকে, ফোল্ডার যোগ করে সার্ভার।
- **প্যাকেজ:** API-তে `cloudinary` (অফিশিয়াল Node SDK, সই আর Admin API-র জন্য)। অ্যাপে কোনো SDK লাগবে না, সাধারণ `multipart/form-data` POST।

## খরচ (Free প্ল্যান, ২০২৬-১২-১০)

মাসে ২৫ credit। ১ credit = ১ GB storage, অথবা ১ GB bandwidth, অথবা ১,০০০টা transformation। লঞ্চের জন্য যথেষ্ট। সীমাগুলো "soft"। ছাড়িয়ে গেলে Cloudinary জানায়।

## খোলা প্রশ্ন

- **ব্যবসার কাজে Free প্ল্যান চালানো যায় কিনা,** Cloudinary-র ডকে লেখা পাইনি। [Terms of Use](https://cloudinary.com/tou) দেখে মাহবুব নিশ্চিত করবেন।
- Admin API-র কল-সীমা (Free প্ল্যানে ঘণ্টায় কতটা) যাচাই করা হয়নি। আমাদের পরিমাণে সমস্যা হওয়ার কথা না, তবে শিহাব কাজের সময় দেখবেন।

## সূত্র

- [Authentication signatures](https://cloudinary.com/documentation/authentication_signatures)
- [Upload API reference](https://cloudinary.com/documentation/image_upload_api_reference)
- [Control access to media](https://cloudinary.com/documentation/control_access_to_media)
- [Transformation reference (force_strip)](https://cloudinary.com/documentation/transformation_reference)
- [Pricing](https://cloudinary.com/pricing) · [Compare plans](https://cloudinary.com/pricing/compare-plans)
