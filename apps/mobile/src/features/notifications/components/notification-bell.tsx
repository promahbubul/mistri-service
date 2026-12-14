import { toBanglaDigits } from '@/contracts';
import { router } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { colors, MIN_TOUCH_SIZE, radius } from '@/theme';

import { useUnreadCount } from '../hooks';
import { badgeText } from '../notifications';

/** The bell on the home tab of both roles. */
export function NotificationBell() {
  const unread = useUnreadCount().data ?? 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unread > 0 ? `নোটিফিকেশন, ${toBanglaDigits(unread)}টি নতুন` : 'নোটিফিকেশন'}
      onPress={() => router.push('/notifications')}
      style={({ pressed }) => [styles.bell, pressed && styles.pressed]}
    >
      <Bell size={22} color={colors.text} />
      {unread > 0 ? (
        <View style={styles.badge}>
          <Text variant="caption" weight="semibold" color="dangerForeground" style={styles.count}>
            {badgeText(unread)}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bell: {
    width: MIN_TOUCH_SIZE,
    height: MIN_TOUCH_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  badge: {
    position: 'absolute',
    top: 2,
    right: 0,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.danger,
  },
  count: { fontSize: 11, lineHeight: 16 },
});
