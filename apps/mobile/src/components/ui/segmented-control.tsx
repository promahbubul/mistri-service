import NativeSegmentedControlClass, {
  type SegmentedControlProps,
} from '@react-native-segmented-control/segmented-control';
import type { ComponentType } from 'react';
import { StyleSheet } from 'react-native';

import { colors, fonts } from '@/theme';

// The library declares its component as a class built from React Native's old typings, which
// React 19's JSX types no longer accept. Same props, typed as a plain component.
const NativeSegmentedControl =
  NativeSegmentedControlClass as unknown as ComponentType<SegmentedControlProps>;

/**
 * Two or three views of one list ("চলমান" / "আগের") as one control, the chosen part raised
 * (@react-native-segmented-control: the system control on iOS, the library's own on Android).
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <NativeSegmentedControl
      values={options.map(([, label]) => label)}
      selectedIndex={Math.max(
        0,
        options.findIndex(([option]) => option === value),
      )}
      onChange={(event) => {
        const option = options[event.nativeEvent.selectedSegmentIndex]?.[0];
        if (option !== undefined && option !== value) onChange(option);
      }}
      appearance="light"
      backgroundColor={colors.muted}
      tintColor={colors.card}
      fontStyle={{ fontFamily: fonts.medium, fontSize: 15, color: colors.textMuted }}
      activeFontStyle={{ fontFamily: fonts.semibold, fontSize: 15, color: colors.primary }}
      style={styles.control}
    />
  );
}

const styles = StyleSheet.create({
  control: { height: 44 },
});
