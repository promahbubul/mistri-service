import { formatTaka, toBanglaDigits, type MyWorkerProfile } from '@mistri/shared';
import { router } from 'expo-router';
import { MapPin, Pencil } from 'lucide-react-native';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { BackButton } from '@/components/ui/back-button';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useMyWorkerProfile } from '@/features/worker-dashboard/hooks';
import { SkillIcon } from '@/features/worker-search/components/skill-icon';
import { toApiError } from '@/lib/api-error';
import { colors, spacing } from '@/theme';

import { PortfolioSection } from './portfolio-section';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View>
      <Text variant="caption" color="textMuted">
        {label}
      </Text>
      <Text>{value}</Text>
    </View>
  );
}

function Details({ worker }: { worker: MyWorkerProfile }) {
  return (
    <Card>
      <Text variant="heading">দক্ষতা ও তথ্য</Text>
      <Text variant="caption" color="textMuted">
        কাজের বিভাগ
      </Text>
      <View style={styles.chips}>
        {worker.skills.map((skill) => (
          <Chip
            key={skill.id}
            label={skill.nameBn}
            icon={<SkillIcon name={skill.icon} size={16} color={colors.primary} />}
            onPress={() => router.push('/my-work/edit')}
          />
        ))}
      </View>
      <Text variant="caption" color="textMuted">
        কাজের এলাকা
      </Text>
      <View style={styles.chips}>
        {worker.areas.map((area) => (
          <Chip
            key={area.id}
            label={area.nameBn}
            icon={<MapPin size={16} color={colors.primary} />}
            onPress={() => router.push('/my-work/edit')}
          />
        ))}
      </View>
      <Row label="অভিজ্ঞতা" value={`${toBanglaDigits(worker.experienceYears)} বছর`} />
      <Row
        label="দৈনিক মজুরি"
        value={worker.dailyRate === null ? 'আলোচনা সাপেক্ষে' : `${formatTaka(worker.dailyRate)}/দিন`}
      />
      {worker.contractNote ? <Row label="চুক্তিতে কাজ" value={worker.contractNote} /> : null}
      {worker.training ? <Row label="প্রশিক্ষণ" value={worker.training} /> : null}
      {worker.bio ? <Row label="নিজের সম্পর্কে" value={worker.bio} /> : null}
      <Button
        title="তথ্য বদলান"
        variant="outline"
        fullWidth
        icon={<Pencil size={18} color={colors.text} />}
        onPress={() => router.push('/my-work/edit')}
      />
    </Card>
  );
}

/** "আমার দক্ষতা ও কাজের ছবি": what customers see, and where the worker changes it. */
export function MyWorkView() {
  const profile = useMyWorkerProfile();
  return (
    <Screen
      edges={['top', 'bottom']}
      onRefresh={() => void profile.refetch()}
      refreshing={profile.isRefetching}
    >
      <BackButton fallback="/dashboard" />
      <Text variant="title">আমার দক্ষতা ও কাজের ছবি</Text>
      {profile.isPending ? (
        <ActivityIndicator color={colors.primary} style={styles.loading} />
      ) : profile.isError ? (
        <ErrorState
          message={toApiError(profile.error).message}
          onRetry={() => void profile.refetch()}
          retrying={profile.isRefetching}
        />
      ) : (
        <>
          <Details worker={profile.data} />
          <PortfolioSection items={profile.data.portfolio} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { paddingVertical: spacing.xl },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
