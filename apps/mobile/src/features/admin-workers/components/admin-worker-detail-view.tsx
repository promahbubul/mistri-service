import {
  formatPhoneLocal,
  toBanglaDigits,
  workerReasonBodySchema,
  type AdminWorker,
  type WorkerCertificateResponse,
  type WorkerNidResponse,
} from '@/contracts';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { EyeOff, GraduationCap, IdCard, Pencil, Phone } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';

import { FormError } from '@/components/form/form-error';
import { TextField } from '@/components/form/text-field';
import { Avatar } from '@/components/ui/avatar';
import { BackButton } from '@/components/ui/back-button';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { ResetPasswordCard } from '@/features/admin-users/components/reset-password-card';
import { DetailRow } from '@/features/bookings/components/booking-review';
import { AvailabilityBadge } from '@/features/worker-search/components/availability-badge';
import { EngineerInfo } from '@/features/worker-search/components/engineer-info';
import { dailyRateText, experienceText, ratingText } from '@/features/worker-search/format';
import { toApiError } from '@/lib/api-error';
import { formatDate, formatDateTime } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';

import {
  ACTION_TEXT,
  adminActions,
  isPositive,
  needsReason,
  type AdminWorkerAction,
} from '../actions';
import { useAdminWorker, useChangeWorkerStatus, useViewCertificate, useViewNid } from '../hooks';

import { WorkerStatusBadge } from './worker-status-badge';

const BACK = '/admin-workers';
const MIN_VISIBLE_MS = 60_000;

/** Everything the admin needs to decide on one worker. */
export function AdminWorkerDetailView({ id }: { id: string }) {
  const query = useAdminWorker(id);

  if (query.isPending) {
    return (
      <Screen scroll={false}>
        <BackButton fallback={BACK} />
        <ActivityIndicator style={styles.loading} size="large" color={colors.primary} />
      </Screen>
    );
  }
  if (query.isError) {
    const error = toApiError(query.error);
    const notFound = error.status === 404 || error.status === 400;
    return (
      <Screen scroll={false}>
        <BackButton fallback={BACK} />
        <ErrorState
          message={notFound ? 'এই মিস্ত্রীকে পাওয়া যায়নি।' : error.message}
          onRetry={notFound ? undefined : () => void query.refetch()}
          retrying={query.isRefetching}
        />
      </Screen>
    );
  }

  const worker = query.data;
  return (
    <Screen onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <BackButton fallback={BACK} />
      <Header worker={worker} />
      <NidCard workerId={worker.id} workerName={worker.name} />
      {worker.engineer ? <CertificateCard workerId={worker.id} /> : null}
      <Details worker={worker} />
      <ResetPasswordCard userId={worker.userId} name={worker.name} phone={worker.phone} />
    </Screen>
  );
}

function Header({ worker }: { worker: AdminWorker }) {
  const [action, setAction] = useState<AdminWorkerAction | null>(null);
  const actions = adminActions(worker.status);
  return (
    <Card>
      <View style={styles.person}>
        <Avatar uri={worker.avatarUrl} name={worker.name} size={64} />
        <View style={styles.flex}>
          <Text variant="title">{worker.name || 'নাম দেওয়া নেই'}</Text>
          <View style={styles.badges}>
            <WorkerStatusBadge status={worker.status} />
            {worker.status === 'APPROVED' ? (
              <AvailabilityBadge availability={worker.availability} />
            ) : null}
          </View>
        </View>
      </View>
      <Button
        title={formatPhoneLocal(worker.phone)}
        variant="outline"
        icon={<Phone size={16} color={colors.text} />}
        onPress={() => void Linking.openURL(`tel:${worker.phone}`)}
      />
      <Button
        title="তথ্য বদলান"
        variant="outline"
        icon={<Pencil size={16} color={colors.text} />}
        onPress={() => router.push({ pathname: '/admin-worker/edit', params: { id: worker.id } })}
      />
      {worker.status === 'REJECTED' && worker.rejectionReason ? (
        <View style={styles.reason}>
          <Text>
            <Text weight="semibold">প্রত্যাখ্যানের কারণ: </Text>
            {worker.rejectionReason}
          </Text>
        </View>
      ) : null}
      {actions.length > 0 ? (
        <View style={styles.actions}>
          {actions.map((value) => (
            <View key={value} style={styles.action}>
              <Button
                title={ACTION_TEXT[value].button}
                variant={isPositive(value) ? 'primary' : 'outline'}
                fullWidth
                onPress={() => setAction(value)}
              />
            </View>
          ))}
        </View>
      ) : null}
      {action ? (
        <StatusSheet worker={worker} action={action} onClose={() => setAction(null)} />
      ) : null}
    </Card>
  );
}

