/**
 * Fake /contact-messages and /admin/contact-messages for the MSW handlers. Rules come from
 * src/contracts, like the api. Sending 5 messages in a row gives 429, like the per-IP limit.
 */
import {
  adminListContactMessagesQuerySchema,
  CONTACT_MESSAGE_ERROR_MESSAGES,
  contactMessageReceiptSchema,
  contactMessageSchema,
  createContactMessageBodySchema,
  dataResponse,
  paginatedResponse,
  updateContactMessageBodySchema,
  type ContactMessage,
} from '@/contracts';

import { fail, ok, validationError, type MockResult } from './bookings';

const SEND_LIMIT = 5;

const seedMessages = (): ContactMessage[] => [
  {
    id: '0194a1b2-0000-7000-8000-00000000c001',
    name: 'রহিম উদ্দিন',
    phone: '+8801300000801',
    area: 'ফুলবাড়ীয়া, ময়মনসিংহ',
    topic: 'PRODUCT',
    message: 'সিমেন্ট আর রডের দাম জানতে চাই। বাড়িতে ডেলিভারি দেওয়া যাবে কি?',
    status: 'NEW',
    handledBy: null,
    handledAt: null,
    createdAt: '2026-12-31T04:30:00.000Z',
  },
  {
    id: '0194a1b2-0000-7000-8000-00000000c002',
    name: 'করিম স্টোর',
    phone: '+8801300000802',
    area: 'ত্রিশাল, ময়মনসিংহ',
    topic: 'SHOP_PARTNER',
    message: 'আমার দোকানের ইলেকট্রিক পণ্য আপনাদের মাধ্যমে বিক্রি করতে চাই।',
    status: 'READ',
    handledBy: null,
    handledAt: null,
    createdAt: '2026-12-30T09:15:00.000Z',
  },
];

let messages = seedMessages();
let sentCount = 0;
export const resetMockContactMessages = () => {
  messages = seedMessages();
  sentCount = 0;
};

/** POST /contact-messages (no login). */
export function sendContactMessageRoute(body: unknown): MockResult {
  if (sentCount >= SEND_LIMIT) {
    return fail(429, 'RATE_LIMITED', 'অনেকবার চেষ্টা হয়েছে, একটু পরে আবার চেষ্টা করুন');
  }
  const parsed = createContactMessageBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  sentCount += 1;
  const message: ContactMessage = {
    id: crypto.randomUUID(),
    ...parsed.data,
    status: 'NEW',
    handledBy: null,
    handledAt: null,
    createdAt: new Date().toISOString(),
  };
  messages.unshift(message);
  return ok(
    dataResponse(contactMessageReceiptSchema),
    { data: { id: message.id, createdAt: message.createdAt } },
    201,
  );
}

/** GET /admin/contact-messages and PATCH /admin/contact-messages/:id. The caller checks staff. */
export function adminContactMessageRoute(
  method: string,
  id: string,
  body: unknown,
  query: Record<string, unknown>,
  actor: { id: string; name: string | null },
): MockResult {
  if (method === 'GET') {
    const parsed = adminListContactMessagesQuerySchema.safeParse(query);
    if (!parsed.success) return validationError(parsed.error.issues);
    const { status, topic, limit, cursor } = parsed.data;
    const rows = messages.filter(
      (message) => (!status || message.status === status) && (!topic || message.topic === topic),
    );
    const start = cursor ? rows.findIndex((message) => message.id === cursor) + 1 : 0;
    const page = rows.slice(start, start + limit);
    const more = start + limit < rows.length;
    return ok(paginatedResponse(contactMessageSchema), {
      data: page,
      meta: { nextCursor: more ? (page.at(-1)?.id ?? null) : null },
    });
  }
  const saved = messages.find((message) => message.id === id);
  if (!saved) {
    return fail(
      404,
      'CONTACT_MESSAGE_NOT_FOUND',
      CONTACT_MESSAGE_ERROR_MESSAGES.CONTACT_MESSAGE_NOT_FOUND,
    );
  }
  const parsed = updateContactMessageBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const done = parsed.data.status === 'DONE';
  if (saved.status !== parsed.data.status) {
    saved.status = parsed.data.status;
    saved.handledBy = done ? actor : null;
    saved.handledAt = done ? new Date().toISOString() : null;
  }
  return ok(dataResponse(contactMessageSchema), { data: saved });
}
