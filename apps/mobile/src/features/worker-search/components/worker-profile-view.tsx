import { toBanglaDigits, type WorkerProfile } from '@/contracts';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { BadgeCheck, CalendarPlus, MapPin, Star } from 'lucide-react-native';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/avatar';
import { BackButton } from '@/components/ui/back-button';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { toApiError } from '@/lib/api-error';
import { formatDate } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';

import { dailyRateText, experienceText, ratingText } from '../format';
import { useWorkerProfile } from '../hooks';

import { AvailabilityBadge } from './availability-badge';
import { EngineerInfo } from './engineer-info';
import { SkillIcon } from './skill-icon';
import { WorkerReviews } from './worker-reviews';

/** Public worker profile: who they are, what they do, their work and what customers say. */
export function WorkerProfileView({ id }: { id: string }) {
  const profile = useWorkerProfile(id);

  if (profile.isPending) {
    return (
      <Screen scroll={false}>
        <BackButton fallback="/workers" />
        <ActivityIndicator style={styles.loading} size="large" color={colors.primary} />
      </Screen>
    );
  }
  if (profile.isError) {
    const notFound = toApiError(profile.error).status === 404;
    return (
      <Screen scroll={false}>
        <BackButton fallback="/workers" />
        <ErrorState
          message={notFound ? 'এই মিস্ত্রীকে পাওয়া যায়নি।' : toApiError(profile.error).message}
          onRetry={notFound ? undefined : () => void profile.refetch()}
        />
      </Screen>
    );
  }

  const worker = profile.data;
  return (
    <View style={styles.fill}>
      <Screen onRefresh={() => void profile.refetch()} refreshing={profile.isRefetching}>
        <BackButton fallback="/workers" />
        <Header worker={worker} />
        <Details worker={worker} />
        {worker.portfolio.length > 0 ? <Portfolio worker={worker} /> : null}
        <WorkerReviews workerId={worker.id} />
      </Screen>
      <SafeAreaView edges={['bottom']} style={styles.bookBar}>
        <Button
          title="বুক করুন"
          variant="action"
          fullWidth
          icon={<CalendarPlus size={18} color={colors.actionForeground} />}
          onPress={() =>
            router.push({
              pathname: '/book',
              params: {
                worker: worker.id,
                // One skill: nothing to choose.
                ...(worker.skills.length === 1 && worker.skills[0]
                  ? { skill: String(worker.skills[0].id) }
                  : {}),
              },
            })
          }
        />
      </SafeAreaView>
    </View>
  );
}

function Header({ worker }: { worker: WorkerProfile }) {
  const rate = dailyRateText(worker.dailyRate);
  return (
    <Card style={styles.header}>
      <Avatar uri={worker.avatarUrl} name={worker.name} placeholder="worker" size={88} />
      <Text variant="title" style={styles.center}>
        {worker.name}
      </Text>
      <View style={styles.badges}>
        <View style={styles.verified}>
          <BadgeCheck size={16} color={colors.primary} />
          <Text variant="caption" weight="semibold" color="primary">
            যাচাইকৃত · {worker.workerCode}
          </Text>
        </View>
        <AvailabilityBadge availability={worker.availability} />
      </View>
      <View style={styles.stats}>
        <Stat
          value={ratingText(worker.avgRating, worker.ratingCount)}
          label={worker.ratingCount ? `${toBanglaDigits(worker.ratingCount)}টি রেটিং` : 'রেটিং'}
          icon={<Star size={14} color={colors.action} fill={colors.action} />}
        />
        <Stat value={toBanglaDigits(worker.totalJobs)} label="সম্পন্ন কাজ" />
        <Stat value={toBanglaDigits(worker.experienceYears)} label="বছর অভিজ্ঞতা" />
      </View>
      {rate ? (
        <Text variant="heading" color="primary">
          {rate}
        </Text>
      ) : (
        <Text color="textMuted">দাম কাজ দেখে ঠিক হবে</Text>
      )}
    </Card>
  );
}

function Stat({ value, label, icon }: { value: string; label: string; icon?: React.ReactNode }) {
  return (
    <View style={styles.stat}>
      <View style={styles.statValue}>
        {icon}
        <Text variant="heading">{value}</Text>
      </View>
      <Text variant="caption" color="textMuted">
        {label}
      </Text>
    </View>
  );
}

function Details({ worker }: { worker: WorkerProfile }) {
  return (
    <Card>
      <Text variant="heading">দক্ষতা</Text>
      <View style={styles.tags}>
        {worker.skills.map((skill) => (
          <View key={skill.id} style={styles.tag}>
            <SkillIcon name={skill.icon} size={16} color={colors.primary} />
            <Text variant="label">{skill.nameBn}</Text>
          </View>
        ))}
      </View>
      <Text variant="heading">কাজের এলাকা</Text>
      <View style={styles.tags}>
        {worker.areas.map((area) => (
          <View key={area.id} style={styles.tag}>
            <MapPin size={16} color={colors.primary} />
            <Text variant="label">{area.nameBn}</Text>
          </View>
        ))}
      </View>
      {worker.engineer ? <EngineerInfo engineer={worker.engineer} /> : null}
      {worker.bio ? (
        <>
          <Text variant="heading">পরিচিতি</Text>
          <Text>{worker.bio}</Text>
        </>
      ) : null}
      {worker.training ? <Text color="textMuted">প্রশিক্ষণ: {worker.training}</Text> : null}
      {worker.contractNote ? <Text color="textMuted">{worker.contractNote}</Text> : null}
      <Text variant="caption" color="textMuted">
        {experienceText(worker.experienceYears)} · সদস্য {formatDate(worker.approvedAt)} থেকে
      </Text>
    </Card>
  );
}

function Portfolio({ worker }: { worker: WorkerProfile }) {
  const images = worker.portfolio.filter((item) => item.mediaType === 'IMAGE');
  if (images.length === 0) return null;
  return (
    <Card>
      <Text variant="heading">কাজের ছবি</Text>
      <View style={styles.gallery}>
        {images.map((item) => (
          <Image
            key={item.id}
            source={{ uri: item.url }}
            style={styles.photo}
            contentFit="cover"
            accessibilityLabel={item.caption ?? 'কাজের ছবি'}
          />
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.background },
  loading: { flex: 1 },
  header: { alignItems: 'center', gap: spacing.sm },
  center: { textAlign: 'center' },
  badges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  verified: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  stats: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  stat: { flex: 1, alignItems: 'center' },
  statValue: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
    backgroundColor: colors.primarySoft,
  },
  gallery: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  photo: { width: '31%', aspectRatio: 1, borderRadius: radius.md },
  bookBar: {
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.card,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
