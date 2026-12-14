/**
 * Expo push on this phone: asking permission, the push token, and reading a tapped message.
 *
 * Push needs an EAS project id (app.json → extra.eas.projectId, written by `eas init`) and a
 * development or release build. Without them, in Expo Go, on the web and while mocking, nothing
 * here does anything: the app then only polls (decision 0003).
 */
import {
  notificationDataSchema,
  notificationTypeSchema,
  type Notification,
  type NotificationType,
} from '@/contracts';
import axios from 'axios';
import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import type { NotificationResponse } from 'expo-notifications';
import { Platform } from 'react-native';

import { API_BASE_URL, API_MOCKING } from '@/lib/api-client';
import { colors } from '@/theme';

import { notificationsApi } from './api';

/** Also the plugin's `defaultChannel` in app.json: the api does not name a channel. */
const CHANNEL_ID = 'default';

const easProjectId = (): string | undefined =>
  Constants.easConfig?.projectId ??
  (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;

export const isPushAvailable = (): boolean =>
  Platform.OS !== 'web' && !API_MOCKING && !isRunningInExpoGo() && easProjectId() !== undefined;

/** Loaded only where push works: in Expo Go the package complains as soon as it is imported. */
export const loadNotifications = () => import('expo-notifications');

/** The token the api knows for this phone, kept to take it back at sign-out. */
let registeredToken: string | null = null;

/** Best effort: without permission or network the app still shows everything in its own list. */
export async function registerForPush(): Promise<void> {
  if (!isPushAvailable() || !Device.isDevice) return;
  try {
    const Notifications = await loadNotifications();
    if (Platform.OS === 'android') {
      // Before asking: Android 13 shows no permission question until there is a channel.
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'বুকিং, অর্ডার ও অন্যান্য খবর',
        importance: Notifications.AndroidImportance.HIGH,
        lightColor: colors.primary,
      });
    }
    const current = await Notifications.getPermissionsAsync();
    const { granted } =
      current.granted || !current.canAskAgain
        ? current
        : await Notifications.requestPermissionsAsync();
    if (!granted) return;
    const { data: token } = await Notifications.getExpoPushTokenAsync({
      projectId: easProjectId(),
    });
    await notificationsApi.registerPushToken({
      token,
      platform: Platform.OS === 'ios' ? 'IOS' : 'ANDROID',
    });
    registeredToken = token;
  } catch {
    // Tried again the next time the app starts.
  }
}

/**
 * Sign-out: the next person on this phone must not get this one's messages. Sent with the access
 * token of the session that is ending, because the app's client has already forgotten it.
 */
export async function unregisterPush(accessToken: string | undefined): Promise<void> {
  const token = registeredToken;
  registeredToken = null;
  if (!token || !accessToken) return;
  try {
    await axios.delete(`${API_BASE_URL}/push-tokens/${encodeURIComponent(token)}`, {
      headers: { Authorization: `Bearer ${accessToken}`, 'x-client': 'mobile' },
      timeout: 10_000,
    });
  } catch {
    // Offline: the token moves to whoever signs in next on this phone.
  }
}

export interface TappedPush extends Pick<Notification, 'data'> {
  type: NotificationType;
  id: string | null;
}

/** What `pushData()` of the contract put into the message, or null when it is not ours. */
export function readTap(response: NotificationResponse): TappedPush | null {
  const payload = response.notification.request.content.data ?? {};
  const type = notificationTypeSchema.safeParse(payload.type);
  if (!type.success) return null;
  const data = notificationDataSchema.safeParse(payload);
  const id = payload.notificationId;
  return {
    type: type.data,
    data: data.success ? data.data : null,
    id: typeof id === 'string' ? id : null,
  };
}
