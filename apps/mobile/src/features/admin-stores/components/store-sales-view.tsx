import {
  formatTaka,
  toBanglaDigits,
  type ProductSalesRow,
  type StoreSalesQuery,
  type StoreSalesRow,
} from '@/contracts';
import {
  Banknote,
  ChartNoAxesCombined,
  Download,
  HandCoins,
  PackageCheck,
  ReceiptText,
} from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { DateField } from '@/components/form/date-field';
import { FormError } from '@/components/form/form-error';
import { AppBar } from '@/components/ui/app-bar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { StatCard } from '@/components/ui/stat-card';
import { Text } from '@/components/ui/text';
import { useDownloadReport } from '@/features/admin-reports/hooks';
import {
  checkRange,
  periodRange,
  REPORT_PERIOD_LABELS,
  REPORT_PERIODS,
  type DateRange,
} from '@/features/admin-reports/ranges';
import { toApiError } from '@/lib/api-error';
import { colors, spacing } from '@/theme';

import { useStores, useStoreSales } from '../hooks';

type Figures = Pick<StoreSalesRow, 'quantity' | 'unpricedQuantity' | 'revenue' | 'cost' | 'profit'>;

/** One label and its value, side by side. */
function Line({
  label,
  value,
  strong,
  danger,
}: {
  label: string;
  value: string;
  strong?: boolean;
  danger?: boolean;
}) {
  return (
    <View style={styles.line}>
      <Text variant="caption" color="textMuted">
        {label}
      </Text>
      <Text
        variant="caption"
        weight={strong ? 'semibold' : undefined}
        color={danger ? 'danger' : 'text'}
      >
        {value}
      </Text>
    </View>
  );
}

/** What one store or product sold; a loss shows in red. */
function FigureLines({ row }: { row: Figures }) {
  return (
    <>
      <Line label="বিক্রি (সংখ্যা)" value={toBanglaDigits(row.quantity)} />
      {row.unpricedQuantity > 0 ? (
        <Text variant="caption" color="action">
          {`কেনা দাম নেই ${toBanglaDigits(row.unpricedQuantity)}টির`}
        </Text>
      ) : null}
      <Line label="বিক্রির টাকা" value={formatTaka(row.revenue)} />
      <Line label="কেনা দাম" value={formatTaka(row.cost)} />
      <Line label="লাভ" value={formatTaka(row.profit)} strong danger={row.profit < 0} />
    </>
  );
}

function StoreSalesCard({ row }: { row: StoreSalesRow }) {
  return (
    <Card>
      <View style={styles.title}>
        <Text variant="label" weight="semibold">
          {row.store.nameBn}
        </Text>
        {row.store.isOwn ? <Badge label="নিজের" tone="success" /> : null}
      </View>
      <FigureLines row={row} />
      {row.store.isOwn ? null : (
        <Line label="দোকানের পাওনা" value={formatTaka(row.payable)} strong />
      )}
    </Card>
  );
}

function ProductSalesCard({ row }: { row: ProductSalesRow }) {
  return (
    <Card>
      <Text variant="label" weight="semibold">
        {row.nameBn}
      </Text>
      <Text variant="caption" color="textMuted">
        {row.store.nameBn}
      </Text>
      <FigureLines row={row} />
    </Card>
  );
}

/**
 * The admin's "বিক্রি ও লাভ": for delivered orders in the chosen days, what each store and product
 * sold, the cost, the profit and what we owe each other shop. The delivery fee is not counted.
 */
