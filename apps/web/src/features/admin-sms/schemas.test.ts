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
  it('shows taka and never the key', () => {
    expect(toSmsForm(SAVED)).toEqual({
      provider: 'BULKSMSBD',
      senderId: '8809600000000',
      apiKey: '',
      costPerSms: '0.35',
      lowBalance: '50',
    });
  });

  it('sends poisha, and leaves an empty key out so the stored one stays', () => {
    expect(smsSettingsFormSchema.parse(toSmsForm(SAVED))).toEqual({
      provider: 'BULKSMSBD',
      senderId: '8809600000000',
      apiKey: undefined,
      costPerSms: 35,
      lowBalance: 5_000,
    });
  });

  it('takes Bangla digits and a new key', () => {
    const body = smsSettingsFormSchema.parse({
      ...toSmsForm(SAVED),
      apiKey: ' NewKey0000000000Zz99 ',
      costPerSms: '০.৪০',
    });
    expect(body).toMatchObject({ apiKey: 'NewKey0000000000Zz99', costPerSms: 40 });
  });

  it('turns an empty sender ID into null and refuses a bad key', () => {
    expect(smsSettingsFormSchema.parse({ ...toSmsForm(SAVED), senderId: '' }).senderId).toBeNull();
    const bad = smsSettingsFormSchema.safeParse({ ...toSmsForm(SAVED), apiKey: 'short' });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues[0]?.path).toEqual(['apiKey']);
  });
});
