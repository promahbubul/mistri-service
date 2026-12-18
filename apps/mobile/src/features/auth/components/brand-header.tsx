import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { spacing } from '@/theme';
import { images } from '@/theme/images';

/** The logo (it carries the name) at the top of the login and register screens. */
export function BrandHeader() {
  return (
    <View style={styles.brand}>
      <Image
        source={images.brand.logo}
        style={styles.logo}
        contentFit="contain"
        accessibilityLabel="মিস্ত্রী ২৪/৭"
      />
      <Text color="textMuted">যাচাই করা মিস্ত্রী, ঘরে বসেই</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.lg },
  // The picture is 714 x 391.
  logo: { width: 220, height: 120, marginBottom: spacing.sm },
});
