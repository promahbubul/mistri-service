import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { colors, radius, spacing } from '@/theme';

export interface QuickAction {
  label: string;
  image: number;
  onPress: () => void;
}

/** A row of four picture shortcuts: book, find a worker, shop, help. */
export function QuickActions({ actions }: { actions: QuickAction[] }) {
  return (
    <View style={styles.row}>
      {actions.map((action) => (
        <Pressable
          key={action.label}
          accessibilityRole="button"
          accessibilityLabel={action.label}
          onPress={action.onPress}
          style={({ pressed }) => [styles.cell, pressed && styles.pressed]}
        >
          <View style={styles.tile}>
            <Image source={action.image} style={styles.image} contentFit="contain" />
          </View>
          <Text variant="caption" weight="semibold" style={styles.label} numberOfLines={2}>
            {action.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  cell: { flex: 1, alignItems: 'center', gap: spacing.xs },
  tile: {
    width: '100%',
    aspectRatio: 1,
    maxWidth: 80,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: { width: '72%', height: '72%' },
  label: { textAlign: 'center' },
  pressed: { opacity: 0.75 },
});
