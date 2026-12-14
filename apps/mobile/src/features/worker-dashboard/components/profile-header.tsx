import {
  AVAILABILITY_LABELS,
  WORKER_STATUS_LABELS,
  type Availability,
  type MyWorkerProfile,
} from '@/contracts';
import { BadgeCheck } from 'lucide-react-native';
import { StyleSheet, Switch, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { NotificationBell } from '@/features/notifications/components/notification-bell';
import { colors, spacing } from '@/theme';

const AVAILABILITY_TONE = {
  ONLINE: 'success',
  BUSY: 'action',
  OFFLINE: 'neutral',
  ON_LEAVE: 'neutral',
} as const satisfies Record<Availability, string>;

export interface ProfileHeaderProps {
  profile: MyWorkerProfile;
  /** Only an approved worker can go online. */
  onAvailabilityChange?: (online: boolean) => void;
  availabilityError?: string | null;
}

/** "আমার ড্যাশবোর্ড": photo, name, Mistri ID, verified and online badges, online switch. */
export function ProfileHeader({
  profile,
  onAvailabilityChange,
  availabilityError,
}: ProfileHeaderProps) {
  const approved = profile.status === 'APPROVED';
  const online = profile.availability === 'ONLINE';

  return (
    <Card style={styles.card}>
      <View style={styles.titleRow}>
        <Text variant="heading" accessibilityRole="header">
          আমার ড্যাশবোর্ড
        </Text>
        <View style={styles.titleEnd}>
          {approved ? (
            // A badge sits at the top of its parent; the wrapper centres it beside the bell.
            <View>
              <Badge
                label={AVAILABILITY_LABELS[profile.availability]}
                tone={AVAILABILITY_TONE[profile.availability]}
              />
            </View>
          ) : null}
          <NotificationBell />
        </View>
      </View>

      <View style={styles.person}>
        <Avatar uri={profile.avatarUrl} name={profile.name} />
        <View style={styles.personText}>
          <Text variant="heading" numberOfLines={2}>
            {profile.name}
          </Text>
          {profile.workerCode ? (
            <Text variant="label" color="textMuted">
              মিস্ত্রী আইডি: {profile.workerCode}
            </Text>
          ) : null}
          <Badge
            label={WORKER_STATUS_LABELS[profile.status]}
            tone={
              approved ? 'success' : profile.status === 'PENDING_VERIFICATION' ? 'action' : 'danger'
            }
            icon={approved ? <BadgeCheck size={14} color={colors.primary} /> : undefined}
          />
        </View>
      </View>

      {approved && onAvailabilityChange ? (
        <View style={styles.switchRow}>
          <View style={styles.personText}>
            <Text variant="label">নতুন কাজ নিতে প্রস্তুত</Text>
            <Text variant="caption" color="textMuted">
              {online ? 'অনলাইন: অ্যাডমিন আপনাকে কাজ দিতে পারবেন' : 'অফলাইন: এখন নতুন কাজ আসবে না'}
            </Text>
          </View>
          <Switch
            accessibilityLabel="অনলাইন থাকুন"
            value={online}
            onValueChange={onAvailabilityChange}
            trackColor={{ true: colors.primary, false: colors.border }}
            thumbColor={colors.card}
          />
        </View>
      ) : null}
      {availabilityError ? (
        <Text variant="caption" color="danger" accessibilityRole="alert">
          {availabilityError}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titleEnd: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  personText: { flex: 1, gap: spacing.xs },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
