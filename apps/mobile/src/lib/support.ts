import { formatPhoneLocal, toBanglaDigits } from '@mistri/shared';
import { Alert, Linking } from 'react-native';

/** E.164, e.g. +8801…; not decided yet, so it may be missing. */
const SUPPORT_PHONE = process.env.EXPO_PUBLIC_SUPPORT_PHONE || null;

/** The support number as people read it (Bangla digits), or null while it is not set. */
export const supportPhoneLabel = SUPPORT_PHONE
  ? toBanglaDigits(formatPhoneLocal(SUPPORT_PHONE))
  : null;

export const SUPPORT_SOON_MESSAGE = 'সাপোর্ট নম্বর শীঘ্রই দেওয়া হবে।';

/** Opens the phone dialer with the support number. */
export function callSupport(): void {
  if (!SUPPORT_PHONE) {
    Alert.alert('সাপোর্ট', SUPPORT_SOON_MESSAGE);
    return;
  }
  Linking.openURL(`tel:${SUPPORT_PHONE}`).catch(() =>
    Alert.alert('সাপোর্ট', `এই নম্বরে কল করুন: ${supportPhoneLabel}`),
  );
}
