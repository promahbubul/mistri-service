import {
  WORKER_STATUSES,
  WORKER_STATUS_LABELS,
  formatPhoneLocal,
  type AdminWorker,
  type WorkerStatus,
} from '@/contracts';
import { router, useLocalSearchParams } from 'expo-router';
import { HardHat } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AdminFilterSheet, AdminList, AdminRow } from '@/components/admin-list';
import { Avatar } from '@/components/ui/avatar';
import { OptionRow, SheetSection } from '@/components/ui/filter-controls';
import { Text } from '@/components/ui/text';
import { personSearchText } from '@/lib/search';
import { spacing } from '@/theme';

import { useAdminWorkers } from '../hooks';

import { WorkerStatusBadge } from './worker-status-badge';

const isStatus = (value: string | undefined): value is WorkerStatus =>
  WORKER_STATUSES.some((status) => status === value);

/** Every worker and application, newest first; the status lives in the address. */
export function AdminWorkerListView() {
  const params = useLocalSearchParams<{ status?: string }>();
  const status = isStatus(params.status) ? params.status : undefined;
  const [q, setQ] = useState<string | undefined>(undefined);
  const [sheetOpen, setSheetOpen] = useState(false);
  const list = useAdminWorkers({ status, q });

  return (
    <AdminList
      title="মিস্ত্রী"
      list={list}
      keyOf={(worker) => worker.id}
      renderItem={(worker) => <WorkerRow worker={worker} />}
      search={{
        value: q,
        onSearch: (typed) => setQ(personSearchText(typed)),
        placeholder: 'নাম, ফোন বা মিস্ত্রী আইডি',
        maxLength: 60,
      }}
      filter={{ count: Number(status !== undefined), onOpen: () => setSheetOpen(true) }}
      summary={status ? WORKER_STATUS_LABELS[status] : undefined}
      onClear={() => {
        router.setParams({ status: undefined });
        setQ(undefined);
      }}
      filtered={status !== undefined || q !== undefined}
      empty={{
        icon: HardHat,
        title: 'এখনো কোনো মিস্ত্রী নেই',
        description: 'কেউ মিস্ত্রী হতে আবেদন করলে এখানে দেখা যাবে।',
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
            {WORKER_STATUSES.map((value) => (
              <OptionRow
                key={value}
                label={WORKER_STATUS_LABELS[value]}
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

function WorkerRow({ worker }: { worker: AdminWorker }) {
  const skills = worker.skills.map((skill) => skill.nameBn).join(', ');
  return (
    <AdminRow
      accessibilityLabel={`${worker.name}, ${WORKER_STATUS_LABELS[worker.status]}`}
      onPress={() => router.push({ pathname: '/admin-worker/[id]', params: { id: worker.id } })}
    >
      <View style={styles.row}>
        <Avatar uri={worker.avatarUrl} name={worker.name} size={44} />
        <View style={styles.text}>
          <Text variant="label" weight="semibold">
            {worker.name || 'নাম দেওয়া নেই'}
          </Text>
          <Text variant="caption" color="textMuted">
            {[worker.workerCode, formatPhoneLocal(worker.phone)].filter(Boolean).join(' · ')}
          </Text>
          {skills ? (
            <Text variant="caption" color="textMuted" numberOfLines={1}>
              {skills}
            </Text>
          ) : null}
        </View>
        <WorkerStatusBadge status={worker.status} />
      </View>
    </AdminRow>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  text: { flex: 1, gap: 2 },
});
