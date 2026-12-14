import { CloudOff } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/theme';

import { Button } from './button';
import { Text } from './text';

export interface ErrorStateProps {
  /** Bangla message safe to show (the API's error.message), or the default below. */
  message?: string;
  onRetry?: () => void;
  /** True while the retry is running. */
  retrying?: boolean;
}

/** What a screen or list shows when loading failed. */
export function ErrorState({
  message = 'তথ্য আনা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।',
  onRetry,
  retrying = false,
}: ErrorStateProps) {
  return (
    <View style={styles.container} accessibilityRole="alert">
      <CloudOff size={40} color={colors.danger} strokeWidth={1.5} />
      <Text variant="heading" style={styles.center}>
        কিছু একটা সমস্যা হয়েছে
      </Text>
      <Text color="textMuted" style={styles.center}>
        {message}
      </Text>
      {onRetry ? (
        // See EmptyState: the wrapper is what gets centred.
        <View>
          <Button title="আবার চেষ্টা করুন" variant="outline" loading={retrying} onPress={onRetry} />
        </View>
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
  center: { textAlign: 'center' },
});
