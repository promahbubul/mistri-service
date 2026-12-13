# API ডকুমেন্টেশন

> প্রতিটা endpoint-এর বিস্তারিত (body, query, উত্তর) আসে OpenAPI থেকে, এখানে হাতে লেখা হয় না। এই পাতায় শুধু সব endpoint-এর একই নিয়মগুলো। endpoint-এর তালিকা: [IMPLEMENTATION_PLAN §৬](IMPLEMENTATION_PLAN.md#৬-ধাপে-ধাপে-বাস্তবায়ন)। কাঠামো: [ARCHITECTURE.md](ARCHITECTURE.md)।

## Swagger

| কী               | কোথায়                                                                        |
| ---------------- | ---------------------------------------------------------------------------- |
| Swagger UI       | `/api/v1/docs` (লোকালে `http://localhost:5000/api/v1/docs`)                  |
| OpenAPI 3.1 JSON | `/api/v1/docs/openapi.json` (web আর mobile চাইলে এখান থেকে টাইপ বানাতে পারে) |

document বানায় `apps/api/src/contracts/openapi.ts`-এর `createApiRegistry()` আর `generateOpenApiDocument()`। schema-তে `.meta({ id: 'Name' })` থাকলে সেটা component হয়ে যায়।

### নতুন route যোগ করলে (শিহাব)

```ts
registry.registerPath({
  method: 'post',
  path: '/complaints',
  security: [{ bearerAuth: [] }],
  request: { body: { content: { 'application/json': { schema: createComplaintBodySchema } } } },
  responses: {
    201: {
      description: 'Created',
      content: { 'application/json': { schema: dataResponse(complaintSchema) } },
    },
  },
});
```

- route-এর `validate()` আর এখানে **একই** shared schema। আলাদা schema বানাবেন না।
- query schema (`listXxxQuerySchema`) `request.query`-তে দিলে parameter হয়ে যায়, component হয় না।
- `/internal/cron/*` আর `/health`, `/ready` পাবলিক document-এ যাবে না।

## সাধারণ নিয়ম

| বিষয়          | নিয়ম                                                                                                              |
| ------------- | ----------------------------------------------------------------------------------------------------------------- |
| ঠিকানা        | `https://api.mistri24seven.com/api/v1/...`। `/health` আর `/ready` রুটে, `/api/v1`-এর বাইরে                         |
| লগইন          | `Authorization: Bearer <accessToken>`। মেয়াদ শেষ হলে `401`, তখন `POST /auth/refresh`, তারপর আবার চেষ্টা            |
| সফল উত্তর      | একটা জিনিস: `{ "data": … }`। তালিকা: `{ "data": [ … ], "meta": { "nextCursor": "…" \| null } }`                   |
| তৈরি হলে      | `201` আর নতুন জিনিসটা `data`-তে। শুধু কাজ হলে (যেমন read-all) `200` আর ছোট ফল                                        |
| pagination    | `?cursor=&limit=`। `limit` ১–১০০, না দিলে ২০। পরের পাতার জন্য আগের উত্তরের `meta.nextCursor` পাঠান; `null` মানে শেষ |
| boolean query | `?unreadOnly=true` বা `false` লেখায় (`1`, `yes` চলবে না)                                                          |
| টাকা          | পয়সায় পূর্ণসংখ্যা: `240000` = ৳২,৪০০                                                                                 |
| সময়           | ISO-8601 UTC: `2026-12-12T04:00:00.000Z`। শুধু তারিখ লাগলে (রিপোর্ট, আয়) ঢাকার তারিখ `YYYY-MM-DD`                    |
| ফোন           | যেকোনো রূপে পাঠানো যায় (`01712345678`, `+8801712345678`), উত্তরে সবসময় `+8801712345678`                             |
| id            | UUID। বিভাগ আর এলাকা পূর্ণসংখ্যা                                                                                     |
| ভাষা          | `error.message` আর সব লেবেল বাংলা, সরাসরি ব্যবহারকারীকে দেখানো যায়                                                 |

## ভুলের উত্তর

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "দেওয়া তথ্য সঠিক নয়",
    "details": [{ "path": "phone", "message": "সঠিক মোবাইল নম্বর দিন (যেমন 01712345678)" }]
  }
}
```

- `code` দেখে app কাজ ঠিক করে, `message` দেখায়। `details` শুধু `VALIDATION_ERROR`-এ, form-এর ঘরের পাশে দেখানোর জন্য।
- সব `code` আছে `common.ts`-এর `API_ERROR_CODES`-এ। কোনো module নতুন code চাইলে আগে সেখানে যোগ হবে (মাহবুবকে বলুন)।
- বাংলা `message` আছে প্রতিটা module-এর `*_ERROR_MESSAGES`-এ (যেমন `SHOP_ERROR_MESSAGES`, `COMPLAINT_ERROR_MESSAGES`)।
- `500`-এ কখনো ভেতরের খবর (stack, SQL) যাবে না, শুধু `INTERNAL_ERROR` আর সাধারণ বাংলা লেখা।

| HTTP  | কখন                                                            | code-এর উদাহরণ                                                   |
| ----- | -------------------------------------------------------------- | ---------------------------------------------------------------- |
| `400` | body, query বা params schema-য় মেলে না                         | `VALIDATION_ERROR`                                               |
| `401` | লগইন নেই বা token-এর মেয়াদ শেষ, ভুল পাসওয়ার্ড                    | `UNAUTHENTICATED`, `INVALID_CREDENTIALS`                         |
| `403` | লগইন আছে কিন্তু এই রোলের অনুমতি নেই, বা ব্লক                       | `FORBIDDEN`, `USER_BLOCKED`, `WORKER_NOT_APPROVED`               |
| `404` | নেই, **বা অন্যের জিনিস** (আছে কিনা বলা হয় না)                   | `NOT_FOUND`, `BOOKING_NOT_FOUND`, `ORDER_NOT_FOUND`              |
| `409` | এখনকার অবস্থায় করা যায় না, বা আগেই আছে                          | `BOOKING_STATUS_CONFLICT`, `TRX_ID_ALREADY_USED`, `OUT_OF_STOCK` |
| `413` | রিপোর্ট অনেক বড় (প্রস্তাব, এখনো বানানো হয়নি)                      | `REPORT_TOO_LARGE`                                               |
| `429` | অনেক বেশি request, বা অনেকবার ভুল পাসওয়ার্ডে অ্যাকাউন্ট কিছুক্ষণ বন্ধ | `RATE_LIMITED`, `ACCOUNT_LOCKED`                                 |
| `503` | ডাটাবেস বা বাইরের সেবা (Cloudinary) পাওয়া যাচ্ছে না             | `INTERNAL_ERROR`                                                 |

HTTP status বেছে নেয় API (`new AppError(status, code, message)`)। টেবিলটা শিহাবের এখনকার কোড থেকে নেওয়া (২০২৬-১২-১২)। নতুন code-এ এটা মেনে চলুন, যাতে app সব জায়গায় একভাবে সামলাতে পারে।

## অবস্থা বদলানোর endpoint

বুকিং, অর্ডার, মিস্ত্রীর অ্যাকাউন্ট আর অভিযোগের প্রতিটা ধাপ আলাদা `POST` (যেমন `POST /bookings/:id/accept`, `POST /admin/orders/:id/confirm`)। কোন অবস্থায় কোন ধাপ চলে, সেটা shared-এর টেবিলে (`BOOKING_TRANSITIONS`, `ORDER_TRANSITIONS` …)। উত্তরের `actions` বলে এই ব্যবহারকারী এখন কী কী করতে পারেন, UI সেটা দেখেই বোতাম দেখায়। একই সময়ে দুজন বদলালে একজন `409` পান, তখন app নতুন করে লোড করে।
