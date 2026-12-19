import {
  BOOKING_REASON_MAX_LENGTH,
  CUSTOMER_PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  formatPhoneLocal,
  formatTaka,
  type AssignCandidate,
  type Booking,
} from '@/contracts';
import { Phone, UserSearch } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FormError } from '@/components/form/form-error';
import { TextField } from '@/components/form/text-field';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Text } from '@/components/ui/text';
import { AvailabilityBadge } from '@/features/worker-search/components/availability-badge';
import { jobsText, ratingText } from '@/features/worker-search/format';
import { toApiError } from '@/lib/api-error';
import { colors, radius, spacing } from '@/theme';

import {
  actionText,
  adminFormActions,
  isForward,
  needsPayment,
  needsText,
  toActionBody,
  type AdminFormAction,
  type AdminFormErrors,
  type CustomerPaymentMethod,
} from '../actions';
import { useAdminBookingAction, useAssignCandidates } from '../hooks';

type Sheet = 'ASSIGN' | AdminFormAction;

/** The admin's buttons under a booking: give it to a worker, or one of the short forms. */
export function AdminBookingActionBar({ booking }: { booking: Booking }) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const forms = adminFormActions(booking.actions);
  const canAssign = booking.actions.includes('ASSIGN');
  if (!canAssign && forms.length === 0) return null;

  // The step that moves the job forward is the big one; the ways out sit under it.
  const main: Sheet | undefined = canAssign ? 'ASSIGN' : forms.find(isForward);
  const others = forms.filter((action) => action !== main);
  return (
    <SafeAreaView edges={['bottom']} style={styles.bar}>
      {main ? (
        <Button
          title={main === 'ASSIGN' ? 'মিস্ত্রী দিন' : actionText(main, booking.status).button}
          variant="action"
          fullWidth
          icon={
            main === 'ASSIGN' ? <UserSearch size={18} color={colors.actionForeground} /> : undefined
          }
          onPress={() => setSheet(main)}
        />
      ) : null}
      {others.length > 0 ? (
        <View style={styles.row}>
          {others.map((action) => (
            <View key={action} style={styles.flex}>
              <Button
                title={actionText(action, booking.status).button}
                variant="outline"
                fullWidth
                onPress={() => setSheet(action)}
              />
            </View>
          ))}
        </View>
      ) : null}

      {sheet === 'ASSIGN' ? (
        <CandidateSheet booking={booking} onClose={() => setSheet(null)} />
      ) : sheet ? (
        <FormSheet booking={booking} action={sheet} onClose={() => setSheet(null)} />
      ) : null}
    </SafeAreaView>
  );
}

