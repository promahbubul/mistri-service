import { router } from 'expo-router';
import { BadgeCheck, ChevronRight, Search } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { toApiError } from '@/lib/api-error';
import { callSupport } from '@/lib/support';
import { useSession } from '@/lib/session';
import { colors, MIN_TOUCH_SIZE, radius, spacing } from '@/theme';
import { images } from '@/theme/images';

import { useAreas, useSkills, useWorkerList } from '../hooks';

import { AreaPicker } from './area-picker';
import { PromoBanners, type PromoBanner } from './promo-banners';
import { QuickActions, type QuickAction } from './quick-actions';
import { SkillGrid } from './skill-grid';
import { WorkerCard } from './worker-card';

const POPULAR_COUNT = 5;

/** Customer home: pick an area, then a skill; the best-rated workers nearby below. */
export function CustomerHomeView() {
  const { user } = useSession();
  const [area, setArea] = useState<number | undefined>();
  const skills = useSkills();
  const areas = useAreas();
  const popular = useWorkerList({ area, sort: 'rating', onlineOnly: false }, POPULAR_COUNT);
  const popularWorkers = popular.data?.pages[0]?.data ?? [];

  const openList = (skill?: number, group?: 'ENGINEER') =>
    router.push({
      pathname: '/workers',
      params: {
        ...(skill ? { skill: String(skill) } : {}),
        ...(group ? { group } : {}),
        ...(area ? { area: String(area) } : {}),
      },
    });

  const bookNow = () =>
    router.push({ pathname: '/book', params: area ? { area: String(area) } : {} });
  const skillBySlug = (slug: string) => skills.data?.find((skill) => skill.slug === slug)?.id;

  const actions: QuickAction[] = [
    { label: 'সরাসরি বুকিং', image: images.actions.book, onPress: bookNow },
    { label: 'মিস্ত্রী খুঁজুন', image: images.actions.findWorker, onPress: () => openList() },
    { label: 'শপ', image: images.actions.shop, onPress: () => router.push('/shop') },
    { label: 'সাহায্য', image: images.actions.help, onPress: () => void callSupport() },
  ];

  const banners: PromoBanner[] = [
    {
      key: 'paint',
      image: images.banners.homePaint,
      title: 'ঘর রং করাবেন?',
      subtitle: 'যাচাই করা রংমিস্ত্রী, আপনার এলাকায়',
      onPress: () => openList(skillBySlug('painter')),
    },
    {
      key: 'ac',
      image: images.banners.acService,
      title: 'এসি ও ফ্রিজ সার্ভিস',
      subtitle: 'গরমের আগেই সার্ভিস করিয়ে নিন',
      onPress: () => openList(skillBySlug('ac-fridge')),
    },
    {
      key: 'join',
      image: images.banners.joinWorker,
      title: 'মিস্ত্রী হিসেবে যোগ দিন',
      subtitle: 'নিজের এলাকায় কাজ পান, নিয়মিত আয় করুন',
      onPress: () => router.push('/worker-apply'),
    },
  ];

  const refresh = () => {
    void skills.refetch();
    void areas.refetch();
    void popular.refetch();
  };

  const engineers = skills.data?.filter((skill) => skill.group === 'ENGINEER') ?? [];

  return (
    <Screen onRefresh={refresh} refreshing={popular.isRefetching}>
      <View style={styles.greeting}>
        <Text variant="title">আসসালামু আলাইকুম{user?.name ? `, ${user.name}` : ''}</Text>
        <Badge
          label="NID দিয়ে যাচাই করা মিস্ত্রী"
          tone="success"
          icon={<BadgeCheck size={14} color={colors.primary} />}
        />
      </View>

      <PromoBanners banners={banners} />

      <AreaPicker areas={areas.data ?? []} value={area} onChange={setArea} />

      <Pressable
        accessibilityRole="button"
        onPress={() => openList()}
        style={({ pressed }) => [styles.search, pressed && styles.pressed]}
      >
        <Search size={20} color={colors.textMuted} />
        <Text color="textMuted">কী কাজের মিস্ত্রী দরকার?</Text>
      </Pressable>

      <QuickActions actions={actions} />

      <Card>
        <Text variant="heading">কাজের বিভাগ</Text>
        {skills.isPending ? (
          <ActivityIndicator color={colors.primary} accessibilityLabel="বিভাগ আনা হচ্ছে" />
        ) : skills.isError ? (
          <ErrorState
            message={toApiError(skills.error).message}
            onRetry={() => void skills.refetch()}
          />
        ) : (
          <SkillGrid
            skills={skills.data.filter((skill) => skill.group === 'MISTRI')}
            onPick={(skill) => openList(skill.id)}
            onPickAll={() => openList()}
          />
        )}
      </Card>

      {engineers.length > 0 ? (
        <Card>
          <Text variant="heading">ইঞ্জিনিয়ার</Text>
          <Text variant="caption" color="textMuted">
            বাড়ির নকশা, বিদ্যুতের লাইন, যন্ত্র বা সফটওয়্যার: ডিগ্রি যাচাই করা ইঞ্জিনিয়ার।
          </Text>
          <SkillGrid
            skills={engineers}
            onPick={(skill) => openList(skill.id)}
            onPickAll={() => openList(undefined, 'ENGINEER')}
          />
        </Card>
      ) : null}

      <View style={styles.sectionHead}>
        <Text variant="heading">জনপ্রিয় মিস্ত্রী</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => openList()}
          style={styles.seeAll}
          hitSlop={8}
        >
          <Text variant="label" color="primary">
            সব দেখুন
          </Text>
          <ChevronRight size={16} color={colors.primary} />
        </Pressable>
      </View>
      {popular.isPending ? (
        <ActivityIndicator color={colors.primary} accessibilityLabel="মিস্ত্রী আনা হচ্ছে" />
      ) : popular.isError ? (
        <ErrorState
          message={toApiError(popular.error).message}
          onRetry={() => void popular.refetch()}
        />
      ) : popularWorkers.length === 0 ? (
        <EmptyState
          illustration={images.empty.results}
          title="এই এলাকায় এখনো মিস্ত্রী নেই"
          description="পাশের এলাকা বেছে দেখুন। আমরা নতুন মিস্ত্রী যোগ করছি।"
        />
      ) : (
        <View style={styles.list}>
          {popularWorkers.map((worker) => (
            <WorkerCard key={worker.id} worker={worker} />
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  greeting: { gap: spacing.xs },
  search: {
    minHeight: MIN_TOUCH_SIZE + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  seeAll: { flexDirection: 'row', alignItems: 'center', minHeight: MIN_TOUCH_SIZE },
  list: { gap: spacing.sm },
  pressed: { opacity: 0.8 },
});
