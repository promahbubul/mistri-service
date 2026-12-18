import { describe, expect, it } from 'vitest';

import { ApiError } from '@/lib/api-error';

import { formatWait } from './components/otp-field';
import { authErrorMessage, needsSupport } from './errors';

const apiError = (code: string) => new ApiError({ status: 429, code, message: 'API-র লেখা' });

describe('OTP limits', () => {
  it('shows the wait as minutes and seconds in Bangla', () => {
    expect(formatWait(120)).toBe('২:০০');
    expect(formatWait(65)).toBe('১:০৫');
    expect(formatWait(9)).toBe('০:০৯');
  });

  it('sends the user to support only for limits support can lift', () => {
    expect(needsSupport(apiError('OTP_LIMIT_REACHED'))).toBe(true);
    expect(needsSupport(apiError('RESET_LIMIT_REACHED'))).toBe(true);
    expect(needsSupport(apiError('ACCESS_BLOCKED'))).toBe(true);
    expect(needsSupport(apiError('OTP_RESEND_TOO_SOON'))).toBe(false);
  });

  it('uses our own wording for the limit errors', () => {
    expect(authErrorMessage(apiError('OTP_LIMIT_REACHED'))).toContain('আজ এই নম্বরে');
    expect(authErrorMessage(apiError('SOMETHING_ELSE'))).toBe('API-র লেখা');
  });
});
