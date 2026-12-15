import {
  BOOKING_STATUSES,
  BOOKING_STATUS_LABELS,
  dhakaDateOf,
  type BookingStatus,
} from '@/contracts';
import { router, useLocalSearchParams } from 'expo-router';
import { ClipboardList } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import {
  FilterButton,
  OptionRow,
  SearchInput,
  SheetSection,
} from '@/components/ui/filter-controls';
import { Text } from '@/components/ui/text';
import { BookingCard } from '@/features/bookings/components/booking-card';
import { toApiError } from '@/lib/api-error';
import { searchText } from '@/lib/search';
import { colors, spacing } from '@/theme';

import { useAdminBookings } from '../hooks';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The days the admin asks about most; any other day is rare on a phone. */
function dayOptions(): readonly (readonly [string, string])[] {
  const now = Date.now();
  return [
    ['', 'সব দিন'],
    [dhakaDateOf(new Date(now)), 'আজ'],
    [dhakaDateOf(new Date(now + DAY_MS)), 'আগামীকাল'],
    [dhakaDateOf(new Date(now - DAY_MS)), 'গতকাল'],
  ];
}

const isStatus = (value: string | undefined): value is BookingStatus =>
  BOOKING_STATUSES.some((status) => status === value);

/**
 * Every booking, newest first. Status and day live in the address, so a dashboard number can
 * open the list already filtered.
 */
export function AdminBookingListView() {
  const params = useLocalSearchParams<{ status?: string; day?: string }>();
  const status = isStatus(params.status) ? params.status : undefined;
  const day = params.day ?? '';
  const [q, setQ] = useState<string | undefined>(undefined);
  const [sheetOpen, setSheetOpen] = useState(false);
  const list = useAdminBookings({ status, day, q });
  const bookings = list.data?.pages.flatMap((page) => page.data) ?? [];
  const days = dayOptions();
  const dayLabel = days.find(([value]) => value === day)?.[1];
  const filterCount = Number(status !== undefined) + Number(day !== '');
  const filtered = filterCount > 0 || q !== undefined;

  const setFilter = (next: { status?: BookingStatus | undefined; day?: string }) =>
    router.setParams({
      status: 'status' in next ? next.status : status,
      day: ('day' in next ? next.day : day) || undefined,
    });
  const clear = () => {
    router.setParams({ status: undefined, day: undefined });
    setQ(undefined);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <FlatList
        data={bookings}
        keyExtractor={(booking) => booking.id}
        renderItem={({ item }) => <BookingCard booking={item} person={item.worker?.name ?? null} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text variant="title">বুকিং</Text>
            <View style={styles.toolbar}>
              <View style={styles.flex}>
                <SearchInput
                  value={q}
                  onSearch={(typed) => setQ(searchText(typed))}
                  placeholder="বুকিং নম্বর বা গ্রাহকের ফোন"
                  maxLength={20}
                />
              </View>
              <FilterButton count={filterCount} onPress={() => setSheetOpen(true)} />
            </View>
            {filterCount > 0 ? (
              <View style={styles.summary}>
                <Text variant="caption" color="textMuted" style={styles.flex}>
                  {[status ? BOOKING_STATUS_LABELS[status] : null, day ? (dayLabel ?? day) : null]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
                <Pressable accessibilityRole="button" hitSlop={8} onPress={clear}>
                  <Text variant="caption" color="primary" weight="semibold">
                    মুছুন
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        }
        contentContainerStyle={styles.content}
        onEndReached={() => {
          if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        refreshing={list.isRefetching && !list.isFetchingNextPage}
        onRefresh={() => void list.refetch()}
        ListEmptyComponent={
          list.isPending ? (
            <ActivityIndicator
              style={styles.loading}
              color={colors.primary}
              accessibilityLabel="বুকিং আনা হচ্ছে"
            />
          ) : list.isError ? (
            <ErrorState
              message={toApiError(list.error).message}
              onRetry={() => void list.refetch()}
              retrying={list.isRefetching}
            />
          ) : (
            <EmptyState
              icon={ClipboardList}
              title={filtered ? 'এই ফিল্টারে কোনো বুকিং নেই' : 'এখনো কোনো বুকিং নেই'}
              description={filtered ? 'ফিল্টার বদলে বা মুছে দেখুন।' : 'গ্রাহক বুক করলে এখানে দেখা যাবে।'}
              actionLabel={filtered ? 'সব ফিল্টার মুছুন' : undefined}
              onAction={filtered ? clear : undefined}
            />
          )
        }
        ListFooterComponent={
          list.isFetchingNextPage ? (
            <ActivityIndicator color={colors.primary} accessibilityLabel="আরও আনা হচ্ছে" />
          ) : list.isFetchNextPageError ? (
            <ErrorState onRetry={() => void list.fetchNextPage()} />
          ) : undefined
        }
      />

      <BottomSheet
        visible={sheetOpen}
        title="ফিল্টার"
        onClose={() => setSheetOpen(false)}
        footer={
          <>
            <View style={styles.flex}>
              <Button
                title="মুছুন"
                variant="outline"
                fullWidth
                disabled={filterCount === 0}
                onPress={() => router.setParams({ status: undefined, day: undefined })}
              />
            </View>
            <View style={styles.flex}>
              <Button title="দেখুন" fullWidth onPress={() => setSheetOpen(false)} />
            </View>
          </>
        }
      >
        <SheetSection title="অবস্থা">
          <OptionRow
            label="সব"
            selected={status === undefined}
            onPress={() => setFilter({ status: undefined })}
          />
          {BOOKING_STATUSES.map((value) => (
            <OptionRow
              key={value}
              label={BOOKING_STATUS_LABELS[value]}
              selected={status === value}
              onPress={() => setFilter({ status: value })}
            />
          ))}
        </SheetSection>
        <SheetSection title="কাজের দিন">
          {days.map(([value, label]) => (
            <OptionRow
              key={label}
              label={label}
              selected={day === value}
              onPress={() => setFilter({ day: value })}
            />
          ))}
        </SheetSection>
      </BottomSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.sm },
  header: { gap: spacing.md, marginBottom: spacing.xs },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  summary: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  loading: { paddingVertical: spacing.xl },
});
