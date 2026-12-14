import { useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { notificationQueryKeys, useOpenNotification } from '../hooks';
import { notificationTarget, openTarget, type Target } from '../notifications';
import {
  isPushAvailable,
  loadNotifications,
  readTap,
  registerForPush,
  type TappedPush,
} from '../push';

/** Mounted while someone is signed in: registers the phone and opens what a tapped push is about. */
export function PushListener({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const { mutate: markRead } = useOpenNotification();
  const [tapped, setTapped] = useState<TappedPush | null>(null);
  const opened = useRef<TappedPush | null>(null);
  // "/" only sends the user on to their home tab; opening something before that would be undone.
  const started = usePathname() !== '/';

  useEffect(() => {
    void registerForPush();
  }, [userId]);

  useEffect(() => {
    if (!isPushAvailable()) return;
    let stop = () => undefined as void;
    let stopped = false;
    void loadNotifications()
      .then((Notifications) => {
        if (stopped) return;
        Notifications.setNotificationHandler({
          handleNotification: () =>
            Promise.resolve({
              shouldShowBanner: true,
              shouldShowList: true,
              shouldPlaySound: true,
              shouldSetBadge: false,
            }),
        });
        const take = (push: TappedPush | null) => {
          // Forgotten at once, or the next start would open it again.
          Notifications.clearLastNotificationResponse();
          if (push) setTapped(push);
        };
        const received = Notifications.addNotificationReceivedListener(
          () => void queryClient.invalidateQueries({ queryKey: notificationQueryKeys.all }),
        );
        const response = Notifications.addNotificationResponseReceivedListener((r) =>
          take(readTap(r)),
        );
        stop = () => {
          received.remove();
          response.remove();
        };
        // The tap that started the app came before the listener.
        const first = Notifications.getLastNotificationResponse();
        if (first) take(readTap(first));
      })
      .catch(() => undefined);
    return () => {
      stopped = true;
      stop();
    };
  }, [queryClient]);

  useEffect(() => {
    if (!tapped || !started || opened.current === tapped) return;
    opened.current = tapped;
    const target: Target = notificationTarget(tapped) ?? { href: '/notifications' };
    if (tapped.id) markRead(tapped.id);
    openTarget(target);
  }, [tapped, started, markRead]);

  return null;
}
