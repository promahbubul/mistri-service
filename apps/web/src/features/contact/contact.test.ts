import { beforeEach, describe, expect, it } from 'vitest';

import { resetMockContactMessages, sendContactMessageRoute } from '@/mocks/contact-messages';

import { contactFormSchema, EMPTY_CONTACT_FORM } from './schemas';

const filled = {
  name: 'রহিম',
  phone: '01712345678',
  area: 'ফুলবাড়ীয়া',
  topic: 'PRODUCT',
  message: 'সিমেন্টের দাম জানতে চাই।',
};

describe('contact form schema', () => {
  it('asks for a topic while it is still empty', () => {
    const result = contactFormSchema.safeParse({ ...filled, topic: '' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('যোগাযোগের বিষয় বাছুন');
  });

  it('gives the API body with the phone in E.164', () => {
    expect(contactFormSchema.parse(filled)).toEqual({ ...filled, phone: '+8801712345678' });
  });

  it('starts empty and invalid', () => {
    expect(contactFormSchema.safeParse(EMPTY_CONTACT_FORM).success).toBe(false);
  });
});

describe('mock POST /contact-messages', () => {
  beforeEach(resetMockContactMessages);

  it('accepts a message, rejects a bad one and limits to 5 in a row', () => {
    expect(sendContactMessageRoute({ ...filled, message: 'ছোট' }).status).toBe(400);
    for (let i = 0; i < 5; i += 1) expect(sendContactMessageRoute(filled).status).toBe(201);
    expect(sendContactMessageRoute(filled).status).toBe(429);
  });
});
