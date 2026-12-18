import type { SmsSettings } from '@/contracts';
import { describe, expect, it } from 'vitest';

import { smsSettingsFormSchema, toSmsForm } from './schemas';

const SAVED: SmsSettings = {
  provider: 'BULKSMSBD',
  senderId: '8809600000000',
  apiKeySet: true,
  apiKeyHint: 'Ab12',
  costPerSms: 35,
  lowBalance: 5_000,
  source: 'ADMIN',
  canStoreKey: true,
};

describe('SMS settings form', () => {
  it('never fills the key in', () => {
    expect(toSmsForm(SAVED)).toEqual({
      provider: 'BULKSMSBD',
      senderId: '8809600000000',
      apiKey: '',
    });
  });

  it('leaves an empty key and the cost out so the stored ones stay', () => {
    expect(smsSettingsFormSchema.parse(toSmsForm(SAVED))).toEqual({
      provider: 'BULKSMSBD',
      senderId: '8809600000000',
      apiKey: undefined,
    });
  });

  it('trims a new key', () => {
    const body = smsSettingsFormSchema.parse({
      ...toSmsForm(SAVED),
      apiKey: ' NewKey0000000000Zz99 ',
    });
    expect(body).toMatchObject({ apiKey: 'NewKey0000000000Zz99' });
  });

  it('turns an empty sender ID into null and refuses a bad key', () => {
    expect(smsSettingsFormSchema.parse({ ...toSmsForm(SAVED), senderId: '' }).senderId).toBeNull();
    const bad = smsSettingsFormSchema.safeParse({ ...toSmsForm(SAVED), apiKey: 'short' });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues[0]?.path).toEqual(['apiKey']);
  });
});
