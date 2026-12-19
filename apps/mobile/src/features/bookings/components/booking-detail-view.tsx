import {
  BOOKING_ACTION_LABELS,
  BOOKING_MEDIA_KINDS,
  BOOKING_MEDIA_KIND_LABELS,
  BOOKING_STATUS_LABELS,
  ROLE_LABELS,
  formatPhoneLocal,
  formatTaka,
  isStaff,
  type Booking,
  type BookingAction,
  type BookingStatus,
  type BookingWorker,
  type Role,
} from '@/contracts';
import { Image } from 'expo-image';
import { Phone } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FormError } from '@/components/form/form-error';
import { Avatar } from '@/components/ui/avatar';
import { BackButton } from '@/components/ui/back-button';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { STATUS_HINTS as ADMIN_STATUS_HINTS } from '@/features/admin-bookings/actions';
import { AdminBookingActionBar } from '@/features/admin-bookings/components/admin-booking-actions';
import { toApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/format';
import { useSession } from '@/lib/session';
import { colors, radius, spacing } from '@/theme';
import { images } from '@/theme/images';

import { hiddenPhoneText } from '../hidden-phone';
import { useBooking, useBookingAction } from '../hooks';

import { ActionSheet, isSheetAction, type SheetAction } from './action-sheet';
import { DetailRow } from './booking-review';
import { BookingStatusBadge } from './status-badge';

/** What the status means for the person looking at it. */
const STATUS_HINTS: Partial<Record<Role, Record<BookingStatus, string>>> = {
  CUSTOMER: {
    PENDING: 'অ্যাডমিন আপনার কাজের জন্য একজন মিস্ত্রী ঠিক করছেন।',
    ASSIGNED: 'মিস্ত্রী ঠিক হয়েছে। তিনি কাজটা নিলে তার ফোন নম্বর এখানে দেখতে পাবেন।',
    ACCEPTED: 'মিস্ত্রী কাজটা নিয়েছেন, ঠিক করা সময়ে আসবেন। দরকার হলে ফোন করুন।',
    IN_PROGRESS: 'মিস্ত্রী কাজ শুরু করেছেন।',
    COMPLETED: 'মিস্ত্রী কাজ শেষ করেছেন। সব ঠিক থাকলে নিশ্চিত করুন, সমস্যা থাকলে অভিযোগ করুন।',
    CONFIRMED: 'কাজ শেষ, আপনি নিশ্চিত করেছেন। মিস্ত্রী ২৪/৭ ব্যবহারের জন্য ধন্যবাদ।',
    DISPUTED: 'আপনার অভিযোগ অ্যাডমিন দেখছেন। তিনি দুই পক্ষের সাথে কথা বলবেন।',
    CANCELLED: 'বুকিংটা বাতিল হয়েছে।',
  },
  WORKER: {
    PENDING: 'এই কাজ এখন আর আপনার নামে নেই।',
    ASSIGNED:
      'অ্যাডমিন এই কাজ আপনাকে দিয়েছেন। নিতে পারলে গ্রহণ করুন, না পারলে কারণ লিখে প্রত্যাখ্যান করুন।',
    ACCEPTED: 'আপনি কাজটা নিয়েছেন। পৌঁছে কাজের আগের ছবি তুলে কাজ শুরু করুন।',
    IN_PROGRESS: 'কাজ চলছে। শেষ হলে পরের ছবি আর মোট বিল দিয়ে কাজ সম্পন্ন করুন।',
    COMPLETED: 'গ্রাহক নিশ্চিত করার অপেক্ষায়।',
    CONFIRMED: 'গ্রাহক কাজ নিশ্চিত করেছেন।',
    DISPUTED: 'গ্রাহক অভিযোগ করেছেন। অ্যাডমিন আপনার সাথে যোগাযোগ করবেন।',
    CANCELLED: 'বুকিংটা বাতিল হয়েছে।',
  },
  ADMIN: ADMIN_STATUS_HINTS,
};

/** A picture above the hint where it helps: the booking went in, the photo steps, the work is done. */
const STATUS_PICTURES: Partial<Record<Role, Partial<Record<BookingStatus, number>>>> = {
  CUSTOMER: {
    PENDING: images.status.bookingSuccess,
    COMPLETED: images.status.workComplete,
    CONFIRMED: images.status.ratingThanks,
  },
  WORKER: {
    ACCEPTED: images.guides.beforeAfterPhoto,
    IN_PROGRESS: images.guides.beforeAfterPhoto,
    CONFIRMED: images.status.workComplete,
  },
};

/** The main step of each action goes first and in orange; the way out is a plain button. */
const PRIMARY_ACTIONS: readonly BookingAction[] = ['ACCEPT', 'START', 'COMPLETE', 'CONFIRM'];

/** One booking: where it stands, who is coming, the details, photos and history. */
export function BookingDetailView({ id }: { id: string }) {
  const booking = useBooking(id);
  const { role } = useSession();
  const [sheet, setSheet] = useState<SheetAction | null>(null);
  const accept = useBookingAction(id, 'ACCEPT');
  const [acceptError, setAcceptError] = useState<string | null>(null);
  const fallback = role === 'WORKER' ? '/jobs' : isStaff(role) ? '/admin-bookings' : '/bookings';

  if (booking.isPending) {
    return (
      <Screen scroll={false}>
        <BackButton fallback={fallback} />
        <ActivityIndicator style={styles.loading} size="large" color={colors.primary} />
      </Screen>
    );
  }
  if (booking.isError) {
    const error = toApiError(booking.error);
    const notFound = error.status === 404;
    return (
      <Screen scroll={false}>
        <BackButton fallback={fallback} />
        <ErrorState
          message={notFound ? 'এই বুকিং পাওয়া যায়নি।' : error.message}
          onRetry={notFound ? undefined : () => void booking.refetch()}
          retrying={booking.isRefetching}
        />
      </Screen>
    );
  }

  const data = booking.data;
  // Admin-only actions never reach a customer or worker; keep only what this screen can do.
  // The admin has a bar of their own.
  const actions = (isStaff(role) ? [] : data.actions)
    .filter((action) => action === 'ACCEPT' || isSheetAction(action))
    .sort((a, b) => Number(PRIMARY_ACTIONS.includes(b)) - Number(PRIMARY_ACTIONS.includes(a)));

  return (
    <View style={styles.fill}>
      <Screen onRefresh={() => void booking.refetch()} refreshing={booking.isRefetching}>
        <BackButton fallback={fallback} />
        <View style={styles.titleRow}>
          <Text variant="title" style={styles.flex}>
            {data.skill.nameBn}
          </Text>
          <BookingStatusBadge status={data.status} />
        </View>
        <Text variant="caption" color="textMuted">
          বুকিং নম্বর {data.bookingNo}
        </Text>

        <StatusCard booking={data} role={role} />
        {isStaff(role) ? (
          <>
            <PersonCard
              title="গ্রাহক"
              name={data.customer.name}
              phone={data.customer.phone}
              hiddenPhone=""
            />
            <WorkerCard booking={data} />
          </>
        ) : role === 'WORKER' ? (
          <PersonCard
            title="গ্রাহক"
            name={data.customer.name}
            phone={data.customer.phone}
            hiddenPhone={hiddenPhoneText(data.status, 'WORKER')}
          />
        ) : (
          <WorkerCard booking={data} />
        )}
        <Card>
          <Text variant="heading">কাজের তথ্য</Text>
          <DetailRow label="কখন" value={formatDateTime(data.scheduledAt)} />
          <DetailRow label="এলাকা" value={data.area.nameBn} />
          <DetailRow label="ঠিকানা" value={data.address} />
          <DetailRow label="কাজের বিবরণ" value={data.description} />
          {data.requestedWorker && role !== 'WORKER' ? (
            <DetailRow
              label="যে মিস্ত্রীকে চেয়েছিলেন"
              value={data.requestedWorker.name ?? data.requestedWorker.workerCode ?? '—'}
            />
          ) : null}
        </Card>
        <Photos booking={data} />
        <Timeline booking={data} />
      </Screen>

      {isStaff(role) ? <AdminBookingActionBar booking={data} /> : null}
      {actions.length > 0 ? (
        <SafeAreaView edges={['bottom']} style={styles.actionBar}>
          <FormError message={acceptError} />
          <View style={styles.actionRow}>
            {actions.map((action) => (
              <View key={action} style={styles.flex}>
                <Button
                  title={BOOKING_ACTION_LABELS[action]}
                  variant={PRIMARY_ACTIONS.includes(action) ? 'action' : 'outline'}
                  fullWidth
                  loading={action === 'ACCEPT' && accept.isPending}
                  disabled={accept.isPending && action !== 'ACCEPT'}
                  onPress={() => {
                    if (isSheetAction(action)) {
                      setSheet(action);
                      return;
                    }
                    setAcceptError(null);
                    accept.mutate(
                      {},
                      {
                        onError: (error) => {
                          setAcceptError(toApiError(error).message);
                          void booking.refetch();
                        },
                      },
                    );
                  }}
                />
              </View>
            ))}
          </View>
        </SafeAreaView>
      ) : null}
      {sheet ? <ActionSheet booking={data} action={sheet} onClose={() => setSheet(null)} /> : null}
    </View>
  );
}

function StatusCard({ booking, role }: { booking: Booking; role: Role | null }) {
  const hint = role ? STATUS_HINTS[role]?.[booking.status] : undefined;
  const picture = role ? STATUS_PICTURES[role]?.[booking.status] : undefined;
  if (!hint && booking.finalAmount === null) return null;
  return (
    <Card style={booking.status === 'COMPLETED' ? styles.highlight : undefined}>
      {picture ? (
        <Image
          source={picture}
          style={styles.statusPicture}
          contentFit="contain"
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
      ) : null}
      {hint ? <Text>{hint}</Text> : null}
      {booking.finalAmount !== null ? (
        <View style={styles.bill}>
          <Text color="textMuted">মোট বিল</Text>
          <Text variant="title" color="primary">
            {formatTaka(booking.finalAmount)}
          </Text>
        </View>
      ) : null}
      {booking.cancelledReason ? (
        <Text color="textMuted">কারণ: {booking.cancelledReason}</Text>
      ) : null}
    </Card>
  );
}

function WorkerCard({ booking }: { booking: Booking }) {
  const worker: BookingWorker | null = booking.worker;
  if (!worker) {
    return (
      <Card>
        <Text variant="heading">মিস্ত্রী</Text>
        <Text color="textMuted">এখনো ঠিক হয়নি।</Text>
      </Card>
    );
  }
  return (
    <PersonCard
      title="মিস্ত্রী"
      name={worker.name}
      code={worker.workerCode}
      avatarUrl={worker.avatarUrl}
      phone={worker.phone}
      hiddenPhone={hiddenPhoneText(booking.status, 'CUSTOMER')}
    />
  );
}

function PersonCard({
  title,
  name,
  code,
  avatarUrl = null,
  phone,
  hiddenPhone,
}: {
  title: string;
  name: string | null;
  code?: string | null;
  avatarUrl?: string | null;
  phone: string | null;
  hiddenPhone: string;
}) {
  return (
    <Card>
      <Text variant="heading">{title}</Text>
      <View style={styles.person}>
        <Avatar uri={avatarUrl} name={name ?? title} size={48} />
        <View style={styles.flex}>
          <Text variant="label" weight="semibold">
            {name ?? '—'}
          </Text>
          {code ? (
            <Text variant="caption" color="textMuted">
              {code}
            </Text>
          ) : null}
          {phone ? (
            <Text variant="caption" color="textMuted">
              {formatPhoneLocal(phone)}
            </Text>
          ) : null}
        </View>
        {phone ? (
          <Button
            title="ফোন করুন"
            variant="outline"
            icon={<Phone size={16} color={colors.text} />}
            onPress={() => void Linking.openURL(`tel:${phone}`)}
          />
        ) : null}
      </View>
      {phone ? null : (
        <Text variant="caption" color="textMuted">
          {hiddenPhone}
        </Text>
      )}
    </Card>
  );
}

function Photos({ booking }: { booking: Booking }) {
  if (booking.media.length === 0) return null;
  return (
    <Card>
      {BOOKING_MEDIA_KINDS.map((kind) => {
        const items = booking.media.filter((item) => item.kind === kind);
        if (items.length === 0) return null;
        return (
          <View key={kind} style={styles.group}>
            <Text variant="heading">{BOOKING_MEDIA_KIND_LABELS[kind]}</Text>
            <View style={styles.gallery}>
              {items.map((item) => (
                <Image
                  key={item.id}
                  source={{ uri: item.url }}
                  style={styles.photo}
                  contentFit="cover"
                  accessibilityLabel={BOOKING_MEDIA_KIND_LABELS[kind]}
                />
              ))}
            </View>
          </View>
        );
      })}
    </Card>
  );
}

function Timeline({ booking }: { booking: Booking }) {
  return (
    <Card>
      <Text variant="heading">ইতিহাস</Text>
      {booking.timeline.map((entry, i) => (
        <View key={`${entry.toStatus}-${entry.createdAt}-${i}`} style={styles.entry}>
          <View style={[styles.dot, i === booking.timeline.length - 1 && styles.dotNow]} />
          <View style={styles.flex}>
            <Text variant="label" weight="semibold">
              {entry.fromStatus === entry.toStatus
                ? 'তথ্য বদল'
                : BOOKING_STATUS_LABELS[entry.toStatus]}
            </Text>
            <Text variant="caption" color="textMuted">
              {formatDateTime(entry.createdAt)}
              {entry.changedBy
                ? ` · ${isStaff(entry.changedBy.role) ? ROLE_LABELS[entry.changedBy.role] : (entry.changedBy.name ?? ROLE_LABELS[entry.changedBy.role])}`
                : ''}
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
  statusPicture: { width: 132, height: 132, alignSelf: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  highlight: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  bill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  group: { gap: spacing.sm },
  gallery: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  photo: { width: '31%', aspectRatio: 1, borderRadius: radius.md, backgroundColor: colors.muted },
  entry: { flexDirection: 'row', gap: spacing.sm },
  dot: {
    width: 10,
    height: 10,
    marginTop: 6,
    borderRadius: radius.full,
    backgroundColor: colors.border,
  },
  dotNow: { backgroundColor: colors.primary },
  actionRow: { flexDirection: 'row', gap: spacing.sm },
  actionBar: {
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.card,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
