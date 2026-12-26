import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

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
    </View>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: 'center', paddingTop: spacing.xl, paddingBottom: spacing.md },
  // The picture is 714 x 391.
  logo: { width: 160, height: 88 },
});
