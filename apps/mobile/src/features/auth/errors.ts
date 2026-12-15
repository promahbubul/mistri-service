import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';

import { toApiError } from '@/lib/api-error';

/** Our own wording for the auth errors people meet most; other codes keep the API's Bangla text. */
const AUTH_MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: 'ফোন নম্বর বা পাসওয়ার্ড ভুল। আবার চেষ্টা করুন।',
  ACCOUNT_LOCKED:
    'অনেকবার ভুল পাসওয়ার্ড দেওয়ায় অ্যাকাউন্ট কিছুক্ষণের জন্য বন্ধ আছে। ১৫ মিনিট পরে আবার চেষ্টা করুন।',
  USER_BLOCKED: 'এই অ্যাকাউন্ট বন্ধ করা হয়েছে। সাহায্যের জন্য সাপোর্টে যোগাযোগ করুন।',
  PHONE_ALREADY_REGISTERED: 'এই নম্বরে আগেই অ্যাকাউন্ট খোলা হয়েছে। লগইন করুন।',
  INVALID_OTP: 'OTP ভুল। আবার দেখে লিখুন।',
  RATE_LIMITED: 'অনেকবার চেষ্টা হয়েছে। একটু পরে আবার চেষ্টা করুন।',
};

/**
 * Puts an API error on the form: field messages next to their fields, the rest as one
 * form-level message, which is returned (null when every message found a field).
 */
export function applyApiError<T extends FieldValues>(
  error: unknown,
  fields: readonly Path<T>[],
  setError: UseFormSetError<T>,
): string | null {
  const apiError = toApiError(error);
  let unplaced = false;
  for (const [path, message] of Object.entries(apiError.fieldErrors())) {
    // The api names the part too: "body.phone".
    const name = path.replace(/^(body|query|params)\./, '');
    const field = fields.find((f) => f === name);
    if (field) setError(field, { type: 'server', message });
    else unplaced = true;
  }
  if (apiError.details.length > 0 && !unplaced) return null;
  return AUTH_MESSAGES[apiError.code] ?? apiError.message;
}
