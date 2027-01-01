import { describe, expect, it } from 'vitest';

import {
  CONTACT_TOPICS,
  CONTACT_TOPIC_LABELS,
  adminListContactMessagesQuerySchema,
  createContactMessageBodySchema,
} from './index.ts';

describe('contact message body', () => {
  it('trims text and stores a local phone in E.164', () => {
    expect(
      createContactMessageBodySchema.parse({
        name: ' রহিম ',
        phone: '017-1234 5678',
        area: ' ফুলবাড়ীয়া ',
        topic: 'SHOP_PARTNER',
        message: '  আমার দোকানের পণ্য যুক্ত করতে চাই।  ',
      }),
    ).toEqual({
      name: 'রহিম',
      phone: '+8801712345678',
      area: 'ফুলবাড়ীয়া',
      topic: 'SHOP_PARTNER',
      message: 'আমার দোকানের পণ্য যুক্ত করতে চাই।',
    });
  });

  it('needs every field, a real topic and a message of 10+ characters', () => {
    const result = createContactMessageBodySchema.safeParse({
      name: ' ',
      phone: '01712345678',
      area: 'ফুলবাড়ীয়া',
      topic: 'OTHER',
      message: 'ছোট',
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path[0]).sort()).toEqual([
      'message',
      'name',
      'topic',
    ]);
  });

  it('has a Bangla label for every topic', () => {
    expect(Object.keys(CONTACT_TOPIC_LABELS).sort()).toEqual([...CONTACT_TOPICS].sort());
  });
});

describe('admin contact message list query', () => {
  it('defaults the page size and takes optional filters', () => {
    expect(adminListContactMessagesQuerySchema.parse({ status: 'NEW' })).toEqual({
      limit: 20,
      status: 'NEW',
    });
  });
});
