import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme';
import { images } from '@/theme/images';

import { Button } from './button';
import { Text } from './text';

export interface ErrorStateProps {
  /** Bangla message safe to show (the API's error.message), or the default below. */
  message?: string;
  onRetry?: () => void;
  /** True while the retry is running. */
  retrying?: boolean;
  /** The server could not be reached at all: shows the no-internet picture. */
  offline?: boolean;
}

/** What a screen or list shows when loading failed. */
export function ErrorState({
  message = 'তথ্য আনা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।',
  onRetry,
  retrying = false,
  offline = false,
}: ErrorStateProps) {
  return (
    <View style={styles.container} accessibilityRole="alert">
      <Image
        source={offline ? images.system.noInternet : images.system.error}
        style={styles.illustration}
        contentFit="contain"
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
      <Text variant="heading" style={styles.center}>
        {offline ? 'ইন্টারনেট সংযোগ নেই' : 'কিছু একটা সমস্যা হয়েছে'}
      </Text>
      <Text color="textMuted" style={styles.center}>
        {message}
      </Text>
      {onRetry ? (
        <Button title="আবার চেষ্টা করুন" variant="outline" loading={retrying} onPress={onRetry} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.md,
  },
  illustration: { width: 140, height: 140, marginBottom: spacing.xs },
  center: { textAlign: 'center' },
});
