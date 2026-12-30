import {
  DELIVERY_METHOD_LABELS,
  ORDER_NOTE_MAX_LENGTH,
  ORDER_REASON_MAX_LENGTH,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  canReviewOrderPayment,
  formatPhoneLocal,
  formatTaka,
  isMobileWallet,
  reviewOrderPaymentBodySchema,
  toBanglaDigits,
  type AdminOrderDetail,
  type OrderAction,
  type ReviewOrderPaymentBody,
} from '@/contracts';
import { Image } from 'expo-image';
import { ImageIcon, Phone } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConfirmSheet } from '@/components/confirm-sheet';
import { AppBar } from '@/components/ui/app-bar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { ResetPasswordCard } from '@/features/admin-users/components/reset-password-card';
import { DetailRow } from '@/features/bookings/components/booking-review';
import { toApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';

import { actionText, adminOrderHint, toActionRequest } from '../actions';
import {
  isOrderConflict,
  useAdminOrder,
  useAdminOrderAction,
  useReviewOrderPayment,
} from '../hooks';

import { itemsByStore } from '../store-groups';

import { OrderStatusBadge } from './order-status-badge';

const BACK = '/admin-orders';

/** One shop order: what it waits for, the money, the items, the buyer and the history. */
export function AdminOrderDetailView({ id }: { id: string }) {
  const query = useAdminOrder(id);

  if (query.isPending) {
    return (
      <Screen scroll={false}>
        <AppBar fallback={BACK} />
        <ActivityIndicator style={styles.loading} size="large" color={colors.primary} />
      </Screen>
    );
  }
  if (query.isError) {
    const error = toApiError(query.error);
    const notFound = error.status === 404 || error.status === 400;
    return (
      <Screen scroll={false}>
        <AppBar fallback={BACK} />
        <ErrorState
          message={notFound ? 'এই অর্ডার পাওয়া যায়নি।' : error.message}
          onRetry={notFound ? undefined : () => void query.refetch()}
          retrying={query.isRefetching}
        />
      </Screen>
    );
  }

  const order = query.data;
  return (
    <View style={styles.fill}>
      <Screen onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
        <AppBar
          fallback={BACK}
          title={order.orderNo}
          right={<OrderStatusBadge status={order.status} />}
        />
        <Text variant="caption" color="textMuted">
          অর্ডার দেওয়া হয়েছে {formatDateTime(order.createdAt)}
        </Text>
        <Card>
          <Text>{adminOrderHint(order)}</Text>
          {order.cancelledReason ? (
            <Text color="textMuted">কারণ: {order.cancelledReason}</Text>
          ) : null}
        </Card>
        {isMobileWallet(order.paymentMethod) ? <PaymentCard order={order} /> : null}
        <Items order={order} />
        <Card>
          <Text variant="heading">ক্রেতা</Text>
          <View style={styles.row}>
            <View style={styles.flex}>
              <Text variant="label" weight="semibold">
                {order.buyer.name ?? 'নাম নেই'}
              </Text>
              <Text variant="caption" color="textMuted">
                {formatPhoneLocal(order.phone)}
              </Text>
            </View>
            <Button
              title="ফোন করুন"
              variant="outline"
              icon={<Phone size={16} color={colors.text} />}
              // The number given for this order; the account may have another one.
              onPress={() => void Linking.openURL(`tel:${order.phone}`)}
            />
          </View>
          <DetailRow label="কীভাবে নেবেন" value={DELIVERY_METHOD_LABELS[order.deliveryMethod]} />
          {order.address ? (
            <DetailRow
              label="ঠিকানা"
              value={[order.address, order.area?.nameBn].filter(Boolean).join(', ')}
            />
          ) : null}
          {order.buyer.phone !== order.phone ? (
            <DetailRow label="অ্যাকাউন্টের নম্বর" value={formatPhoneLocal(order.buyer.phone)} />
          ) : null}
          <DetailRow label="টাকা" value={paymentText(order)} />
          {order.note ? <DetailRow label="ক্রেতার নোট" value={order.note} /> : null}
        </Card>
        <History order={order} />
        <ResetPasswordCard
          userId={order.buyer.id}
          name={order.buyer.name}
          phone={order.buyer.phone}
        />
      </Screen>
      <ActionBar order={order} />
    </View>
  );
}

const paymentText = ({ paymentMethod, paymentStatus }: AdminOrderDetail) =>
  paymentMethod === 'CASH' && paymentStatus === 'PENDING'
    ? PAYMENT_METHOD_LABELS[paymentMethod]
    : `${PAYMENT_METHOD_LABELS[paymentMethod]} · ${PAYMENT_STATUS_LABELS[paymentStatus]}`;

/** The moves the api allows now; the step forward is the big one, cancelling sits beside it. */
function ActionBar({ order }: { order: AdminOrderDetail }) {
  const [chosen, setChosen] = useState<OrderAction | null>(null);
  // A move picked before a refetch may no longer be allowed.
  const action = chosen && order.actions.includes(chosen) ? chosen : null;
  if (order.actions.length === 0) return null;
  const forward = order.actions.filter((name) => name !== 'CANCEL');
  return (
    <SafeAreaView edges={['bottom']} style={styles.bar}>
      <View style={styles.actions}>
        {order.actions.includes('CANCEL') ? (
          <View style={styles.flex}>
            <Button
              title="বাতিল করুন"
              variant="outline"
              fullWidth
              onPress={() => setChosen('CANCEL')}
            />
          </View>
        ) : null}
        {forward.map((name) => (
          <View key={name} style={styles.flex}>
            <Button
              title={actionText(name, order).button}
              variant="action"
              fullWidth
              onPress={() => setChosen(name)}
            />
          </View>
        ))}
      </View>
      {action ? (
        <ActionSheet order={order} action={action} onClose={() => setChosen(null)} />
      ) : null}
    </SafeAreaView>
  );
}

function ActionSheet({
  order,
  action,
  onClose,
}: {
  order: AdminOrderDetail;
  action: OrderAction;
  onClose: () => void;
}) {
  const act = useAdminOrderAction(order.id);
  const [text, setText] = useState('');
  const [textError, setTextError] = useState<string>();
  const [formError, setFormError] = useState<string | null>(null);
  const { question, confirm } = actionText(action, order);
  const cancelling = action === 'CANCEL';

  const send = () => {
    const parsed = toActionRequest(action, text);
    if (!parsed.ok) {
      setTextError(parsed.error);
      return;
    }
    setFormError(null);
    act.mutate(parsed.request, {
      onSuccess: onClose,
      onError: (error) => {
        const apiError = toApiError(error);
        if (isOrderConflict(apiError.code)) onClose();
        else setFormError(apiError.message);
      },
    });
  };

  return (
    <ConfirmSheet
      title={actionText(action, order).button}
      confirm={confirm}
      danger={cancelling}
      pending={act.isPending}
      formError={formError}
      onConfirm={send}
      onClose={onClose}
      field={{
        label: cancelling ? 'বাতিলের কারণ' : 'নোট (ইচ্ছা হলে)',
        placeholder: cancelling ? 'যেমন: জিনিসটা এখন আর পাওয়া যাচ্ছে না' : undefined,
        hint: 'ক্রেতা এটা দেখতে পাবেন।',
        value: text,
        onChange: (value) => {
          setText(value);
          setTextError(undefined);
        },
        error: textError,
        maxLength: cancelling ? ORDER_REASON_MAX_LENGTH : ORDER_NOTE_MAX_LENGTH,
      }}
    >
      <Text>{question}</Text>
    </ConfirmSheet>
  );
}

/** Money sent by wallet: what to look for in our account, and the decision while it waits. */
function PaymentCard({ order }: { order: AdminOrderDetail }) {
  const [decision, setDecision] = useState<ReviewOrderPaymentBody['decision'] | null>(null);
  return (
    <Card>
      <Text variant="heading">মোবাইলে পাঠানো টাকা</Text>
      {order.trxId ? (
        <View style={styles.trx}>
          <Text variant="caption" color="textMuted">
            {PAYMENT_METHOD_LABELS[order.paymentMethod]} TrxID
          </Text>
          <Text variant="heading" selectable>
            {order.trxId}
          </Text>
        </View>
      ) : null}
      <DetailRow label="কত টাকা" value={formatTaka(order.total)} />
      <DetailRow label="অবস্থা" value={PAYMENT_STATUS_LABELS[order.paymentStatus]} />
      {order.senderAccount ? (
        <DetailRow label="যে অ্যাকাউন্ট থেকে পাঠানো" value={formatPhoneLocal(order.senderAccount)} />
      ) : null}
      {order.paymentVerifiedAt ? (
        <DetailRow
          label="যাচাই করেছেন"
          value={[order.paymentVerifiedBy?.name, formatDateTime(order.paymentVerifiedAt)]
            .filter(Boolean)
            .join(' · ')}
        />
      ) : null}
      {order.proofUrl ? (
        <Button
          title="স্ক্রিনশট দেখুন"
          variant="outline"
          icon={<ImageIcon size={16} color={colors.text} />}
          onPress={() => order.proofUrl && void Linking.openURL(order.proofUrl)}
        />
      ) : null}
      {canReviewOrderPayment(order) ? (
        <View style={styles.actions}>
          <View style={styles.flex}>
            <Button
              title="টাকা মেলেনি"
              variant="outline"
              fullWidth
              onPress={() => setDecision('REJECTED')}
            />
          </View>
          <View style={styles.flex}>
            <Button title="টাকা এসেছে" fullWidth onPress={() => setDecision('VERIFIED')} />
          </View>
        </View>
      ) : null}
      {decision ? (
        <ReviewSheet order={order} decision={decision} onClose={() => setDecision(null)} />
      ) : null}
    </Card>
  );
}

/** Neither answer can be changed later. */
function ReviewSheet({
  order,
  decision,
  onClose,
}: {
  order: AdminOrderDetail;
  decision: ReviewOrderPaymentBody['decision'];
  onClose: () => void;
}) {
  const review = useReviewOrderPayment(order.id);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string>();
  const [formError, setFormError] = useState<string | null>(null);
  const approving = decision === 'VERIFIED';

  const send = () => {
    const parsed = reviewOrderPaymentBodySchema.safeParse(
      approving ? { decision } : { decision, note },
    );
    if (!parsed.success) {
      setNoteError(parsed.error.issues[0]?.message);
      return;
    }
    setFormError(null);
    review.mutate(parsed.data, {
      onSuccess: onClose,
      onError: (error) => {
        const apiError = toApiError(error);
        if (isOrderConflict(apiError.code)) onClose();
        else setFormError(apiError.message);
      },
    });
  };

  return (
    <ConfirmSheet
      title={approving ? 'টাকা যাচাই' : 'টাকা মেলেনি'}
      confirm={approving ? 'হ্যাঁ, টাকা এসেছে' : 'ক্রেতাকে জানান'}
      danger={!approving}
      pending={review.isPending}
      formError={formError}
      onConfirm={send}
      onClose={onClose}
      field={
        approving
          ? undefined
          : {
              label: 'কেন মেলেনি',
              placeholder: 'যেমন: এই TrxID-এর টাকা আমাদের অ্যাকাউন্টে আসেনি',
              hint: 'ক্রেতাকে এই কারণ জানানো হবে, যেন ঠিক TrxID দিতে পারেন।',
              value: note,
              onChange: (value) => {
                setNote(value);
                setNoteError(undefined);
              },
              error: noteError,
              maxLength: ORDER_REASON_MAX_LENGTH,
            }
      }
    >
      <Text color="textMuted">
        {approving
          ? `আমাদের ${PAYMENT_METHOD_LABELS[order.paymentMethod]} অ্যাকাউন্টে TrxID ${order.trxId ?? ''} দিয়ে ঠিক ${formatTaka(order.total)} এসেছে কি? একবার যাচাই করলে আর বদলানো যাবে না।`
          : `অর্ডার ${order.orderNo} · ${formatTaka(order.total)}`}
      </Text>
    </ConfirmSheet>
  );
}

function Items({ order }: { order: AdminOrderDetail }) {
  return (
    <Card>
      <Text variant="heading">জিনিসপত্র</Text>
      {itemsByStore(order.items).map(({ store, items }) => (
        <View key={store.id} style={styles.group}>
          <View style={styles.storeHead}>
            <View style={styles.storeName}>
              <Text variant="label" weight="semibold">
                {store.nameBn}
              </Text>
              {store.isOwn ? <Badge label="নিজের" tone="success" /> : null}
            </View>
            <Text variant="caption" color="textMuted">
              {formatTaka(items.reduce((sum, item) => sum + item.lineTotal, 0))}
            </Text>
          </View>
          {items.map((item) => (
            <View key={item.id} style={styles.item}>
              {item.imageUrl ? (
                <Image source={{ uri: item.imageUrl }} style={styles.thumb} contentFit="cover" />
              ) : (
                <View style={styles.thumb} />
              )}
              <View style={styles.flex}>
                <Text variant="label">{item.nameBn}</Text>
                <Text variant="caption" color="textMuted">
                  {formatTaka(item.unitPrice)} × {toBanglaDigits(item.quantity)}
                </Text>
              </View>
              <Text variant="label" weight="semibold">
                {formatTaka(item.lineTotal)}
              </Text>
            </View>
          ))}
        </View>
      ))}
      <View style={styles.divider} />
      <Amount label="পণ্যের দাম" value={formatTaka(order.subtotal)} />
      <Amount
        label="ডেলিভারি চার্জ"
        value={order.deliveryFee === 0 ? 'নেই' : formatTaka(order.deliveryFee)}
      />
      <Amount label="মোট" value={formatTaka(order.total)} strong />
    </Card>
  );
}

function Amount({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Text color="textMuted" style={styles.flex}>
        {label}
      </Text>
      <Text weight={strong ? 'bold' : undefined} color={strong ? 'primary' : 'text'}>
        {value}
      </Text>
    </View>
  );
}

function History({ order }: { order: AdminOrderDetail }) {
  return (
    <Card>
      <Text variant="heading">ইতিহাস</Text>
      {order.history.map((entry, i) => (
        <View key={`${entry.toStatus}-${entry.createdAt}-${i}`} style={styles.entry}>
          <View style={[styles.dot, i === order.history.length - 1 && styles.dotNow]} />
          <View style={styles.flex}>
            <Text variant="label" weight="semibold">
              {entry.fromStatus === entry.toStatus
                ? 'তথ্য বদল'
                : ORDER_STATUS_LABELS[entry.toStatus]}
            </Text>
            <Text variant="caption" color="textMuted">
              {formatDateTime(entry.createdAt)}
              {entry.changedBy?.name ? ` · ${entry.changedBy.name}` : ''}
            </Text>
            {entry.note ? <Text variant="caption">{entry.note}</Text> : null}
          </View>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  loading: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  trx: { padding: spacing.sm, borderRadius: radius.md, backgroundColor: colors.muted },
  actions: { flexDirection: 'row', gap: spacing.sm },
  bar: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.card,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  group: { gap: spacing.sm },
  storeHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingBottom: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  storeName: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  thumb: { width: 44, height: 44, borderRadius: radius.sm, backgroundColor: colors.muted },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  entry: { flexDirection: 'row', gap: spacing.sm },
  dot: {
    width: 10,
    height: 10,
    marginTop: 6,
    borderRadius: radius.full,
    backgroundColor: colors.border,
  },
  dotNow: { backgroundColor: colors.primary },
});
