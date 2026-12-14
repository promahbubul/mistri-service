import { ScrollView, StyleSheet } from 'react-native';

import { spacing } from '@/theme';

import { Chip } from './chip';

/** "সব" and one chip per value, scrolling sideways when they do not fit. */
export function FilterChips<T extends string>({
  values,
  labels,
  value,
  onChange,
}: {
  values: readonly T[];
  labels: Record<T, string>;
  /** undefined = all. */
  value: T | undefined;
  onChange: (value: T | undefined) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      style={styles.bleed}
    >
      <Chip label="সব" selected={value === undefined} onPress={() => onChange(undefined)} />
      {values.map((item) => (
        <Chip
          key={item}
          label={labels[item]}
          selected={value === item}
          onPress={() => onChange(item)}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  /** Scrolls to the edge of the screen, past the list's padding. */
  bleed: { marginHorizontal: -spacing.md, flexGrow: 0 },
  row: { gap: spacing.sm, paddingHorizontal: spacing.md },
});
