import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { PermissionPrompt } from '@/components/ui/permission-prompt';
import { useSession } from '@/lib/session';
import { images } from '@/theme/images';

/** Set once the explanation was shown, whatever the answer, so it never nags. */
const ASKED_KEY = 'mistri.notifications-asked';

const BODY = {
  CUSTOMER: 'মিস্ত্রী ঠিক হলে, কাজ শুরু বা শেষ হলে সাথে সাথে জানিয়ে দেব।',
  WORKER: 'নতুন কাজ এলে, বুকিং বদলালে বা কমিশনের খবর এলে সাথে সাথে জানতে পারবেন।',
  ADMIN: 'নতুন বুকিং, অভিযোগ বা পেমেন্ট এলে সাথে সাথে জানতে পারবেন।',
  MANAGER: 'নতুন বুকিং বা অভিযোগ এলে সাথে সাথে জানতে পারবেন।',
} as const;

/**
 * After the first sign-in on a phone: explains notifications, then lets the phone ask.
 * Not on the web build, and not again once it has been shown.
 */
export function NotificationPrompt() {
  const { role, user } = useSession();
  const [visible, setVisible] = useState(false);
  const ready = role !== null && !user?.mustChangePassword && Platform.OS !== 'web';

  useEffect(() => {
    if (!ready) return;
    let active = true;
    (async () => {
      if ((await SecureStore.getItemAsync(ASKED_KEY)) === '1') return;
      const current = await Notifications.getPermissionsAsync();
      // Already decided in the phone's settings: nothing to explain.
      if (current.granted || !current.canAskAgain) return;
      if (active) setVisible(true);
    })().catch(() => undefined);
    return () => {
      active = false;
    };
  }, [ready]);

  const finish = (allow: boolean) => {
    setVisible(false);
    SecureStore.setItemAsync(ASKED_KEY, '1').catch(() => undefined);
    if (allow) Notifications.requestPermissionsAsync().catch(() => undefined);
  };

  if (!role) return null;
  return (
    <PermissionPrompt
      visible={visible}
      image={images.system.permissionNotifications}
      title="নোটিফিকেশন চালু করুন"
      body={BODY[role]}
      confirmLabel="চালু করুন"
      onConfirm={() => finish(true)}
      onCancel={() => finish(false)}
    />
  );
}
