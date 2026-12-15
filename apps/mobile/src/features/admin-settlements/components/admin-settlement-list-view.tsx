import {
  PAYMENT_METHOD_LABELS,
  SETTLEMENT_STATUSES,
  SETTLEMENT_STATUS_LABELS,
  formatPhoneLocal,
  formatTaka,
  reviewSettlementBodySchema,
  toBanglaDigits,
  type ReviewSettlementBody,
  type Settlement,
  type SettlementStatus,
} from '@/contracts';
import { ImageIcon, Phone, ReceiptText } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from 'react-native';

import { AdminFilterSheet, AdminList, AdminRow } from '@/components/admin-list';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { OptionRow, SheetSection } from '@/components/ui/filter-controls';
import { Text } from '@/components/ui/text';
import { DetailRow } from '@/features/bookings/components/booking-review';
import { toApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';

import { useAdminSettlements, useReviewSettlement, useWorkerCommissions } from '../hooks';
import { settlementJobs } from '../jobs';

const TONES = { PENDING: 'action', VERIFIED: 'success', REJECTED: 'danger' } as const;
const NOTE_MAX_LENGTH = 255;

/** "পরিশোধ যাচাই": the payments workers sent for their commission, waiting ones first. */
export function AdminSettlementListView() {
  const [status, setStatus] = useState<SettlementStatus>('PENDING');
  const [sheetOpen, setSheetOpen] = useState(false);
  const changed = status !== 'PENDING';
  const list = useAdminSettlements(status);

  return (
    <AdminList
      title="পরিশোধ যাচাই"
      back="/admin-more"
      list={list}
      keyOf={(settlement) => settlement.id}
      renderItem={(settlement) => <SettlementRow settlement={settlement} />}
      filter={{ count: Number(changed), onOpen: () => setSheetOpen(true) }}
      summary={SETTLEMENT_STATUS_LABELS[status]}
      onClear={changed ? () => setStatus('PENDING') : undefined}
      filtered={false}
      empty={{
        icon: ReceiptText,
        title:
          status === 'PENDING'
            ? 'যাচাইয়ের অপেক্ষায় কোনো পরিশোধ নেই'
            : `কোনো ${SETTLEMENT_STATUS_LABELS[status]} পরিশোধ নেই`,
        description: 'মিস্ত্রী কমিশনের টাকা পাঠালে এখানে দেখা যাবে।',
      }}
      overlay={
        <AdminFilterSheet
          visible={sheetOpen}
          onClose={() => setSheetOpen(false)}
          onReset={() => setStatus('PENDING')}
          active={changed}
        >
          <SheetSection title="অবস্থা">
            {SETTLEMENT_STATUSES.map((value) => (
              <OptionRow
                key={value}
                label={SETTLEMENT_STATUS_LABELS[value]}
                selected={status === value}
                onPress={() => setStatus(value)}
              />
            ))}
          </SheetSection>
        </AdminFilterSheet>
      }
    />
  );
}

/** One payment: what to look for in our account, who sent it and for which jobs. */
function SettlementRow({ settlement }: { settlement: Settlement }) {
  const [decision, setDecision] = useState<ReviewSettlementBody['decision'] | null>(null);
  const { status } = settlement;
  return (
    <AdminRow
      accessibilityLabel={`${formatTaka(settlement.amount)}, ${SETTLEMENT_STATUS_LABELS[status]}`}
    >
      <View style={styles.top}>
        <View>
          <Text variant="title">{formatTaka(settlement.amount)}</Text>
          <Text variant="caption" color="textMuted">
            {formatDateTime(settlement.createdAt)}
          </Text>
        </View>
        <Badge label={SETTLEMENT_STATUS_LABELS[status]} tone={TONES[status]} />
      </View>
      <View style={styles.trx}>
        <Text variant="caption" color="textMuted">
          {PAYMENT_METHOD_LABELS[settlement.method]} TrxID
        </Text>
        {/* English digits, exactly as the payment app shows it. */}
        <Text variant="heading" selectable>
          {settlement.trxId}
        </Text>
      </View>
      <DetailRow
        label="যে অ্যাকাউন্ট থেকে পাঠানো"
        value={formatPhoneLocal(settlement.senderAccount) || 'দেওয়া হয়নি'}
      />
      {settlement.verifiedAt ? (
        <DetailRow label="যাচাইয়ের সময়" value={formatDateTime(settlement.verifiedAt)} />
      ) : null}
      {settlement.note ? (
        <DetailRow
          // A review replaces the worker's note with the admin's.
          label={status === 'PENDING' ? 'মিস্ত্রীর কথা' : 'অ্যাডমিনের নোট'}
          value={settlement.note}
        />
      ) : null}
      {settlement.proofUrl ? (
        <Button
          title="স্ক্রিনশট দেখুন"
          variant="outline"
          icon={<ImageIcon size={16} color={colors.text} />}
          onPress={() => settlement.proofUrl && void Linking.openURL(settlement.proofUrl)}
        />
      ) : null}
      <WorkerAndJobs settlement={settlement} />
      {status === 'PENDING' ? (
        <View style={styles.actions}>
          <View style={styles.flex}>
            <Button
              title="প্রত্যাখ্যান"
              variant="outline"
              fullWidth
              onPress={() => setDecision('REJECTED')}
            />
          </View>
          <View style={styles.flex}>
            <Button title="অনুমোদন করুন" fullWidth onPress={() => setDecision('VERIFIED')} />
          </View>
        </View>
      ) : null}
      {decision ? (
        <ReviewSheet
          settlement={settlement}
          decision={decision}
          onClose={() => setDecision(null)}
        />
      ) : null}
    </AdminRow>
  );
}

/** Loaded apart from the payment: without it the admin can still match the TrxID. */
function WorkerAndJobs({ settlement }: { settlement: Settlement }) {
  const query = useWorkerCommissions(settlement.workerId);
  if (query.isPending) {
    return <ActivityIndicator color={colors.primary} accessibilityLabel="মিস্ত্রীর তথ্য আনা হচ্ছে" />;
  }
  if (!query.data) {
    return (
      <Pressable accessibilityRole="button" onPress={() => void query.refetch()}>
        <Text variant="caption" color="danger">
          মিস্ত্রীর তথ্য আনা যায়নি। আবার চেষ্টা করতে চাপুন।
        </Text>
      </Pressable>
    );
  }
  const { worker, jobs, missing } = settlementJobs(settlement, query.data);
  return (
    <View style={styles.worker}>
      <View style={styles.top}>
        <View style={styles.flex}>
          <Text variant="label" weight="semibold">
            {worker?.name ?? 'নাম পাওয়া যায়নি'}
          </Text>
          {worker ? (
            <Text variant="caption" color="textMuted">
              {[worker.workerCode, formatPhoneLocal(worker.phone)].filter(Boolean).join(' · ')}
            </Text>
          ) : null}
        </View>
        {worker ? (
          <Button
            title="ফোন"
            variant="outline"
            icon={<Phone size={16} color={colors.text} />}
            onPress={() => void Linking.openURL(`tel:${worker.phone}`)}
          />
        ) : null}
      </View>
      {jobs.map((job) => (
        <View key={job.id} style={styles.job}>
          <Text variant="caption" color="textMuted" style={styles.flex}>
            {job.skill.nameBn} · {job.bookingNo}
          </Text>
          <Text variant="caption" weight="semibold">
            {formatTaka(job.amount)}
          </Text>
        </View>
      ))}
      {missing > 0 ? (
        <Text variant="caption" color="textMuted">
          {`${jobs.length > 0 ? 'আরও ' : ''}${toBanglaDigits(missing)}টি কাজের কমিশন`}
        </Text>
      ) : null}
    </View>
  );
}

/** Neither decision can be undone: approving asks whether the money came, rejecting asks why. */
function ReviewSheet({
  settlement,
  decision,
  onClose,
}: {
  settlement: Settlement;
  decision: ReviewSettlementBody['decision'];
  onClose: () => void;
}) {
  const review = useReviewSettlement();
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string>();
  const [formError, setFormError] = useState<string | null>(null);
  const approving = decision === 'VERIFIED';

  const send = () => {
    const parsed = reviewSettlementBodySchema.safeParse(
      approving ? { decision } : { decision, note },
    );
    if (!parsed.success) {
      setNoteError(parsed.error.issues[0]?.message);
      return;
    }
    setNoteError(undefined);
    setFormError(null);
    review.mutate(
      { id: settlement.id, ...parsed.data },
      {
        onSuccess: onClose,
        onError: (error) => {
          const apiError = toApiError(error);
          // The list shows the other admin's decision.
          if (apiError.code === 'SETTLEMENT_ALREADY_REVIEWED') onClose();
          else setFormError(apiError.message);
        },
      },
    );
  };

  return (
    <ConfirmSheet
      title={approving ? 'পরিশোধ অনুমোদন' : 'পরিশোধ প্রত্যাখ্যান'}
      confirm={approving ? 'হ্যাঁ, টাকা এসেছে' : 'প্রত্যাখ্যান নিশ্চিত করুন'}
      danger={!approving}
      pending={review.isPending}
      formError={formError}
      onConfirm={send}
      onClose={onClose}
      field={
        approving
          ? undefined
          : {
              label: 'প্রত্যাখ্যানের কারণ',
              placeholder: 'যেমন: এই TrxID-এর টাকা আমাদের অ্যাকাউন্টে আসেনি',
              hint: 'একবার প্রত্যাখ্যান করলে আর বদলানো যাবে না। মিস্ত্রীকে আবার টাকার তথ্য পাঠাতে হবে।',
              value: note,
              onChange: (value) => {
                setNote(value);
                setNoteError(undefined);
              },
              error: noteError,
              maxLength: NOTE_MAX_LENGTH,
            }
      }
    >
      <Text color="textMuted">
        {approving
          ? `আমাদের ${PAYMENT_METHOD_LABELS[settlement.method]} অ্যাকাউন্টে TrxID ${settlement.trxId} দিয়ে ঠিক ${formatTaka(settlement.amount)} এসেছে কি? অনুমোদন করলে এই কাজগুলোর কমিশন পরিশোধিত হয়ে যাবে, আর বদলানো যাবে না।`
          : `${formatTaka(settlement.amount)} · TrxID ${settlement.trxId}`}
      </Text>
    </ConfirmSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  trx: { padding: spacing.sm, borderRadius: radius.md, backgroundColor: colors.muted },
  worker: {
    gap: spacing.xs,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  job: { flexDirection: 'row', gap: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
});
