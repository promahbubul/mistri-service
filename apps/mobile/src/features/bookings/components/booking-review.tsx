import { Image } from 'expo-image';
import { useWatch } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { useAreas, useSkills, useWorkerProfile } from '@/features/worker-search/hooks';
import { formatDateTime } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';

import { dhakaToUtc } from '../schedule';
import type { BookingControl } from '../schemas';

export function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text variant="caption" color="textMuted">
        {label}
      </Text>
      <Text>{value}</Text>
    </View>
  );
}

/** Everything the customer filled in, on one screen before it is sent. */
export function BookingReview({
  control,
  onEdit,
}: {
  control: BookingControl;
  onEdit: () => void;
}) {
  const values = useWatch({ control });
  const skills = useSkills();
  const areas = useAreas();
  const skill = skills.data?.find((s) => s.id === values.skillId);
  const area = areas.data?.find((a) => a.id === values.areaId);
  const at = values.day && values.time ? dhakaToUtc(values.day, values.time) : '';

  return (
    <>
      <Card>
        <View style={styles.head}>
          <Text variant="heading" style={styles.flex}>
            আপনার বুকিং
          </Text>
          <Button title="বদলান" variant="ghost" onPress={onEdit} accessibilityLabel="বুকিং বদলান" />
        </View>
        <DetailRow label="কাজ" value={skill?.nameBn ?? '—'} />
        <DetailRow label="কখন" value={at ? formatDateTime(at) : '—'} />
        <DetailRow label="এলাকা" value={area?.nameBn ?? '—'} />
        <DetailRow label="ঠিকানা" value={values.address?.trim() || '—'} />
        <DetailRow label="কাজের বিবরণ" value={values.description?.trim() || '—'} />
        {values.requestedWorkerId ? <RequestedRow workerId={values.requestedWorkerId} /> : null}
        {values.photos && values.photos.length > 0 ? (
          <View style={styles.photos}>
            {values.photos.map((photo, i) =>
              photo.uri ? (
                <Image
                  key={photo.key ?? i}
                  source={{ uri: photo.uri }}
                  style={styles.photo}
                  contentFit="cover"
                  accessibilityLabel="সমস্যার ছবি"
                />
              ) : null,
            )}
          </View>
        ) : null}
      </Card>
      <Text variant="caption" color="textMuted">
        বুকিং দেওয়ার পর অ্যাডমিন একজন যাচাই করা মিস্ত্রী ঠিক করবেন। মিস্ত্রী কাজটা নিলে আপনি তার ফোন নম্বর
        দেখতে পাবেন। কাজ শেষে মিস্ত্রী বিল জানাবেন, টাকা সরাসরি মিস্ত্রীকে দেবেন।
      </Text>
    </>
  );
}

function RequestedRow({ workerId }: { workerId: string }) {
  const worker = useWorkerProfile(workerId);
  return <DetailRow label="যে মিস্ত্রীকে চেয়েছেন" value={worker.data?.name ?? '…'} />;
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  row: { gap: 2 },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  photo: { width: 72, height: 72, borderRadius: radius.sm, backgroundColor: colors.muted },
});
