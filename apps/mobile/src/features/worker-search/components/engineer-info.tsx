import { toBanglaDigits, type EngineerInfo as EngineerInfoData } from '@/contracts';
import { GraduationCap } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { colors, spacing } from '@/theme';

import { consultationFeeText } from '../format';

/** An engineer's degree, membership and fee (decision 0008). The certificate is never public. */
export function EngineerInfo({ engineer }: { engineer: EngineerInfoData }) {
  return (
    <View style={styles.box}>
      <View style={styles.title}>
        <GraduationCap size={20} color={colors.primary} />
        <Text variant="heading">ইঞ্জিনিয়ারিং যোগ্যতা</Text>
      </View>
      <Text>
        {engineer.degree}, {engineer.institution} ({toBanglaDigits(engineer.passingYear)})
      </Text>
      {engineer.membershipNo ? (
        <Text variant="caption" color="textMuted">
          সদস্য নম্বর: {engineer.membershipNo}
        </Text>
      ) : null}
      <Text variant="caption" color="textMuted">
        পরামর্শ ফি: {consultationFeeText(engineer.consultationFee)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.xs },
  title: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
