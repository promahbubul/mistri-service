import {
  STATS_CHART_DAYS,
  canOpenAdminSection,
  formatTaka,
  toBanglaDigits,
  type AdminStats,
} from '@/contracts';
import { router, type Href } from 'expo-router';
import {
  AlertTriangle,
  BadgeCheck,
  CalendarPlus,
  ClipboardList,
  HandCoins,
  Hourglass,
  Package,
  ReceiptText,
  Truck,
  Wallet,
  Wrench,
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { BarChart } from 'react-native-gifted-charts';

import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { StatCard, type StatCardProps } from '@/components/ui/stat-card';
import { Text } from '@/components/ui/text';
import { toApiError } from '@/lib/api-error';
import { formatDate, formatTime } from '@/lib/format';
import { useSession } from '@/lib/session';
import { colors, fonts, radius, spacing } from '@/theme';

import { useAdminStats } from '../hooks';

const ICON = 22;
const count = (value: number) => toBanglaDigits(value);

/** The admin's first screen: what is waiting, how things stand, and the last weeks. */
export function AdminDashboardView() {
  const query = useAdminStats();
  const stats = query.data;
  // A manager sees the work, not the commission money (decision 0010).
  const money = canOpenAdminSection(useSession().role, 'commissions');

  if (!stats) {
    return (
      <Screen title="ড্যাশবোর্ড" scroll={false}>
        {query.isError ? (
          <ErrorState
            message={toApiError(query.error).message}
            onRetry={() => void query.refetch()}
            retrying={query.isRefetching}
          />
        ) : (
          <ActivityIndicator
            style={styles.loading}
            size="large"
            color={colors.primary}
            accessibilityLabel="হিসাব আনা হচ্ছে"
          />
        )}
      </Screen>
    );
  }

  const { cards, shop } = stats;
  return (
    <Screen title="ড্যাশবোর্ড" onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <Text variant="caption" color={query.isError ? 'danger' : 'textMuted'}>
        {query.isError
          ? `নতুন হিসাব আনা যায়নি। সংখ্যাগুলো ${formatTime(stats.generatedAt)}-এর।`
          : `${formatTime(stats.generatedAt)}-এর হিসাব, প্রতি মিনিটে হালনাগাদ হয়।`}
      </Text>

      <Section title="এখন যা করতে হবে">
        <Pair>
          <Stat
            label="মিস্ত্রীর অপেক্ষায়"
            value={count(cards.pendingBookings)}
            tone={cards.pendingBookings > 0 ? 'action' : 'primary'}
            icon={Hourglass}
            onPress={() => go({ pathname: '/admin-bookings', params: { status: 'PENDING' } })}
          />
          <Stat
            label="খোলা অভিযোগ"
            value={count(cards.openComplaints)}
            tone={cards.openComplaints > 0 ? 'danger' : 'primary'}
            icon={AlertTriangle}
            onPress={() => go({ pathname: '/admin-complaints', params: { status: 'OPEN' } })}
          />
        </Pair>
        <Pair>
          <Stat
            label="নতুন মিস্ত্রীর আবেদন"
            value={count(cards.pendingWorkerApplications)}
            icon={BadgeCheck}
            onPress={() =>
              go({ pathname: '/admin-workers', params: { status: 'PENDING_VERIFICATION' } })
            }
          />
          {money ? (
            <Stat
              label="যাচাইয়ের অপেক্ষায় পেমেন্ট"
              value={count(cards.pendingSettlements)}
              icon={ReceiptText}
              onPress={() => go('/admin-settlements')}
            />
          ) : null}
        </Pair>
      </Section>

      <Section title="আজকের অবস্থা">
        <Pair>
          <Stat
            label="আজ নতুন বুকিং"
            value={count(cards.todayBookings)}
            icon={CalendarPlus}
            onPress={() => go('/admin-bookings')}
          />
          <Stat
            label="চলমান কাজ"
            value={count(cards.activeBookings)}
            icon={Wrench}
            onPress={() => go({ pathname: '/admin-bookings', params: { status: 'IN_PROGRESS' } })}
          />
        </Pair>
        {money ? (
          <Pair>
            <Stat
              label="মোট বকেয়া কমিশন"
              value={formatTaka(cards.commissionDueTotal)}
              tone={cards.commissionDueTotal > 0 ? 'danger' : 'primary'}
              icon={HandCoins}
              onPress={() => go('/admin-commissions')}
            />
            <Stat
              label="এই মাসে আদায়"
              value={formatTaka(cards.commissionCollectedThisMonth)}
              icon={Wallet}
            />
          </Pair>
        ) : null}
      </Section>

      {shop ? (
        <Section title="শপ">
          <Pair>
            <Stat
              label="নতুন অর্ডার"
              value={count(shop.pendingOrders)}
              tone={shop.pendingOrders > 0 ? 'action' : 'primary'}
              icon={ClipboardList}
              onPress={() => go({ pathname: '/admin-orders', params: { status: 'PLACED' } })}
            />
            <Stat
              label="চলমান অর্ডার"
              value={count(shop.activeOrders)}
              icon={Truck}
              onPress={() => go('/admin-orders')}
            />
          </Pair>
          <Pair>
            <Stat label="এই মাসের বিক্রি" value={formatTaka(shop.salesThisMonth)} icon={Wallet} />
            <Stat
              label="স্টক কম"
              value={count(shop.lowStockProducts)}
              tone={shop.lowStockProducts > 0 ? 'danger' : 'primary'}
              icon={Package}
              onPress={() => go('/admin-products')}
            />
          </Pair>
        </Section>
      ) : null}

      <BookingsChart days={stats.charts.bookingsPerDay} />
    </Screen>
  );
}

const go = (href: Href) => router.push(href);

type Tone = NonNullable<StatCardProps['tone']>;

/** A dashboard number whose icon takes the colour of its tone. */
function Stat({
  icon: Icon,
  tone = 'primary',
  ...props
}: Omit<StatCardProps, 'icon' | 'tone'> & { icon: LucideIcon; tone?: Tone }) {
  return <StatCard {...props} tone={tone} icon={<Icon size={ICON} color={colors[tone]} />} />;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="heading" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

function Pair({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

const CHART_HEIGHT = 120;
const Y_SECTIONS = 4;
const BAR_GAP = 3;
const Y_AXIS_WIDTH = 24;

/** Bookings per day (react-native-gifted-charts). Tapping a bar shows its day and count. */
function BookingsChart({ days }: { days: AdminStats['charts']['bookingsPerDay'] }) {
  const [width, setWidth] = useState(0);
  if (days.length === 0) return null;
  const total = days.reduce((sum, day) => sum + day.count, 0);
  const plotWidth = Math.max(0, width - Y_AXIS_WIDTH);
  const barWidth = Math.max(2, (plotWidth - BAR_GAP * days.length) / days.length);
  const data = days.map((day) => ({ value: day.count, date: day.date }));
  // Whole-number steps: the top line is a multiple of the number of sections.
  const step = Math.max(1, Math.ceil(Math.max(...days.map((day) => day.count)) / Y_SECTIONS));
  const first = days[0];

  return (
    <Card>
      <View style={styles.chartHead}>
        <Text variant="heading">{`গত ${toBanglaDigits(STATS_CHART_DAYS)} দিনের বুকিং`}</Text>
        <Text variant="heading" color="primary">
          {count(total)}
        </Text>
      </View>
      <View
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        accessible
        accessibilityLabel={`গত ${toBanglaDigits(days.length)} দিনে মোট ${count(total)}টি বুকিং`}
      >
        {width > 0 ? (
          <BarChart
            data={data}
            width={plotWidth}
            height={CHART_HEIGHT}
            barWidth={barWidth}
            spacing={BAR_GAP}
            initialSpacing={BAR_GAP / 2}
            endSpacing={0}
            frontColor={colors.primary}
            barBorderTopLeftRadius={radius.sm}
            barBorderTopRightRadius={radius.sm}
            noOfSections={Y_SECTIONS}
            maxValue={step * Y_SECTIONS}
            stepValue={step}
            yAxisLabelWidth={Y_AXIS_WIDTH}
            yAxisThickness={0}
            xAxisThickness={1}
            xAxisColor={colors.border}
            xAxisLabelsHeight={0}
            rulesType="dashed"
            rulesColor={colors.border}
            formatYLabel={(label) => toBanglaDigits(Math.round(Number(label)))}
            yAxisTextStyle={styles.axisText}
            disableScroll
            isAnimated
            renderTooltip={(item: { value: number; date: string }) => (
              <View style={styles.tooltip}>
                <Text variant="caption" color="card">
                  {`${formatDate(`${item.date}T00:00:00Z`)}: ${count(item.value)}টি`}
                </Text>
              </View>
            )}
          />
        ) : (
          <View style={{ height: CHART_HEIGHT }} />
        )}
      </View>
      {first ? (
        <View style={styles.chartHead}>
          <Text variant="caption" color="textMuted">
            {formatDate(`${first.date}T00:00:00Z`)}
          </Text>
          <Text variant="caption" color="textMuted">
            আজ
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1 },
  section: { gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.md },
  chartHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  axisText: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted },
  tooltip: {
    backgroundColor: colors.text,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    marginBottom: spacing.xs,
  },
});