function StatusSheet({
  worker,
  action,
  onClose,
}: {
  worker: AdminWorker;
  action: AdminWorkerAction;
  onClose: () => void;
}) {
  const change = useChangeWorkerStatus();
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string>();
  const [formError, setFormError] = useState<string | null>(null);
  const text = ACTION_TEXT[action];
  const withReason = needsReason(action);

  const send = () => {
    setFormError(null);
    let body: { reason?: string } = {};
    if (withReason) {
      const parsed = workerReasonBodySchema.safeParse({ reason });
      if (!parsed.success) {
        setReasonError(parsed.error.issues[0]?.message);
        return;
      }
      body = parsed.data;
    }
    setReasonError(undefined);
    change.mutate(
      { id: worker.id, action, ...body },
      {
        onSuccess: onClose,
        onError: (error) => {
          const apiError = toApiError(error);
          const fieldError = apiError.fieldErrors().reason;
          if (fieldError) setReasonError(fieldError);
          else setFormError(apiError.message);
        },
      },
    );
  };

  return (
    <BottomSheet
      visible
      title={text.button}
      onClose={onClose}
      footer={
        <View style={styles.flex}>
          <Button
            title={text.confirm}
            variant={isPositive(action) ? 'primary' : 'danger'}
            fullWidth
            loading={change.isPending}
            onPress={send}
          />
        </View>
      }
    >
      <Text color="textMuted">{text.explain}</Text>
      {withReason ? (
        <TextField
          label="কারণ"
          value={reason}
          onChangeText={setReason}
          error={reasonError}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
          maxLength={255}
        />
      ) : null}
      <FormError message={formError} />
    </BottomSheet>
  );
}

/**
 * The NID stays hidden until asked for, because every look is recorded. It goes away again when
 * the image links expire and when the admin leaves the screen.
 */
function NidCard({ workerId, workerName }: { workerId: string; workerName: string }) {
  const view = useViewNid();
  const [nid, setNid] = useState<WorkerNidResponse | null>(null);

  useEffect(() => {
    if (!nid) return;
    // At least a minute, in case this phone's clock is ahead of the server's.
    const left = Math.max(Date.parse(nid.expiresAt) - Date.now(), MIN_VISIBLE_MS);
    const timer = setTimeout(() => setNid(null), left);
    return () => clearTimeout(timer);
  }, [nid]);

  return (
    <Card>
      <View style={styles.title}>
        <IdCard size={20} color={colors.primary} />
        <Text variant="heading">জাতীয় পরিচয়পত্র (NID)</Text>
      </View>
      {nid ? (
        <>
          <View>
            <Text variant="caption" color="textMuted">
              NID নম্বর
            </Text>
            <Text variant="heading" selectable>
              {nid.nidNumber}
            </Text>
          </View>
          <NidImage url={nid.frontUrl} label="সামনের দিক" />
          <NidImage url={nid.backUrl} label="পেছনের দিক" />
          <Text variant="caption" color="textMuted">
            আবেদনে নাম &quot;{workerName}&quot;। কিছুক্ষণ পর NID নিজে থেকে লুকিয়ে যাবে।
          </Text>
          <Button
            title="লুকান"
            variant="outline"
            icon={<EyeOff size={16} color={colors.text} />}
            onPress={() => setNid(null)}
          />
        </>
      ) : (
        <>
          <Text color="textMuted">
            NID ব্যক্তিগত তথ্য। যাচাইয়ের দরকার হলেই দেখুন, প্রতিবার দেখাটা আপনার নামে রেকর্ড হয়।
          </Text>
          <FormError message={view.isError ? toApiError(view.error).message : null} />
          <Button
            title="NID দেখুন"
            variant="outline"
            loading={view.isPending}
            onPress={() =>
              view.mutate(workerId, {
                onSuccess: (data) => {
                  setNid(data);
                  view.reset();
                },
              })
            }
          />
        </>
      )}
    </Card>
  );
}

