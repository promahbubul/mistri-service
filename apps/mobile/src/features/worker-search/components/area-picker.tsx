import { AREA_TYPE_LABELS, buildAreaTree, type Area, type AreaNode } from '@mistri/shared';
import { Check, ChevronDown, MapPin, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import { colors, MIN_TOUCH_SIZE, radius, spacing } from '@/theme';

interface Row {
  area: Area | null;
  depth: number;
}

/** The tree as an indented list, parents before their children. */
function flatten(nodes: AreaNode[], depth = 0): Row[] {
  return nodes.flatMap((node) => [{ area: node, depth }, ...flatten(node.children, depth + 1)]);
}

export function AreaPicker({
  areas,
  value,
  onChange,
  emptyLabel = 'সব এলাকা',
  invalid = false,
}: {
  areas: Area[];
  value: number | undefined;
  onChange: (areaId: number | undefined) => void;
  /** What "no area" is called: সব এলাকা in search, "এলাকা বাছুন" in a form. */
  emptyLabel?: string;
  /** Red border, for a form field with a message under it. */
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const rows = useMemo<Row[]>(
    () => [{ area: null, depth: 0 }, ...flatten(buildAreaTree(areas))],
    [areas],
  );
  const selected = areas.find((a) => a.id === value);

  const pick = (areaId: number | undefined) => {
    onChange(areaId);
    setOpen(false);
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`এলাকা: ${selected?.nameBn ?? emptyLabel}। বদলাতে চাপুন`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.trigger,
          invalid && styles.invalid,
          pressed && styles.pressed,
        ]}
      >
        <MapPin size={18} color={colors.primary} />
        <Text variant="label" style={styles.flex} numberOfLines={1}>
          {selected?.nameBn ?? emptyLabel}
        </Text>
        <ChevronDown size={18} color={colors.textMuted} />
      </Pressable>

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={styles.sheet} edges={['top', 'bottom']}>
          <View style={styles.header}>
            <Text variant="heading">এলাকা বাছুন</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="বন্ধ করুন"
              onPress={() => setOpen(false)}
              style={styles.close}
            >
              <X size={22} color={colors.text} />
            </Pressable>
          </View>
          <FlatList
            data={rows}
            keyExtractor={(row) => String(row.area?.id ?? 'all')}
            renderItem={({ item }) => {
              const active = (item.area?.id ?? undefined) === value;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => pick(item.area?.id)}
                  style={({ pressed }) => [
                    styles.row,
                    { paddingLeft: spacing.md + item.depth * spacing.lg },
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.flex}>
                    <Text weight={item.depth === 0 ? 'semibold' : 'regular'}>
                      {item.area?.nameBn ?? emptyLabel}
                    </Text>
                    {item.area ? (
                      <Text variant="caption" color="textMuted">
                        {AREA_TYPE_LABELS[item.area.type]}
                      </Text>
                    ) : null}
                  </View>
                  {active ? <Check size={20} color={colors.primary} /> : null}
                </Pressable>
              );
            }}
          />
        </SafeAreaView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    minHeight: MIN_TOUCH_SIZE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
  },
  invalid: { borderColor: colors.danger },
  sheet: { flex: 1, backgroundColor: colors.card },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  close: {
    width: MIN_TOUCH_SIZE,
    height: MIN_TOUCH_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    minHeight: MIN_TOUCH_SIZE + 8,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.muted,
  },
  flex: { flex: 1 },
  pressed: { opacity: 0.7 },
});