/** One step: what it means, then the payment, the bill or the reason. */
function FormSheet({
  booking,
  action,
  onClose,
}: {
  booking: Booking;
  action: AdminFormAction;
  onClose: () => void;
}) {
  const mutation = useAdminBookingAction(booking.id);
  const [text, setText] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<CustomerPaymentMethod | null>(null);
  const [errors, setErrors] = useState<AdminFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const copy = actionText(action, booking.status);
  const danger = !isForward(action);

  const send = () => {
    setFormError(null);
    const result = toActionBody(action, { text, method, amount });
    if ('errors' in result) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    mutation.mutate(
      { action, body: result.body },
      {
        onSuccess: onClose,
        onError: (error) => {
          const apiError = toApiError(error);
          const fields = apiError.fieldErrors();
          const textError = fields.reason ?? fields.note;
          if (fields.finalAmount || textError) {
            setErrors({ amount: fields.finalAmount, text: textError });
          } else setFormError(apiError.message);
        },
      },
    );
  };

  return (
    <BottomSheet
      visible
      title={copy.button}
      onClose={onClose}
      footer={
        <View style={styles.flex}>
          <Button
            title={copy.confirm}
            variant={danger ? 'danger' : 'action'}
            fullWidth
            loading={mutation.isPending}
            onPress={send}
          />
        </View>
      }
    >
      {needsPayment(action) && booking.finalAmount !== null ? (
        <View style={styles.note}>
          <Text color="textMuted">মিস্ত্রীর বিল</Text>
          <Text variant="title" color="primary">
            {formatTaka(booking.finalAmount)}
          </Text>
        </View>
      ) : null}
      <Text color="textMuted">{copy.explain}</Text>
      {needsPayment(action) ? (
        <View style={styles.field}>
          <Text variant="label">গ্রাহক কীভাবে টাকা দিয়েছেন?</Text>
          <View style={styles.wrap}>
            {CUSTOMER_PAYMENT_METHODS.map((value) => (
              <Chip
                key={value}
                label={PAYMENT_METHOD_LABELS[value]}
                selected={method === value}
                onPress={() => {
                  setMethod(value);
                  setErrors((current) => ({ ...current, method: undefined }));
                }}
              />
            ))}
          </View>
          {errors.method ? (
            <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
              {errors.method}
            </Text>
          ) : null}
        </View>
      ) : null}
      {action === 'COMPLETE' ? (
        <TextField
          label="মোট বিল (টাকা)"
          placeholder="যেমন ১২০০"
          keyboardType="number-pad"
          value={amount}
          onChangeText={setAmount}
          error={errors.amount}
          maxLength={9}
        />
      ) : null}
      {needsText(action) ? (
        <TextField
          label={copy.label}
          value={text}
          onChangeText={setText}
          error={errors.text}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
          maxLength={BOOKING_REASON_MAX_LENGTH}
        />
      ) : null}
      <FormError message={formError} />
    </BottomSheet>
  );
}

