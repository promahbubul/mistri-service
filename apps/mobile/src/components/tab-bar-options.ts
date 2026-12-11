import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts } from '@/theme';

/** Icon + Bangla label; the default 49 is too short and clips the label. */
const TAB_BAR_HEIGHT = 62;

/** Shared look of the customer and worker tab bars. */
export function useTabBarScreenOptions() {
  const insets = useSafeAreaInsets();
  return {
    headerShown: false,
    tabBarActiveTintColor: colors.primary,
    tabBarInactiveTintColor: colors.textMuted,
    tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 18 },
    tabBarStyle: {
      backgroundColor: colors.card,
      borderTopColor: colors.border,
      // Setting a height replaces the default one, so the bottom safe area must be added back.
      height: TAB_BAR_HEIGHT + insets.bottom,
    },
  } as const;
}
