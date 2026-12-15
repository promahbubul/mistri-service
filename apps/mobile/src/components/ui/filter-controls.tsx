import { toBanglaDigits } from '@/contracts';
import { Check, Search, SlidersHorizontal, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import { colors, fonts, radius, spacing } from '@/theme';

import { Text } from './text';

/** "ফিল্টার" with how many are on; opens the list's filter sheet. */
export function FilterButton({ count, onPress }: { count: number; onPress: () => void }) {
  const active = count > 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={active ? `ফিল্টার, ${toBanglaDigits(count)}টা চালু` : 'ফিল্টার'}
      onPress={onPress}
      style={({ pressed }) => [
        styles.filterButton,
        active && styles.filterActive,
        pressed && styles.pressed,
      ]}
    >
      <SlidersHorizontal size={18} color={active ? colors.primary : colors.text} />
      <Text variant="label" color={active ? 'primary' : 'text'}>
        ফিল্টার
      </Text>
      {active ? (
        <View style={styles.badge}>
          <Text variant="caption" color="primaryForeground" weight="bold">
            {toBanglaDigits(count)}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** A search box with the icon inside; searches a moment after typing stops. */
export function SearchInput({
  value,
  onSearch,
  placeholder,
  maxLength,
}: {
  value: string | undefined;
  onSearch: (q: string | undefined) => void;
  placeholder: string;
  maxLength?: number;
}) {
  const [text, setText] = useState(value ?? '');
  const latest = useRef(onSearch);
  const applied = useRef(value);
  useEffect(() => {
    latest.current = onSearch;
  });
  // Filters cleared elsewhere ("সব ফিল্টার মুছুন") empty the box too.
  useEffect(() => {
    if (value === undefined && applied.current !== undefined) {
      applied.current = undefined;
      setText('');
    }
  }, [value]);
  useEffect(() => {
    const next = text.trim() || undefined;
    if (next === applied.current) return;
    const timer = setTimeout(
      () => {
        applied.current = next;
        latest.current(next);
      },
      next ? 400 : 0,
    );
    return () => clearTimeout(timer);
  }, [text]);

  return (
    <View style={styles.search}>
      <Search size={18} color={colors.textMuted} />
      <TextInput
        style={styles.searchInput}
        value={text}
        onChangeText={setText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        maxLength={maxLength}
        returnKeyType="search"
        accessibilityLabel={placeholder}
      />
      {text ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="খোঁজা মুছুন"
          hitSlop={8}
          onPress={() => setText('')}
        >
          <X size={18} color={colors.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** One choice of a single-choice group in a filter sheet, e.g. how to sort. */
export function OptionRow({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Text color={selected ? 'primary' : 'text'} weight={selected ? 'semibold' : undefined}>
        {label}
      </Text>
      {selected ? <Check size={20} color={colors.primary} /> : null}
    </Pressable>
  );
}

/** An on/off filter in a filter sheet. */
export function SwitchRow({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.flex}>
        <Text>{label}</Text>
        {hint ? (
          <Text variant="caption" color="textMuted">
            {hint}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        accessibilityLabel={label}
        trackColor={{ true: colors.primary, false: colors.border }}
        thumbColor={colors.card}
      />
    </View>
  );
}

/** A titled group inside a filter sheet. */
export function SheetSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="label" color="textMuted">
        {title}
      </Text>
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.7 },
  filterButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  filterActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
    backgroundColor: colors.primary,
  },
  search: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text,
    paddingVertical: spacing.sm,
  },
  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  section: { gap: spacing.xs },
  sectionBody: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
  },
});
