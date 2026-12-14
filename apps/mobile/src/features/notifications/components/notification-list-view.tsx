import { toBanglaDigits, type Notification } from '@/contracts';
import { Bell, CheckCheck } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { FormError } from '@/components/form/form-error';
import { BackButton } from '@/components/ui/back-button';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { PagedList } from '@/components/ui/paged-list';
import { Text } from '@/components/ui/text';
import { toApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/format';
import { colors, MIN_TOUCH_SIZE, radius, spacing } from '@/theme';

import { useMarkAllRead, useNotifications, useOpenNotification, useUnreadCount } from '../hooks';
import { notificationTarget, openTarget } from '../notifications';

/** The caller's notifications, newest first; the unread ones stand out. */
export function NotificationListView() {
  const list = useNotifications();
  const { mutate: markRead } = useOpenNotification();
  const open = (notification: Notification) => {
    if (notification.readAt === null) markRead(notification.id);
    // One that leads nowhere stays here and is only marked as read.
    const target = notificationTarget(notification);
    if (target) openTarget(target);
  };
  return (
    <PagedList
      list={list}
      loadingLabel="নোটিফিকেশন আনা হচ্ছে"
      renderItem={(notification) => (
        <NotificationCard notification={notification} onPress={() => open(notification)} />
      )}
      header={
        <>
          <BackButton fallback="/" />
          <Text variant="title" accessibilityRole="header">
            নোটিফিকেশন
          </Text>
          <UnreadBar />
        </>
      }
      empty={
        <EmptyState
          icon={Bell}
          title="কোনো নোটিফিকেশন নেই"
          description="আপনার বুকিং, অর্ডার বা অভিযোগের খবর এখানে আসবে।"
        />
      }
    />
  );
}

function UnreadBar() {
  const unread = useUnreadCount().data ?? 0;
  const markAll = useMarkAllRead();
  if (unread === 0 && !markAll.isError) return null;
  return (
    <>
      <View style={styles.bar}>
        <Text color="textMuted" style={styles.flex} accessibilityLiveRegion="polite">
          {toBanglaDigits(unread)}টি নতুন
        </Text>
        <Button
          title="সব পড়া হয়েছে"
          variant="outline"
          icon={<CheckCheck size={18} color={colors.text} />}
          loading={markAll.isPending}
          onPress={() => markAll.mutate()}
        />
      </View>
      <FormError message={markAll.error ? toApiError(markAll.error).message : null} />
    </>
  );
}

function NotificationCard({
  notification,
  onPress,
}: {
  notification: Notification;
  onPress: () => void;
}) {
  const unread = notification.readAt === null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${unread ? 'নতুন: ' : ''}${notification.title}। ${notification.body}`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, unread && styles.unread, pressed && styles.pressed]}
    >
      <View style={[styles.dot, unread && styles.dotOn]} />
      <View style={styles.flex}>
        <Text weight={unread ? 'semibold' : undefined}>{notification.title}</Text>
        <Text variant="label">{notification.body}</Text>
        <Text variant="caption" color="textMuted">
          {formatDateTime(notification.createdAt)}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: {
    minHeight: MIN_TOUCH_SIZE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  card: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  unread: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  pressed: { opacity: 0.85 },
  dot: { width: 8, height: 8, marginTop: 8, borderRadius: radius.full },
  dotOn: { backgroundColor: colors.primary },
});
