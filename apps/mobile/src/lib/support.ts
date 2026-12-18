import { dataResponse, formatPhoneLocal, supportContactSchema, toBanglaDigits } from '@/contracts';
import { useQuery } from '@tanstack/react-query';
import { Alert, Linking } from 'react-native';

import { apiRequest } from './api-client';

/** E.164, e.g. +8801…, built into the app; the admin's number (GET /support-contact) wins. */
const BUILT_IN_PHONE = process.env.EXPO_PUBLIC_SUPPORT_PHONE || null;

export const SUPPORT_SOON_MESSAGE = 'সাপোর্ট নম্বর শীঘ্রই দেওয়া হবে।';

/** The number as people read it (Bangla digits). */
export const phoneLabel = (phone: string) => toBanglaDigits(formatPhoneLocal(phone));

const fetchSupportPhone = async () =>
  (await apiRequest({ url: '/support-contact' }, dataResponse(supportContactSchema))).data.phone;

/** The support number, the admin's when set; null while none is known. */
export function useSupportPhone(): string | null {
  const contact = useQuery({
    queryKey: ['support-contact'],
    queryFn: fetchSupportPhone,
    staleTime: 60 * 60_000,
  });
  return contact.data ?? BUILT_IN_PHONE;
}

/** Opens the phone dialer with the support number (the admin's, else the built-in one). */
export async function callSupport(): Promise<void> {
  const phone = (await fetchSupportPhone().catch(() => null)) ?? BUILT_IN_PHONE;
  if (!phone) {
    Alert.alert('সাপোর্ট', SUPPORT_SOON_MESSAGE);
    return;
  }
  Linking.openURL(`tel:${phone}`).catch(() =>
    Alert.alert('সাপোর্ট', `এই নম্বরে কল করুন: ${phoneLabel(phone)}`),
  );
}
