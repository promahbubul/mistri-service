import { formatTaka, type BookingSummary } from '@mistri/shared';
import { router } from 'expo-router';
import { CalendarClock, MapPin, UserRound } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { SkillIcon } from '@/features/worker-search/components/skill-icon';
import { formatDateTime } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';

import { BookingStatusBadge } from './status-badge';

/** One booking in "আমার বুকিং" (or one job in "আমার কাজ"). Opens the booking. */
export function BookingCard({
  booking,
  person,
}: {
  booking: BookingSummary;
  /** Who to show: the worker (customer's list) or nothing yet. */
  person?: string | null;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${booking.skill.nameBn}, বুকিং ${booking.bookingNo}`}
      onPress={() => router.push({ pathname: '/booking/[id]', params: { id: booking.id } })}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.top}>
        <View style={styles.skill}>
          <SkillIcon name={booking.skill.icon} size={18} color={colors.primary} />
          <Text variant="heading">{booking.skill.nameBn}</Text>
        </View>
        <BookingStatusBadge status={booking.status} />
      </View>
      <View style={styles.line}>
        <CalendarClock size={16} color={colors.textMuted} />
        <Text variant="label">{formatDateTime(booking.scheduledAt)}</Text>
      </View>
      <View style={styles.line}>
        <MapPin size={16} color={colors.textMuted} />
        <Text variant="label" color="textMuted">
          {booking.area.nameBn}
        </Text>
      </View>
      {person !== undefined ? (
        <View style={styles.line}>
          <UserRound size={16} color={colors.textMuted} />
          <Text variant="label" color="textMuted">
            {person ?? 'মিস্ত্রী এখনো ঠিক হয়নি'}
          </Text>
        </View>
      ) : null}
      <View style={styles.bottom}>
        <Text variant="caption" color="textMuted">
          {booking.bookingNo}
        </Text>
        {booking.finalAmount !== null ? (
          <Text variant="label" weight="semibold" color="primary">
            বিল {formatTaka(booking.finalAmount)}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  pressed: { opacity: 0.85 },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  skill: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  bottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
});
