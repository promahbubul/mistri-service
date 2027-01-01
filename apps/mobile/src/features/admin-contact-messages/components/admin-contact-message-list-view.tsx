import {
  CONTACT_MESSAGE_STATUSES,
  CONTACT_MESSAGE_STATUS_LABELS,
  CONTACT_TOPICS,
  CONTACT_TOPIC_LABELS,
  formatPhoneLocal,
  type ContactMessage,
  type ContactMessageStatus,
  type ContactTopic,
} from '@/contracts';
import { router, useLocalSearchParams } from 'expo-router';
import { Inbox, Phone } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { AdminFilterSheet, AdminList, AdminRow } from '@/components/admin-list';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { OptionRow, SheetSection } from '@/components/ui/filter-controls';
import { Text } from '@/components/ui/text';
import { toApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/format';
import { colors, spacing } from '@/theme';

import { CONTACT_MOVES } from '../actions';
import { useAdminContactMessages, useSetContactMessageStatus } from '../hooks';

const TONES = {
  NEW: 'danger',
  READ: 'action',
  DONE: 'success',
} as const satisfies Record<ContactMessageStatus, string>;

const isStatus = (value: string | undefined): value is ContactMessageStatus =>
  CONTACT_MESSAGE_STATUSES.some((status) => status === value);
const isTopic = (value: string | undefined): value is ContactTopic =>
  CONTACT_TOPICS.some((topic) => topic === value);

/** Messages from the website's contact form, newest first; the filters live in the address. */
export function AdminContactMessageListView() {
  const params = useLocalSearchParams<{ status?: string; topic?: string }>();
  const status = isStatus(params.status) ? params.status : undefined;
  const topic = isTopic(params.topic) ? params.topic : undefined;
  const [sheetOpen, setSheetOpen] = useState(false);
  const list = useAdminContactMessages({ status, topic });
  const count = Number(status !== undefined) + Number(topic !== undefined);
  const clear = () => router.setParams({ status: undefined, topic: undefined });
  const summary = [
    status ? CONTACT_MESSAGE_STATUS_LABELS[status] : null,
    topic ? CONTACT_TOPIC_LABELS[topic] : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <AdminList
      title="যোগাযোগের বার্তা"
      back="/admin-more"
      list={list}
      keyOf={(message) => message.id}
      renderItem={(message) => <MessageRow message={message} />}
      filter={{ count, onOpen: () => setSheetOpen(true) }}
      summary={summary || undefined}
      onClear={clear}
      filtered={count > 0}
      empty={{
        icon: Inbox,
        title: 'কোনো বার্তা নেই',
        description: 'ওয়েবসাইটের যোগাযোগ ফর্ম থেকে কেউ লিখলে এখানে দেখা যাবে।',
      }}
      overlay={
        <AdminFilterSheet
          visible={sheetOpen}
          onClose={() => setSheetOpen(false)}
          onReset={clear}
          active={count > 0}
        >
          <SheetSection title="অবস্থা">
            <OptionRow
              label="সব"
              selected={status === undefined}
              onPress={() => router.setParams({ status: undefined })}
            />
            {CONTACT_MESSAGE_STATUSES.map((value) => (
              <OptionRow
                key={value}
                label={CONTACT_MESSAGE_STATUS_LABELS[value]}
                selected={status === value}
                onPress={() => router.setParams({ status: value })}
              />
            ))}
          </SheetSection>
          <SheetSection title="বিষয়">
            <OptionRow
              label="সব বিষয়"
              selected={topic === undefined}
              onPress={() => router.setParams({ topic: undefined })}
            />
            {CONTACT_TOPICS.map((value) => (
              <OptionRow
                key={value}
                label={CONTACT_TOPIC_LABELS[value]}
                selected={topic === value}
                onPress={() => router.setParams({ topic: value })}
              />
            ))}
          </SheetSection>
        </AdminFilterSheet>
      }
    />
  );
}

function MessageRow({ message }: { message: ContactMessage }) {
  const setStatus = useSetContactMessageStatus();
  const [error, setError] = useState<string | null>(null);
  const label = CONTACT_MESSAGE_STATUS_LABELS[message.status];

  return (
    <AdminRow accessibilityLabel={`যোগাযোগের বার্তা, ${message.name}, ${label}`}>
      <View style={styles.top}>
        <Text variant="caption" color="textMuted" style={styles.flex}>
          {formatDateTime(message.createdAt)}
        </Text>
        <Badge label={label} tone={TONES[message.status]} />
      </View>
      <Text variant="label" color="primary">
        {CONTACT_TOPIC_LABELS[message.topic]}
      </Text>
      <Text>{message.message}</Text>
      <View style={styles.sender}>
        <View style={styles.flex}>
          <Text variant="label">{message.name}</Text>
          <Text variant="caption" color="textMuted">
            {`${formatPhoneLocal(message.phone)} · ${message.area}`}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${message.name}-কে ফোন করুন`}
          hitSlop={8}
          onPress={() => void Linking.openURL(`tel:${message.phone}`)}
          style={styles.call}
        >
          <Phone size={18} color={colors.primary} />
        </Pressable>
      </View>
      {message.handledBy && message.status === 'DONE' ? (
        <Text variant="caption" color="textMuted">
          {`সমাধান করেছেন: ${message.handledBy.name ?? ''}`}
        </Text>
      ) : null}
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : null}
      <View style={styles.actions}>
        {CONTACT_MOVES[message.status].map((move) => (
          <View key={move.status} style={styles.flex}>
            <Button
              title={move.label}
              variant={move.status === 'DONE' ? 'primary' : 'outline'}
              fullWidth
              loading={setStatus.isPending && setStatus.variables.status === move.status}
              disabled={setStatus.isPending}
              onPress={() => {
                setError(null);
                setStatus.mutate(
                  { id: message.id, status: move.status },
                  { onError: (failure) => setError(toApiError(failure).message) },
                );
              }}
            />
          </View>
        ))}
      </View>
    </AdminRow>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  sender: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  call: { padding: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
});