/** An engineer's degree certificate: hidden until asked for, like the NID (audited). */
function CertificateCard({ workerId }: { workerId: string }) {
  const view = useViewCertificate();
  const [certificate, setCertificate] = useState<WorkerCertificateResponse | null>(null);

  useEffect(() => {
    if (!certificate) return;
    const left = Math.max(Date.parse(certificate.expiresAt) - Date.now(), MIN_VISIBLE_MS);
    const timer = setTimeout(() => setCertificate(null), left);
    return () => clearTimeout(timer);
  }, [certificate]);

  return (
    <Card>
      <View style={styles.title}>
        <GraduationCap size={20} color={colors.primary} />
        <Text variant="heading">ডিগ্রির সার্টিফিকেট</Text>
      </View>
      {certificate ? (
        <>
          <Image
            source={{ uri: certificate.url }}
            style={styles.nidPhoto}
            contentFit="contain"
            accessibilityLabel="ডিগ্রির সার্টিফিকেট"
          />
          <Text variant="caption" color="textMuted">
            কিছুক্ষণ পর নিজে থেকে লুকিয়ে যাবে।
          </Text>
          <Button
            title="লুকান"
            variant="outline"
            icon={<EyeOff size={16} color={colors.text} />}
            onPress={() => setCertificate(null)}
          />
        </>
      ) : (
        <>
          <Text color="textMuted">সার্টিফিকেট ব্যক্তিগত তথ্য। প্রতিবার দেখাটা আপনার নামে রেকর্ড হয়।</Text>
          <FormError message={view.isError ? toApiError(view.error).message : null} />
          <Button
            title="সার্টিফিকেট দেখুন"
            variant="outline"
            loading={view.isPending}
            onPress={() =>
              view.mutate(workerId, {
                onSuccess: (data) => {
                  setCertificate(data);
                  view.reset();
                },
              })
            }
          />
        </>
      )}
    </Card>
  );
}

function NidImage({ url, label }: { url: string; label: string }) {
  return (
    <View style={styles.nidImage}>
      <Text variant="caption" color="textMuted">
        {label}
      </Text>
      <Image
        source={{ uri: url }}
        style={styles.nidPhoto}
        contentFit="contain"
        accessibilityLabel={`NID-এর ${label}`}
      />
    </View>
  );
}

function Details({ worker }: { worker: AdminWorker }) {
  const names = (items: readonly { nameBn: string }[]) =>
    items.map((item) => item.nameBn).join(', ') || 'দেওয়া নেই';
  return (
    <Card>
      <Text variant="heading">আবেদনের তথ্য</Text>
      <DetailRow label="কাজের বিভাগ" value={names(worker.skills)} />
      <DetailRow label="কাজের এলাকা" value={names(worker.areas)} />
      <DetailRow label="অভিজ্ঞতা" value={experienceText(worker.experienceYears)} />
      <DetailRow label="দৈনিক মজুরি" value={dailyRateText(worker.dailyRate) ?? 'আলোচনা সাপেক্ষে'} />
      <DetailRow label="আবেদনের সময়" value={formatDateTime(worker.createdAt)} />
      {worker.workerCode ? <DetailRow label="মিস্ত্রী আইডি" value={worker.workerCode} /> : null}
      {worker.approvedAt ? (
        <>
          <DetailRow label="অনুমোদনের তারিখ" value={formatDate(worker.approvedAt)} />
          <DetailRow
            label="কাজ ও রেটিং"
            value={`${toBanglaDigits(worker.totalJobs)}টি কাজ · রেটিং ${ratingText(worker.avgRating, worker.ratingCount)}`}
          />
        </>
      ) : null}
      {worker.training ? <DetailRow label="প্রশিক্ষণ" value={worker.training} /> : null}
      {worker.bio ? <DetailRow label="পরিচিতি" value={worker.bio} /> : null}
      {worker.contractNote ? (
        <DetailRow label="চুক্তিভিত্তিক কাজ" value={worker.contractNote} />
      ) : null}
      {worker.engineer ? <EngineerInfo engineer={worker.engineer} /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1 },
  flex: { flex: 1 },
  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
  reason: { padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.dangerSoft },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  action: { flexGrow: 1, flexBasis: '45%' },
  title: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  nidImage: { gap: spacing.xs },
  nidPhoto: {
    width: '100%',
    aspectRatio: 8 / 5,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.muted,
  },
});
