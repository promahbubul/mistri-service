import {
  COMPLAINT_RESOLUTION_MAX_LENGTH,
  COMPLAINT_STATUSES,
  COMPLAINT_STATUS_LABELS,
  ROLE_LABELS,
  canCloseComplaint,
  formatPhoneLocal,
  type AdminComplaint,
  type ComplaintStatus,
} from '@/contracts';
import { router, useLocalSearchParams } from 'expo-router';
import { MessageSquareWarning, Phone } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from 'react-native';

import { AdminFilterSheet, AdminList, AdminRow } from '@/components/admin-list';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { OptionRow, SheetSection } from '@/components/ui/filter-controls';
import { Text } from '@/components/ui/text';
import { useBooking } from '@/features/bookings/hooks';
import { toApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/format';
import { colors, spacing } from '@/theme';

import {
  CLOSING_TEXT,
  MOVE_TEXT,
  complaintMoves,
  toClosingBody,
  type ClosingMove,
} from '../actions';
import { useAdminComplaints, useUpdateComplaint } from '../hooks';

const TONES = {
  OPEN: 'danger',
  IN_REVIEW: 'action',
  RESOLVED: 'success',
  REJECTED: 'neutral',
} as const satisfies Record<ComplaintStatus, string>;

const isStatus = (value: string | undefined): value is ComplaintStatus =>
  COMPLAINT_STATUSES.some((status) => status === value);

/** Complaints from customers and workers, newest first; the status lives in the address. */
export function AdminComplaintListView() {
  const params = useLocalSearchParams<{ status?: string }>();
  const status = isStatus(params.status) ? params.status : undefined;
  const [sheetOpen, setSheetOpen] = useState(false);
  const list = useAdminComplaints(status);

  return (
    <AdminList
      title="অভিযোগ"
      back="/admin-more"
      list={list}
      keyOf={(complaint) => complaint.id}
      renderItem={(complaint) => <ComplaintRow complaint={complaint} />}
      filter={{ count: Number(status !== undefined), onOpen: () => setSheetOpen(true) }}
      summary={status ? COMPLAINT_STATUS_LABELS[status] : undefined}
      onClear={() => router.setParams({ status: undefined })}
      filtered={status !== undefined}
      empty={{
        icon: MessageSquareWarning,
        title: 'কোনো অভিযোগ নেই',
        description: 'গ্রাহক বা মিস্ত্রী অভিযোগ করলে এখানে দেখা যাবে।',
      }}
      overlay={
        <AdminFilterSheet
          visible={sheetOpen}
          onClose={() => setSheetOpen(false)}
          onReset={() => router.setParams({ status: undefined })}
          active={status !== undefined}
        >
          <SheetSection title="অবস্থা">
            <OptionRow
              label="সব"
              selected={status === undefined}
              onPress={() => router.setParams({ status: undefined })}
            />
            {COMPLAINT_STATUSES.map((value) => (
              <OptionRow
                key={value}
                label={COMPLAINT_STATUS_LABELS[value]}
                selected={status === value}
                onPress={() => router.setParams({ status: value })}
              />
            ))}
          </SheetSection>
        </AdminFilterSheet>
      }
    />
  );
}

function ComplaintRow({ complaint }: { complaint: AdminComplaint }) {
  const update = useUpdateComplaint(complaint.booking?.id);
  const [closing, setClosing] = useState<ClosingMove | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const moves = complaintMoves(complaint.status);

  return (
    <AdminRow accessibilityLabel={`অভিযোগ, ${COMPLAINT_STATUS_LABELS[complaint.status]}`}>
      <View style={styles.top}>
        <Text variant="caption" color="textMuted" style={styles.flex}>
          {formatDateTime(complaint.createdAt)}
        </Text>
        <Badge label={COMPLAINT_STATUS_LABELS[complaint.status]} tone={TONES[complaint.status]} />
      </View>
      <Text>{complaint.description}</Text>
      <Party title="অভিযোগকারী" party={complaint.raisedBy} />
      {complaint.against ? <Party title="যার বিরুদ্ধে" party={complaint.against} /> : null}
      {complaint.booking ? (
        <Pressable
          accessibilityRole="link"
          hitSlop={6}
          onPress={() =>
            complaint.booking &&
            router.push({ pathname: '/booking/[id]', params: { id: complaint.booking.id } })
          }
        >
          <Text variant="label" color="primary">
            বুকিং {complaint.booking.bookingNo} দেখুন
          </Text>
        </Pressable>
      ) : null}
      {complaint.resolution ? (
        <Text variant="caption" color="textMuted">
          {`সিদ্ধান্ত: ${complaint.resolution}${complaint.resolvedBy?.name ? ` (${complaint.resolvedBy.name})` : ''}`}
        </Text>
      ) : null}
      {formError && !closing ? (
        <Text variant="caption" color="danger">
          {formError}
        </Text>
      ) : null}
      {moves.length > 0 ? (
        <View style={styles.actions}>
          {moves.map((move) => (
            <View key={move} style={styles.flex}>
              <Button
                title={MOVE_TEXT[move].button}
                variant={move === 'RESOLVED' ? 'primary' : 'outline'}
                fullWidth
                loading={move === 'IN_REVIEW' && update.isPending}
                disabled={update.isPending}
                onPress={() => {
                  setFormError(null);
                  if (move !== 'IN_REVIEW') {
                    setClosing(move);
                    return;
                  }
                  update.mutate(
                    { id: complaint.id, body: { status: move } },
                    { onError: (error) => setFormError(toApiError(error).message) },
                  );
                }}
              />
            </View>
          ))}
        </View>
      ) : null}
      {closing ? (
        <ClosingSheet complaint={complaint} move={closing} onClose={() => setClosing(null)} />
      ) : null}
    </AdminRow>
  );
}

function Party({
  title,
  party,
}: {
  title: string;
  party: { name: string | null; role: AdminComplaint['raisedBy']['role']; phone: string };
}) {
  return (
    <View style={styles.party}>
      <View style={styles.flex}>
        <Text variant="caption" color="textMuted">
          {title} · {ROLE_LABELS[party.role]}
        </Text>
        <Text variant="label">{party.name ?? formatPhoneLocal(party.phone)}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${party.name ?? title}-কে ফোন করুন`}
        hitSlop={8}
        onPress={() => void Linking.openURL(`tel:${party.phone}`)}
        style={styles.call}
      >
        <Phone size={18} color={colors.primary} />
      </Pressable>
    </View>
  );
}

/**
 * The complaint behind a disputed booking closes with the booking, never on its own. The complaint
 * does not say how its booking stands, so look before the admin writes a decision.
 */
function ClosingSheet({
  complaint,
  move,
  onClose,
}: {
  complaint: AdminComplaint;
  move: ClosingMove;
  onClose: () => void;
}) {
  const update = useUpdateComplaint(complaint.booking?.id);
  const booking = useBooking(complaint.booking?.id ?? '', complaint.booking !== null);
  const [resolution, setResolution] = useState('');
  const [error, setError] = useState<string>();
  const [formError, setFormError] = useState<string | null>(null);
  const text = CLOSING_TEXT[move];

  const blocked =
    complaint.booking !== null && booking.data && !canCloseComplaint(booking.data.status);
  const send = () => {
    const result = toClosingBody(move, resolution);
    if ('error' in result) {
      setError(result.error);
      return;
    }
    setFormError(null);
    update.mutate(
      { id: complaint.id, body: result.body },
      {
        onSuccess: onClose,
        onError: (apiError) => {
          const parsed = toApiError(apiError);
          if (parsed.code === 'COMPLAINT_STATUS_CONFLICT') onClose();
          else setFormError(parsed.message);
        },
      },
    );
  };

  if (complaint.booking && booking.isPending) {
    return (
      <ConfirmSheet
        title={MOVE_TEXT[move].button}
        confirm={text.confirm}
        pending
        onConfirm={() => undefined}
        onClose={onClose}
      >
        <ActivityIndicator color={colors.primary} accessibilityLabel="বুকিং দেখা হচ্ছে" />
      </ConfirmSheet>
    );
  }
  if (blocked && complaint.booking) {
    const bookingId = complaint.booking.id;
    return (
      <ConfirmSheet
        title={MOVE_TEXT[move].button}
        confirm="বুকিংয়ে যান"
        pending={false}
        onConfirm={() => {
          onClose();
          router.push({ pathname: '/booking/[id]', params: { id: bookingId } });
        }}
        onClose={onClose}
      >
        <Text color="textMuted">
          এই বুকিং এখন বিরোধে আছে। বুকিংয়ের পাতায় গিয়ে নিষ্পত্তি করুন, অভিযোগটা তখন নিজেই বন্ধ হবে।
        </Text>
      </ConfirmSheet>
    );
  }
  return (
    <ConfirmSheet
      title={MOVE_TEXT[move].button}
      confirm={text.confirm}
      danger={move === 'REJECTED'}
      pending={update.isPending}
      formError={formError}
      onConfirm={send}
      onClose={onClose}
      field={{
        label: text.label,
        placeholder: text.placeholder,
        hint: 'অভিযোগকারী এই সিদ্ধান্তটা দেখবেন।',
        value: resolution,
        onChange: (value) => {
          setResolution(value);
          setError(undefined);
        },
        error,
        maxLength: COMPLAINT_RESOLUTION_MAX_LENGTH,
      }}
    >
      <Text color="textMuted">{complaint.description}</Text>
    </ConfirmSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  party: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  call: { padding: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
});
