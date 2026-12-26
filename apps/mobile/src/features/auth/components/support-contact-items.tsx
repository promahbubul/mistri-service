import { Mail, MapPin, MessageCircle } from 'lucide-react-native';
import { Alert, Linking } from 'react-native';

import { ListItem } from '@/components/ui/list-item';
import { phoneLabel, useSupportContact } from '@/lib/support';
import { colors } from '@/theme';

const open = (url: string, fallback: string) =>
  void Linking.openURL(url).catch(() => Alert.alert('সাপোর্ট', fallback));

/** WhatsApp, email and office address from the admin's settings; a line is hidden when not set. */
export function SupportContactItems() {
  const contact = useSupportContact();
  if (!contact) return null;
  const { whatsapp, email, address, hours } = contact;
  return (
    <>
      {whatsapp ? (
        <ListItem
          title="WhatsApp-এ লিখুন"
          subtitle={phoneLabel(whatsapp)}
          icon={<MessageCircle size={20} color={colors.primary} />}
          onPress={() =>
            open(`https://wa.me/${whatsapp.slice(1)}`, `WhatsApp: ${phoneLabel(whatsapp)}`)
          }
        />
      ) : null}
      {email ? (
        <ListItem
          title="ইমেইল করুন"
          subtitle={email}
          icon={<Mail size={20} color={colors.primary} />}
          onPress={() => open(`mailto:${email}`, `ইমেইল: ${email}`)}
        />
      ) : null}
      {address ? (
        <ListItem
          title="অফিসের ঠিকানা"
          subtitle={hours ? `${address}\n${hours}` : address}
          icon={<MapPin size={20} color={colors.primary} />}
        />
      ) : null}
    </>
  );
}
