import type { WorkerCard as WorkerCardData } from '@/contracts';
import { router } from 'expo-router';
import { BadgeCheck, GraduationCap, Star } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Text } from '@/components/ui/text';
import { colors, radius, spacing } from '@/theme';

import { dailyRateText, experienceText, jobsText, ratingText } from '../format';

import { AvailabilityBadge } from './availability-badge';

/** One worker in a list: photo, name, skills, rating, jobs and price. Opens the profile. */
export function WorkerCard({ worker }: { worker: WorkerCardData }) {
  const rate = dailyRateText(worker.dailyRate);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${worker.name}, ${worker.skills.map((s) => s.nameBn).join(', ')}`}
      onPress={() => router.push({ pathname: '/workers/[id]', params: { id: worker.id } })}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <Avatar uri={worker.avatarUrl} name={worker.name} placeholder="worker" size={56} />
      <View style={styles.body}>
        <View style={styles.nameRow}>
          <Text variant="label" weight="semibold" style={styles.flex} numberOfLines={1}>
            {worker.name}
          </Text>
          <BadgeCheck size={16} color={colors.primary} accessibilityLabel="যাচাইকৃত" />
        </View>
        {worker.engineer ? (
          <View style={styles.metaRow}>
            <GraduationCap size={14} color={colors.primary} />
            <Text variant="caption" color="textMuted" style={styles.flex} numberOfLines={1}>
              {worker.engineer.degree}
            </Text>
          </View>
        ) : null}
        <Text variant="caption" color="textMuted" numberOfLines={1}>
          {worker.skills.map((s) => s.nameBn).join(' · ')}
        </Text>
        <View style={styles.metaRow}>
          <Star size={14} color={colors.action} fill={colors.action} />
          <Text variant="caption" weight="semibold">
            {ratingText(worker.avgRating, worker.ratingCount)}
          </Text>
          <Text variant="caption" color="textMuted">
            · {jobsText(worker.totalJobs)} · {experienceText(worker.experienceYears)}
          </Text>
        </View>
        <View style={styles.metaRow}>
          <AvailabilityBadge availability={worker.availability} />
          {rate ? (
            <Text variant="caption" weight="semibold" color="primary" style={styles.rate}>
              {rate}
            </Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    gap: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.md,
  },
  body: { flex: 1, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' },
  rate: { marginLeft: 'auto' },
  flex: { flex: 1 },
  pressed: { opacity: 0.8 },
});