export function StoreSalesView() {
  const [now] = useState(() => new Date());
  const [range, setRange] = useState<DateRange>(() => periodRange('THIS_MONTH', now));
  const [storeId, setStoreId] = useState<number | undefined>(undefined);
  const [done, setDone] = useState(false);
  const stores = useStores();
  const { query: checked, errors } = checkRange(range);
  // The query key is compared by value, so a new object each render is fine.
  const query: StoreSalesQuery | undefined = checked && {
    from: checked.from,
    to: checked.to,
    ...(storeId !== undefined && { storeId }),
  };
  const sales = useStoreSales(query);
  const download = useDownloadReport();
  const data = sales.data;
  const totals = data?.totals;

  const changeRange = (next: DateRange) => {
    setRange(next);
    setDone(false);
    download.reset();
  };

  return (
    <Screen>
      <AppBar fallback="/admin-more" title="বিক্রি ও লাভ" />

      <View style={styles.wrap}>
        {REPORT_PERIODS.map((period) => {
          const dates = periodRange(period, now);
          return (
            <Chip
              key={period}
              label={REPORT_PERIOD_LABELS[period]}
              selected={range.from === dates.from && range.to === dates.to}
              onPress={() => changeRange(dates)}
            />
          );
        })}
      </View>
      <View style={styles.dates}>
        <View style={styles.flex}>
          <DateField
            label="শুরুর তারিখ"
            value={range.from}
            error={errors.from}
            onChange={(from) => changeRange({ ...range, from })}
          />
        </View>
        <View style={styles.flex}>
          <DateField
            label="শেষের তারিখ"
            value={range.to}
            error={errors.to}
            onChange={(to) => changeRange({ ...range, to })}
          />
        </View>
      </View>
      {stores.data && stores.data.length > 1 ? (
        <View style={styles.wrap}>
          <Chip
            label="সব দোকান"
            selected={storeId === undefined}
            onPress={() => setStoreId(undefined)}
          />
          {stores.data.map((store) => (
            <Chip
              key={store.id}
              label={store.nameBn}
              selected={storeId === store.id}
              onPress={() => setStoreId(store.id)}
            />
          ))}
        </View>
      ) : null}

      {!query ? null : sales.isPending ? (
        <ActivityIndicator
          color={colors.primary}
          style={styles.loading}
          accessibilityLabel="হিসাব আনা হচ্ছে"
        />
      ) : sales.isError || !data || !totals ? (
        <ErrorState
          message={toApiError(sales.error).message}
          onRetry={() => void sales.refetch()}
          retrying={sales.isRefetching}
        />
      ) : totals.quantity === 0 ? (
        <EmptyState
          icon={PackageCheck}
          title="এই সময়ে কিছু বিক্রি হয়নি"
          description="শুধু ডেলিভারি হওয়া অর্ডার গোনা হয়। অন্য তারিখ বা দোকান বেছে দেখুন।"
        />
      ) : (
        <View
          style={[styles.results, sales.isPlaceholderData && styles.stale]}
          accessibilityState={{ busy: sales.isPlaceholderData }}
        >
          <View style={styles.stats}>
            <StatCard
              label="বিক্রির টাকা"
              value={formatTaka(totals.revenue)}
              icon={<ReceiptText size={20} color={colors.primary} />}
            />
            <StatCard
              label="কেনা দাম"
              value={formatTaka(totals.cost)}
              icon={<Banknote size={20} color={colors.primary} />}
            />
          </View>
          <View style={styles.stats}>
            <StatCard
              label="লাভ"
              value={formatTaka(totals.profit)}
              tone={totals.profit < 0 ? 'danger' : 'primary'}
              icon={
                <ChartNoAxesCombined
                  size={20}
                  color={totals.profit < 0 ? colors.danger : colors.primary}
                />
              }
            />
            <StatCard
              label="অন্য দোকানের পাওনা"
              value={formatTaka(totals.payable)}
              tone={totals.payable > 0 ? 'action' : 'primary'}
              icon={
                <HandCoins size={20} color={totals.payable > 0 ? colors.action : colors.primary} />
              }
            />
          </View>
          <Text variant="caption" color="textMuted">
            {`মোট ${toBanglaDigits(totals.quantity)}টি পণ্য বিক্রি হয়েছে। ডেলিভারি চার্জ এই হিসাবে নেই।${
              totals.unpricedQuantity > 0
                ? ` ${toBanglaDigits(totals.unpricedQuantity)}টির কেনা দাম দেওয়া নেই, তাই সেগুলো কেনা দাম, লাভ আর পাওনায় ধরা হয়নি।`
                : ''
            }`}
          </Text>

          <Text variant="heading">দোকান অনুযায়ী</Text>
          {data.stores.map((row) => (
            <StoreSalesCard key={row.store.id} row={row} />
          ))}

          <Text variant="heading">পণ্য অনুযায়ী</Text>
          {data.products.map((row) => (
            <ProductSalesCard key={`${row.productId}:${row.store.id}`} row={row} />
          ))}
        </View>
      )}

      {checked ? (
        <View style={styles.download}>
          <FormError message={download.isError ? toApiError(download.error).message : null} />
          {done ? (
            <Text variant="caption" color="primary">
              বিক্রি ও লাভের রিপোর্ট তৈরি হয়েছে।
            </Text>
          ) : null}
          <Button
            title={download.isPending ? 'তৈরি হচ্ছে…' : 'সব দোকানের পণ্যের হিসাব Excel-এ নিন'}
            variant="outline"
            icon={<Download size={18} color={colors.text} />}
            fullWidth
            loading={download.isPending}
            onPress={() => {
              setDone(false);
              download.mutate(
                { type: 'store-sales', query: checked },
                { onSuccess: () => setDone(true) },
              );
            }}
          />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  dates: { flexDirection: 'row', gap: spacing.sm },
  loading: { marginTop: spacing.xl },
  results: { gap: spacing.md },
  stale: { opacity: 0.6 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  title: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: 2,
  },
  download: { gap: spacing.sm },
});
