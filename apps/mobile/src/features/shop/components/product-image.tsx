import { Image } from 'expo-image';
import { Package } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors } from '@/theme';

/** A square product photo, whole and never cropped; a box icon when it is missing or broken. */
export function ProductImage({ uri, label }: { uri: string | undefined; label?: string }) {
  // The address that failed, so a new picture in the same place gets its own chance.
  const [failed, setFailed] = useState<string>();
  if (!uri || failed === uri) {
    return (
      <View style={[styles.square, styles.missing]}>
        <Package size={40} color={colors.textMuted} strokeWidth={1.5} />
      </View>
    );
  }
  return (
    <Image
      source={{ uri }}
      style={styles.square}
      contentFit="contain"
      accessible={label !== undefined}
      accessibilityLabel={label}
      onError={() => setFailed(uri)}
    />
  );
}

const styles = StyleSheet.create({
  square: { width: '100%', aspectRatio: 1, backgroundColor: colors.card },
  missing: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.muted },
});
