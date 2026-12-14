import { router } from 'expo-router';
import { BadgeCheck, CalendarPlus, ChevronRight, Search, ShoppingBag } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { ListItem } from '@/components/ui/list-item';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { NotificationBell } from '@/features/notifications/components/notification-bell';
import { toApiError } from '@/lib/api-error';
import { useSession } from '@/lib/session';
import { colors, MIN_TOUCH_SIZE, radius, spacing } from '@/theme';

import { useAreas, useSkills, useWorkerList } from '../hooks';

import { AreaPicker } from './area-picker';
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

  const openList = (skill?: number) =>
    router.push({
      pathname: '/workers',
      params: {
        ...(skill ? { skill: String(skill) } : {}),
        ...(area ? { area: String(area) } : {}),
      },
    });

  const refresh = () => {
    void skills.refetch();
    void areas.refetch();
    void popular.refetch();
  };

  return (
    <Screen onRefresh={refresh} refreshing={popular.isRefetching}>
      <View style={styles.greeting}>
        <View style={styles.titleRow}>
          <Text variant="title" style={styles.flex}>
            আসসালামু আলাইকুম{user?.name ? `, ${user.name}` : ''}
          </Text>
          <NotificationBell />
        </View>
        <Badge
          label="NID দিয়ে যাচাই করা মিস্ত্রী"
          tone="success"
          icon={<BadgeCheck size={14} color={colors.primary} />}
        />
      </View>

      <AreaPicker areas={areas.data ?? []} value={area} onChange={setArea} />

      <Pressable
        accessibilityRole="button"
        onPress={() => openList()}
        style={({ pressed }) => [styles.search, pressed && styles.pressed]}
      >
        <Search size={20} color={colors.textMuted} />
        <Text color="textMuted">কী কাজের মিস্ত্রী দরকার?</Text>
      </Pressable>

      <Card style={styles.book}>
        <Text variant="heading">মিস্ত্রী বাছাই করতে চান না?</Text>
        <Text color="textMuted">
          কাজের কথা লিখে দিন, অ্যাডমিন আপনার এলাকার যাচাই করা মিস্ত্রী পাঠাবেন।
        </Text>
        <Button
          title="সরাসরি বুক করুন"
          variant="action"
          fullWidth
          icon={<CalendarPlus size={18} color={colors.actionForeground} />}
          onPress={() =>
            router.push({ pathname: '/book', params: area ? { area: String(area) } : {} })
          }
        />
      </Card>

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
          <SkillGrid skills={skills.data} onPick={(skill) => openList(skill.id)} />
        )}
      </Card>

      <Card>
        <ListItem
          title="শপ"
          subtitle="তার, সুইচ, পাইপ আর কাজের যন্ত্রপাতি"
          icon={<ShoppingBag size={20} color={colors.primary} />}
          onPress={() => router.push('/shop')}
        />
      </Card>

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
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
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
  book: { backgroundColor: colors.actionSoft, borderColor: colors.action },
  pressed: { opacity: 0.8 },
});