/** The workers who could do this job, best choice first. Giving it takes a second step. */
function CandidateSheet({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const [otherAreas, setOtherAreas] = useState(false);
  const [picked, setPicked] = useState<AssignCandidate | null>(null);
  const candidates = useAssignCandidates(booking.id, otherAreas);

  if (picked) {
    return (
      <AssignSheet
        booking={booking}
        worker={picked}
        onBack={() => setPicked(null)}
        onDone={onClose}
      />
    );
  }
  return (
    <BottomSheet visible title="কাকে কাজটা দেবেন?" onClose={onClose}>
      <Text color="textMuted">
        &quot;{booking.skill.nameBn}&quot; কাজের অনুমোদিত মিস্ত্রীরা। দেওয়ার আগে ফোন করে জেনে নিন।
      </Text>
      <SegmentedControl
        options={[
          ['area', 'এই এলাকার'],
          ['all', 'সব এলাকার'],
        ]}
        value={otherAreas ? 'all' : 'area'}
        onChange={(value) => setOtherAreas(value === 'all')}
      />
      {candidates.data ? (
        candidates.data.length === 0 ? (
          <EmptyState
            icon={UserSearch}
            title="কোনো মিস্ত্রী পাওয়া যায়নি"
            description={
              otherAreas
                ? 'এই কাজ জানা কোনো অনুমোদিত মিস্ত্রী এখন নেই।'
                : 'এই এলাকায় কেউ নেই। "সব এলাকার" বেছে দেখুন।'
            }
          />
        ) : (
          candidates.data.map((worker) => (
            <View key={worker.id} style={styles.candidate}>
              <Candidate worker={worker} />
              {worker.clashingBookingNos.length > 0 ? (
                <Text variant="caption" color="danger">
                  ওই সময়ের কাছাকাছি আরেকটা কাজ আছে: {worker.clashingBookingNos.join(', ')}
                </Text>
              ) : (
                <View style={styles.row}>
                  <View style={styles.flex}>
                    <Button
                      title="ফোন করুন"
                      variant="outline"
                      fullWidth
                      icon={<Phone size={16} color={colors.text} />}
                      onPress={() => void Linking.openURL(`tel:${worker.phone}`)}
                    />
                  </View>
                  <View style={styles.flex}>
                    <Button
                      title="কাজটা দিন"
                      fullWidth
                      accessibilityLabel={`${worker.name}-কে কাজটা দিন`}
                      onPress={() => setPicked(worker)}
                    />
                  </View>
                </View>
              )}
            </View>
          ))
        )
      ) : candidates.isError ? (
        <ErrorState
          message={toApiError(candidates.error).message}
          onRetry={() => void candidates.refetch()}
          retrying={candidates.isRefetching}
        />
      ) : (
        <ActivityIndicator
          style={styles.loading}
          color={colors.primary}
          accessibilityLabel="মিস্ত্রীদের তালিকা আনা হচ্ছে"
        />
      )}
    </BottomSheet>
  );
}

function Candidate({ worker }: { worker: AssignCandidate }) {
  return (
    <View style={styles.person}>
      <Avatar uri={worker.avatarUrl} name={worker.name} size={44} />
      <View style={styles.personText}>
        <Text variant="label" weight="semibold">
          {worker.name}
        </Text>
        <Text variant="caption" color="textMuted">
          {worker.workerCode} · রেটিং {ratingText(worker.avgRating, worker.ratingCount)} ·{' '}
          {jobsText(worker.totalJobs)}
        </Text>
        <Text variant="caption" color="textMuted">
          {formatPhoneLocal(worker.phone)} · {worker.areas.map((area) => area.nameBn).join(', ')}
        </Text>
        <View style={styles.badges}>
          <AvailabilityBadge availability={worker.availability} />
          {worker.isRequested ? <Badge label="গ্রাহক এঁকে চেয়েছেন" tone="success" /> : null}
          {worker.inArea ? null : <Badge label="অন্য এলাকার" tone="neutral" />}
        </View>
      </View>
    </View>
  );
}

function AssignSheet({
  booking,
  worker,
  onBack,
  onDone,
}: {
  booking: Booking;
  worker: AssignCandidate;
  onBack: () => void;
  onDone: () => void;
}) {
  const assign = useAdminBookingAction(booking.id);
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const send = () => {
    setFormError(null);
    assign.mutate(
      { action: 'ASSIGN', body: { workerId: worker.id, note } },
      {
        onSuccess: onDone,
        onError: (error) => {
          const apiError = toApiError(error);
          // The booking or the list is fetched again; go back to it.
          if (
            apiError.code === 'BOOKING_STATUS_CONFLICT' ||
            apiError.code === 'WORKER_SCHEDULE_CLASH'
          ) {
            onBack();
            return;
          }
          const aboutWorker = Object.entries(apiError.fieldErrors()).find(([path]) =>
            path.endsWith('workerId'),
          )?.[1];
          setFormError(aboutWorker ?? apiError.message);
        },
      },
    );
  };

  return (
    <BottomSheet
      visible
      title="কাজটা দেওয়া নিশ্চিত করুন"
      onClose={onDone}
      footer={
        <>
          <View style={styles.flex}>
            <Button
              title="ফিরে যান"
              variant="outline"
              fullWidth
              disabled={assign.isPending}
              onPress={onBack}
            />
          </View>
          <View style={styles.flex}>
            <Button title="হ্যাঁ, দিন" fullWidth loading={assign.isPending} onPress={send} />
          </View>
        </>
      }
    >
      <Candidate worker={worker} />
      <TextField
        label="নোট (ইচ্ছা হলে)"
        hint="গ্রাহক আর মিস্ত্রী বুকিংয়ের ইতিহাসে নোটটা দেখতে পারেন।"
        placeholder="যেমন: সাথে মই নিয়ে যাবেন"
        value={note}
        onChangeText={setNote}
        multiline
        numberOfLines={2}
        textAlignVertical="top"
        maxLength={BOOKING_REASON_MAX_LENGTH}
      />
      <FormError message={formError} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: {
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.card,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  row: { flexDirection: 'row', gap: spacing.sm },
  field: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  note: {
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
  },
  loading: { paddingVertical: spacing.xl },
  candidate: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  person: { flexDirection: 'row', gap: spacing.md },
  personText: { flex: 1, gap: 2 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
});
