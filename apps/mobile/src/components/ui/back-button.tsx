import { router, type Href } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';

import { colors, MIN_TOUCH_SIZE, spacing } from '@/theme';

/** "ফিরে যান": the previous screen, or `fallback` when the screen was opened directly. */
export function BackButton({ fallback }: { fallback: Href }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="ফিরে যান"
      onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback))}
      style={styles.back}
    >
      <ArrowLeft size={22} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  back: {
    width: MIN_TOUCH_SIZE,
    height: MIN_TOUCH_SIZE,
    marginLeft: -spacing.sm,
    marginBottom: -spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
