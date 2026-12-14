import {
  COMPLAINT_STATUS_LABELS,
  COMPLAINT_STATUSES,
  type Complaint,
  type ComplaintStatus,
} from '@/contracts';
import { router } from 'expo-router';
import { MessageSquareWarning } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BackButton } from '@/components/ui/back-button';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { FilterChips } from '@/components/ui/filter-chips';
import { PagedList } from '@/components/ui/paged-list';
import { Text } from '@/components/ui/text';
import { formatDateTime } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';

import { COMPLAINT_HINTS } from '../complaints';
import { useComplaints } from '../hooks';

const TONES: Record<ComplaintStatus, 'success' | 'action' | 'danger' | 'neutral'> = {
  OPEN: 'danger',
  IN_REVIEW: 'action',
  RESOLVED: 'success',
  REJECTED: 'neutral',
};

/** "আমার অভিযোগ": the ones the caller made, newest first. */
export function ComplaintListView() {
  const [status, setStatus] = useState<ComplaintStatus | undefined>(undefined);
  const list = useComplaints(status);
  return (
    <PagedList
      list={list}
      loadingLabel="অভিযোগ আনা হচ্ছে"
      renderItem={(complaint) => <ComplaintCard complaint={complaint} />}
      header={
        <>
          <BackButton fallback="/" />
          <Text variant="title" accessibilityRole="header">
            আমার অভিযোগ
          </Text>
          <Button
            title="অভিযোগ করুন"
            variant="action"
            fullWidth
            onPress={() => router.push('/complaints/new')}
          />
          <FilterChips
            values={COMPLAINT_STATUSES}
            labels={COMPLAINT_STATUS_LABELS}
            value={status}
            onChange={setStatus}
          />
        </>
      }
      empty={
        <EmptyState
          icon={MessageSquareWarning}
          title={status ? 'এই অবস্থায় কোনো অভিযোগ নেই' : 'আপনি কোনো অভিযোগ করেননি'}
          description={status ? undefined : 'কাজ, টাকা বা অন্য কিছু নিয়ে সমস্যা হলে আমাদের জানান।'}
        />
      }
    />
  );
}

/** Everything about one complaint: the api has no route for a single one. */
function ComplaintCard({ complaint }: { complaint: Complaint }) {
  const { booking, against, status, resolution, resolvedAt } = complaint;
  const hint = COMPLAINT_HINTS[status];
  return (
    <Card>
      <View style={styles.head}>
        <Text variant="caption" color="textMuted" style={styles.flex}>
          {formatDateTime(complaint.createdAt)}
        </Text>
        <Badge label={COMPLAINT_STATUS_LABELS[status]} tone={TONES[status]} />
      </View>
      <Text>{complaint.description}</Text>
      {against?.name ? (
        <Text variant="label" color="textMuted">
          যাঁর বিরুদ্ধে: {against.name}
        </Text>
      ) : null}
      {hint ? (
        <Text variant="label" color="textMuted">
          {hint}
        </Text>
      ) : null}
      {resolution ? (
        <View style={styles.resolution}>
          <Text variant="label" weight="semibold">
            সিদ্ধান্ত
          </Text>
          <Text>{resolution}</Text>
          {resolvedAt ? (
            <Text variant="caption" color="textMuted">
              {formatDateTime(resolvedAt)}
            </Text>
          ) : null}
        </View>
      ) : null}
      {booking ? (
        <Button
          title={`বুকিং ${booking.bookingNo} দেখুন`}
          variant="ghost"
          onPress={() => router.push({ pathname: '/booking/[id]', params: { id: booking.id } })}
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  resolution: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.muted,
  },
});
