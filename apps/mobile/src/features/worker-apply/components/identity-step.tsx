import { Image } from 'expo-image';
import { ShieldCheck } from 'lucide-react-native';
import { Controller } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { FormTextField } from '@/components/form/text-field';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { colors, spacing } from '@/theme';
import { images } from '@/theme/images';

import type { ApplyControl } from '../schemas';

import { PhotoField } from './photo-field';

/** Step 3: NID number and photos (private, only the admin sees them), and a face photo. */
export function IdentityStep({ control }: { control: ApplyControl }) {
  return (
    <>
      <View style={styles.privacy}>
        <ShieldCheck size={20} color={colors.primary} />
        <Text variant="caption" color="textMuted" style={styles.flex}>
          NID নম্বর আর ছবি গোপন রাখা হয়। শুধু অ্যাডমিন যাচাইয়ের জন্য দেখবেন, গ্রাহক কখনো দেখবেন না।
        </Text>
      </View>
      <Card>
        <Image
          source={images.guides.nidPhoto}
          style={styles.guide}
          contentFit="contain"
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
        <Text variant="caption" color="textMuted" style={styles.center}>
          NID কার্ড সমান জায়গায় রেখে, আলোতে, পুরো কার্ড ফ্রেমে রেখে ছবি তুলুন।
        </Text>
        <FormTextField
          control={control}
          name="nidNumber"
          label="NID নম্বর"
          placeholder="১০, ১৩ বা ১৭ সংখ্যা"
          keyboardType="number-pad"
          maxLength={21}
        />
        <Controller
          control={control}
          name="nidFront"
          render={({ field, fieldState }) => (
            <PhotoField
              label="NID-এর সামনের ছবি"
              purpose="NID"
              value={field.value}
              onChange={(photo) => {
                field.onChange(photo);
                field.onBlur();
              }}
              error={fieldState.error?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="nidBack"
          render={({ field, fieldState }) => (
            <PhotoField
              label="NID-এর পেছনের ছবি"
              hint="লেখা যেন পরিষ্কার পড়া যায়"
              purpose="NID"
              value={field.value}
              onChange={(photo) => {
                field.onChange(photo);
                field.onBlur();
              }}
              error={fieldState.error?.message}
            />
          )}
        />
      </Card>
      <Card>
        <Controller
          control={control}
          name="avatar"
          render={({ field, fieldState }) => (
            <PhotoField
              label="আপনার ছবি (ইচ্ছা হলে)"
              hint="মুখ পরিষ্কার দেখা গেলে গ্রাহক বেশি ভরসা পান"
              purpose="AVATAR"
              shape="square"
              value={field.value}
              onChange={(photo) => {
                field.onChange(photo);
                field.onBlur();
              }}
              error={fieldState.error?.message}
            />
          )}
        />
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  privacy: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  flex: { flex: 1 },
  guide: { width: 150, height: 150, alignSelf: 'center' },
  center: { textAlign: 'center' },
});
