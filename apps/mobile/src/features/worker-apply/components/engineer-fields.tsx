import {
  ENGINEER_DEGREE_MAX_LENGTH,
  ENGINEER_INSTITUTION_MAX_LENGTH,
  ENGINEER_MEMBERSHIP_MAX_LENGTH,
} from '@/contracts';
import { GraduationCap } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useFormState, useWatch } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { FormError } from '@/components/form/form-error';
import { FormTextField } from '@/components/form/text-field';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { colors, spacing } from '@/theme';

import type { ProfileControl } from '../schemas';

/**
 * The engineer's degree and fee, shown while an ENGINEER skill is chosen (decision 0008).
 * `certificate` is the photo field, which only the application has.
 */
export function EngineerFields({
  control,
  certificate,
}: {
  control: ProfileControl;
  certificate?: ReactNode;
}) {
  const engineer = useWatch({ control, name: 'engineer' });
  const { errors } = useFormState({ control, name: 'engineer' });
  if (!engineer) return null;

  return (
    <Card>
      <View style={styles.title}>
        <GraduationCap size={20} color={colors.primary} />
        <Text variant="label">ইঞ্জিনিয়ারিং যোগ্যতা</Text>
      </View>
      <FormError message={errors.engineer?.message} />
      <FormTextField
        control={control}
        name="engineer.degree"
        label="ডিগ্রি"
        placeholder="যেমন বিএসসি ইন সিভিল ইঞ্জিনিয়ারিং"
        maxLength={ENGINEER_DEGREE_MAX_LENGTH}
      />
      <FormTextField
        control={control}
        name="engineer.institution"
        label="প্রতিষ্ঠান"
        placeholder="যেমন বুয়েট"
        maxLength={ENGINEER_INSTITUTION_MAX_LENGTH}
      />
      <FormTextField
        control={control}
        name="engineer.passingYear"
        label="পাসের বছর"
        placeholder="যেমন ২০১৮"
        keyboardType="number-pad"
        maxLength={4}
      />
      <FormTextField
        control={control}
        name="engineer.membershipNo"
        label="IEB বা অন্য সদস্য নম্বর (ইচ্ছা হলে)"
        placeholder="যেমন M-12345"
        maxLength={ENGINEER_MEMBERSHIP_MAX_LENGTH}
      />
      <FormTextField
        control={control}
        name="engineer.consultationFee"
        label="পরামর্শ ফি (টাকা)"
        placeholder="যেমন ১০০০"
        hint="খালি রাখলে গ্রাহক দেখবেন 'আলোচনা সাপেক্ষে'"
        keyboardType="number-pad"
        maxLength={6}
      />
      {certificate}
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
