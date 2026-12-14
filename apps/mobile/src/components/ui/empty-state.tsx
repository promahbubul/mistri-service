import { Inbox, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/theme';

import { Button } from './button';
import { Text } from './text';

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  /** Optional next step, e.g. "মিস্ত্রী বুক করুন". */
  actionLabel?: string;
  onAction?: () => void;
}

/** What a list shows when it has nothing in it. */
export function EmptyState({
  title,
  description,
  icon: Icon = Inbox,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <View style={styles.container}>
      <Icon size={40} color={colors.textMuted} strokeWidth={1.5} />
      <Text variant="heading" style={styles.center}>
        {title}
      </Text>
      {description ? (
        <Text color="textMuted" style={styles.center}>
          {description}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        // A button sits at the start of its parent; the wrapper is what gets centred.
        <View>
          <Button title={actionLabel} variant="action" onPress={onAction} />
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
