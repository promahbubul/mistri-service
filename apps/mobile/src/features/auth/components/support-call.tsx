import { Phone } from 'lucide-react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { callSupport, phoneLabel, SUPPORT_SOON_MESSAGE, useSupportPhone } from '@/lib/support';
import { colors } from '@/theme';

/** "সাপোর্টে কল করুন" with the admin's number, or a note while none is set. */
export function SupportCallButton() {
  const phone = useSupportPhone();
  if (!phone) return <Text color="textMuted">{SUPPORT_SOON_MESSAGE}</Text>;
  return (
    <Button
      title={`সাপোর্টে কল করুন: ${phoneLabel(phone)}`}
      variant="outline"
      fullWidth
      icon={<Phone size={18} color={colors.text} />}
      onPress={() => void callSupport()}
    />
  );
}
