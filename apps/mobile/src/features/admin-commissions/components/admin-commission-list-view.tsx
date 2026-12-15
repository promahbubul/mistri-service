import {
  COMMISSION_STATUS_LABELS,
  SETTLEMENT_STATUS_LABELS,
  WAIVE_REASON_MAX_LENGTH,
  canWaiveCommission,
  formatPhoneLocal,
  formatTaka,
  waiveCommissionBodySchema,
  type AdminCommission,
  type AdminCommissionsResponse,
} from '@/contracts';
import { HandCoins } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AdminFilterSheet, AdminList, AdminRow } from '@/components/admin-list';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { OptionRow, SheetSection } from '@/components/ui/filter-controls';
import { Text } from '@/components/ui/text';
import { formatRate } from '@/features/commissions/components/commission-card';
import { toApiError } from '@/lib/api-error';
import { formatDate } from '@/lib/format';
import { spacing } from '@/theme';

import { COMMISSION_FILTERS, type CommissionFilter } from '../filters';
import { useAdminCommissions, useWaiveCommission } from '../hooks';

type Worker = AdminCommission['worker'];
const TONES = { DUE: 'danger', PAID: 'success', WAIVED: 'neutral' } as const;
const DEFAULT_FILTER: CommissionFilter = 'DUE';

/** The admin's "কমিশন": totals on top, then every worker's commissions, or one worker's. */
export function AdminCommissionListView() {
  const [filter, setFilter] = useState<CommissionFilter>(DEFAULT_FILTER);
  const [worker, setWorker] = useState<Worker | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const list = useAdminCommissions(filter, worker?.id);
  // The api totals only what the filter matches, so the three numbers need the unfiltered list.
  const totals = useAdminCommissions('ALL', worker?.id).data?.pages[0]?.meta;
  const filterLabel = COMMISSION_FILTERS.find((item) => item.value === filter)?.label;
  const changed = filter !== DEFAULT_FILTER;

  return (
    <AdminList
      title="কমিশন"
      back="/admin-more"
      list={list}
      keyOf={(commission) => commission.id}
      renderItem={(commission) => (
        <CommissionRow commission={commission} onWorker={worker ? undefined : setWorker} />
      )}
      filter={{
        count: Number(changed) + Number(worker !== null),
        onOpen: () => setSheetOpen(true),
      }}
      summary={[filterLabel, worker ? (worker.name ?? worker.workerCode) : null]
        .filter(Boolean)
        .join(' · ')}
      onClear={
        changed || worker
          ? () => {
              setFilter(DEFAULT_FILTER);
              setWorker(null);
            }
          : undefined
      }
      filtered={changed || worker !== null}
      empty={{
        icon: HandCoins,
        title: 'কোনো বকেয়া কমিশন নেই',
        description: 'কাজ নিশ্চিত হলে মিস্ত্রীর কমিশন এখানে দেখা যাবে।',
      }}
      overlay={
        <AdminFilterSheet
          visible={sheetOpen}
          onClose={() => setSheetOpen(false)}
          onReset={() => {
            setFilter(DEFAULT_FILTER);
            setWorker(null);
          }}
          active={changed || worker !== null}
        >
          <SheetSection title="অবস্থা">
            {COMMISSION_FILTERS.map((item) => (
              <OptionRow
                key={item.value}
                label={item.label}
                selected={filter === item.value}
                onPress={() => setFilter(item.value)}
              />
            ))}
          </SheetSection>
        </AdminFilterSheet>
      }
    >
      {totals ? <Totals meta={totals} /> : null}
    </AdminList>
  );
}

function Totals({ meta }: { meta: AdminCommissionsResponse['meta'] }) {
  const items = [
    { label: COMMISSION_STATUS_LABELS.DUE, value: meta.dueTotal, color: 'danger' as const },
    { label: COMMISSION_STATUS_LABELS.PAID, value: meta.paidTotal, color: 'primary' as const },
    { label: COMMISSION_STATUS_LABELS.WAIVED, value: meta.waivedTotal, color: 'text' as const },
  ];
  return (
    <Card style={styles.totals}>
      {items.map((item) => (
        <View key={item.label} style={styles.total}>
          <Text variant="caption" color="textMuted">
            {item.label}
          </Text>
          <Text variant="heading" color={item.color}>
            {formatTaka(item.value)}
          </Text>
        </View>
      ))}
    </Card>
  );
}

