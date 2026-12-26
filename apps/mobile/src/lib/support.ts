import {
  dataResponse,
  formatPhoneLocal,
  supportContactSchema,
  toBanglaDigits,
  type SupportContact,
} from '@/contracts';
import { useQuery } from '@tanstack/react-query';
import { Alert, Linking } from 'react-native';

import { apiRequest } from './api-client';

export const SUPPORT_SOON_MESSAGE = 'সাপোর্ট নম্বর শীঘ্রই দেওয়া হবে।';

/** The number as people read it (Bangla digits). */
export const phoneLabel = (phone: string) => toBanglaDigits(formatPhoneLocal(phone));

const fetchSupportContact = async () =>
  (await apiRequest({ url: '/support-contact' }, dataResponse(supportContactSchema))).data;

/** What the admin set in the settings (GET /support-contact): phone, WhatsApp, email, address. */
export function useSupportContact(): SupportContact | undefined {
  const contact = useQuery({
    queryKey: ['support-contact'],
    queryFn: fetchSupportContact,
    staleTime: 60 * 60_000,
  });
  return contact.data;
}

/** The support number; null while none is known. */
export function useSupportPhone(): string | null {
  return useSupportContact()?.phone ?? null;
}

/** Opens the phone dialer with the support number the admin set. */
export async function callSupport(): Promise<void> {
  const phone = (await fetchSupportContact().catch(() => null))?.phone;
  if (!phone) {
    Alert.alert('সাপোর্ট', SUPPORT_SOON_MESSAGE);
    return;
  }
  Linking.openURL(`tel:${phone}`).catch(() =>
    Alert.alert('সাপোর্ট', `এই নম্বরে কল করুন: ${phoneLabel(phone)}`),
  );
}
