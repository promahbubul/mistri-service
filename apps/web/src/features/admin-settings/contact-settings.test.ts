import { DEFAULT_CONTACT_SETTINGS } from '@/contracts';
import { describe, expect, it } from 'vitest';

import { contactSettingsFormSchema, toContactForm } from './schemas';

// Made-up values (AGENTS.md hard rule 3).
const empty = toContactForm(DEFAULT_CONTACT_SETTINGS);

describe('contactSettingsFormSchema', () => {
  it('turns empty boxes into null', () => {
    expect(contactSettingsFormSchema.parse(empty)).toEqual(DEFAULT_CONTACT_SETTINGS);
  });

  it('accepts Bangla digits and normalises phones to E.164', () => {
    const parsed = contactSettingsFormSchema.parse({
      ...empty,
      phone: '০১৭০০০০০০০১',
      whatsapp: '01700000002',
      email: ' support@example.com ',
      address: '  Test road  ',
    });
    expect(parsed).toMatchObject({
      phone: '+8801700000001',
      whatsapp: '+8801700000002',
      email: 'support@example.com',
      address: 'Test road',
      hours: null,
    });
  });

  it('refuses a wrong phone or email', () => {
    const fields = (changes: Partial<typeof empty>) =>
      (contactSettingsFormSchema.safeParse({ ...empty, ...changes }).error?.issues ?? []).map(
        (issue) => issue.path[0],
      );
    expect(fields({ phone: '123' })).toEqual(['phone']);
    expect(fields({ email: 'not-an-email' })).toEqual(['email']);
  });

  it('shows saved phones in local form', () => {
    const form = toContactForm({ ...DEFAULT_CONTACT_SETTINGS, phone: '+8801700000001' });
    expect(contactSettingsFormSchema.parse(form).phone).toBe('+8801700000001');
  });
});
