import { toBanglaDigits } from '@mistri/shared';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Chip } from '@/components/ui/chip';
import { Text } from '@/components/ui/text';
import { spacing } from '@/theme';

export interface Choice {
  id: number;
  label: string;
  icon?: (selected: boolean) => ReactNode;
}

/** Pick several, up to `max`; once full, the rest stay off until one is removed. */
export function ChoiceChips({
  choices,
  value,
  onChange,
  max,
}: {
  choices: Choice[];
  value: number[];
  onChange: (ids: number[]) => void;
  max: number;
}) {
  const full = value.length >= max;
  return (
    <View style={styles.wrap}>
      {choices.map((choice) => {
        const selected = value.includes(choice.id);
        return (
          <Chip
            key={choice.id}
            label={choice.label}
            selected={selected}
            icon={choice.icon?.(selected)}
            onPress={() => {
              if (selected) onChange(value.filter((id) => id !== choice.id));
              else if (!full) onChange([...value, choice.id]);
            }}
          />
        );
      })}
    </View>
  );
}

/** "২/৫টা বাছা হয়েছে", or the validation message. */
export function ChoiceCount({ count, max, error }: { count: number; max: number; error?: string }) {
  return (
    <Text variant="caption" color={error ? 'danger' : 'textMuted'}>
      {error ??
        `${toBanglaDigits(count)}/${toBanglaDigits(max)}টা বাছা হয়েছে${count >= max ? ' (আর বাছা যাবে না)' : ''}`}
    </Text>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
