import { describe, expect, it } from 'vitest';

import { accessSettingsFormSchema, blockFormSchema, toAccessForm } from './schemas';

describe('accessSettingsFormSchema', () => {
  const form = {
    supportPhone: '০১৩০০০০০৯৯৯',
    maxAccountsPerDevice: '২',
    maxOtpPerDevicePerDay: '5',
    maxOtpPerIpPerDay: '10',
  };

  it('takes Bangla digits and gives the api body', () => {
    expect(accessSettingsFormSchema.parse(form)).toEqual({
      supportPhone: '+8801300000999',
      maxAccountsPerDevice: 2,
      maxOtpPerDevicePerDay: 5,
      maxOtpPerIpPerDay: 10,
    });
  });

  it('turns an empty support number into none', () => {
    expect(accessSettingsFormSchema.parse({ ...form, supportPhone: ' ' }).supportPhone).toBeNull();
  });

  it('refuses limits outside the api range and a bad number', () => {
    expect(accessSettingsFormSchema.safeParse({ ...form, maxAccountsPerDevice: '0' }).success).toBe(
      false,
    );
    expect(accessSettingsFormSchema.safeParse({ ...form, maxOtpPerIpPerDay: '১০০১' }).success).toBe(
      false,
    );
    expect(accessSettingsFormSchema.safeParse({ ...form, supportPhone: '123' }).success).toBe(
      false,
    );
  });

  it('round-trips the saved settings', () => {
    const saved = {
      supportPhone: '+8801300000999',
      maxAccountsPerDevice: 2,
      maxOtpPerDevicePerDay: 5,
      maxOtpPerIpPerDay: 10,
    };
    expect(accessSettingsFormSchema.parse(toAccessForm(saved))).toEqual(saved);
  });
});

describe('blockFormSchema', () => {
  it('checks the value by kind and turns the duration into hours', () => {
    expect(
      blockFormSchema.parse({
        kind: 'PHONE',
        value: '০১৭০০০০০০০১',
        effect: 'BLOCK',
        hours: '24',
        note: '',
      }),
    ).toEqual({ kind: 'PHONE', value: '+8801700000001', effect: 'BLOCK', hours: 24, note: null });
    expect(
      blockFormSchema.parse({
        kind: 'IP',
        value: '203.0.113.5',
        effect: 'ALLOW',
        hours: '',
        note: 'অফিস',
      }),
    ).toMatchObject({ hours: null, note: 'অফিস' });
  });

  it('refuses a bad IP or device id', () => {
    const base = { effect: 'BLOCK', hours: '', note: '' } as const;
    expect(blockFormSchema.safeParse({ ...base, kind: 'IP', value: 'x' }).success).toBe(false);
    expect(blockFormSchema.safeParse({ ...base, kind: 'DEVICE', value: 'short' }).success).toBe(
      false,
    );
  });
});