function CommissionRow({
  commission,
  onWorker,
}: {
  commission: AdminCommission;
  /** Narrows the list to this worker; absent once narrowed. */
  onWorker?: (worker: Worker) => void;
}) {
  const [waiving, setWaiving] = useState(false);
  const { worker } = commission;
  const waiting = commission.status === 'DUE' && commission.settlementStatus === 'PENDING';
  return (
    <AdminRow
      accessibilityLabel={`${worker.name ?? worker.workerCode}, ${formatTaka(commission.amount)}`}
    >
      <View style={styles.top}>
        <View style={styles.flex}>
          <Text variant="label" weight="semibold">
            {worker.name ?? 'নাম নেই'}
          </Text>
          <Text variant="caption" color="textMuted">
            {[worker.workerCode, formatPhoneLocal(worker.phone)].filter(Boolean).join(' · ')}
          </Text>
        </View>
        {waiting ? (
          <Badge label={SETTLEMENT_STATUS_LABELS.PENDING} tone="action" />
        ) : (
          <Badge
            label={COMMISSION_STATUS_LABELS[commission.status]}
            tone={TONES[commission.status]}
          />
        )}
      </View>
      <View style={styles.top}>
        <View style={styles.flex}>
          <Text variant="caption" color="textMuted">
            {commission.skill.nameBn} · {commission.bookingNo} ·{' '}
            {formatDate(commission.confirmedAt)}
          </Text>
          <Text variant="caption" color="textMuted">
            বিল {formatTaka(commission.baseAmount)} × {formatRate(commission.rateBps)}
          </Text>
        </View>
        <Text variant="heading" color={commission.status === 'DUE' ? 'danger' : 'text'}>
          {formatTaka(commission.amount)}
        </Text>
      </View>
      {commission.status === 'DUE' && commission.settlementStatus === 'REJECTED' ? (
        <Text variant="caption" color="danger">
          আগের পরিশোধটা প্রত্যাখ্যান হয়েছে।
        </Text>
      ) : null}
      {onWorker || canWaiveCommission(commission) ? (
        <View style={styles.actions}>
          {onWorker ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${worker.name ?? formatPhoneLocal(worker.phone)}-এর সব কমিশন দেখুন`}
              hitSlop={8}
              onPress={() => onWorker(worker)}
              style={styles.flex}
            >
              <Text variant="label" color="primary">
                এই মিস্ত্রীর সব কমিশন
              </Text>
            </Pressable>
          ) : (
            <View style={styles.flex} />
          )}
          {canWaiveCommission(commission) ? (
            <Button title="মওকুফ করুন" variant="outline" onPress={() => setWaiving(true)} />
          ) : null}
        </View>
      ) : null}
      {waiving ? <WaiveSheet commission={commission} onClose={() => setWaiving(false)} /> : null}
    </AdminRow>
  );
}

/** It cannot be undone, so it always takes a reason. */
function WaiveSheet({ commission, onClose }: { commission: AdminCommission; onClose: () => void }) {
  const waive = useWaiveCommission();
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string>();
  const [formError, setFormError] = useState<string | null>(null);

  const send = () => {
    const parsed = waiveCommissionBodySchema.safeParse({ reason });
    if (!parsed.success) {
      setReasonError(parsed.error.issues[0]?.message);
      return;
    }
    setFormError(null);
    waive.mutate(
      { id: commission.id, ...parsed.data },
      {
        onSuccess: onClose,
        onError: (error) => {
          const apiError = toApiError(error);
          if (apiError.code === 'COMMISSION_NOT_DUE') onClose();
          else setFormError(apiError.message);
        },
      },
    );
  };

  return (
    <ConfirmSheet
      title="কমিশন মওকুফ"
      confirm="মওকুফ নিশ্চিত করুন"
      danger
      pending={waive.isPending}
      formError={formError}
      onConfirm={send}
      onClose={onClose}
      field={{
        label: 'মওকুফের কারণ',
        placeholder: 'যেমন: গ্রাহক পুরো টাকা দেননি',
        value: reason,
        onChange: (value) => {
          setReason(value);
          setReasonError(undefined);
        },
        error: reasonError,
        maxLength: WAIVE_REASON_MAX_LENGTH,
      }}
    >
      <Text color="textMuted">
        {`${commission.worker.name ?? commission.worker.workerCode}-কে এই ${formatTaka(commission.amount)} আর দিতে হবে না। একবার মওকুফ করলে আর ফেরানো যাবে না।`}
      </Text>
    </ConfirmSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  totals: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  total: { flex: 1, gap: 2 },
  top: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
});
