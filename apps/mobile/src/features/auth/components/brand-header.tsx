import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { spacing } from '@/theme';
import { images } from '@/theme/images';

/** Logo and name at the top of the login and register screens. */
export function BrandHeader() {
  return (
    <View style={styles.brand}>
      <Image
        source={images.brand.logoMark}
        style={styles.logo}
        contentFit="contain"
        accessibilityLabel="মিস্ত্রী ২৪/৭ লোগো"
      />
      <Text variant="title" color="primary">
        মিস্ত্রী{' '}
        <Text variant="title" color="action">
          ২৪/৭
        </Text>
      </Text>
      <Text color="textMuted">যাচাই করা মিস্ত্রী, ঘরে বসেই</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.lg },
  logo: { width: 72, height: 72, marginBottom: spacing.sm },
});
