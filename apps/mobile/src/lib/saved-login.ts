/**
 * "পাসওয়ার্ড সেভ রাখুন" on the login screen: the phone and password the user chose to keep, so the
 * form is filled next time. On a phone they sit in expo-secure-store (Keychain / Keystore,
 * encrypted). The web build is for testing only and keeps them in localStorage.
 */
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export interface SavedLogin {
  phone: string;
  password: string;
}

const KEY = 'mistri.saved-login';
const isWeb = Platform.OS === 'web';

function isSavedLogin(value: unknown): value is SavedLogin {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as SavedLogin).phone === 'string' &&
    typeof (value as SavedLogin).password === 'string'
  );
}

export const savedLogin = {
  /** null when nothing is saved or it cannot be read. */
  load: async (): Promise<SavedLogin | null> => {
    try {
      const raw = isWeb
        ? (globalThis.localStorage?.getItem(KEY) ?? null)
        : await SecureStore.getItemAsync(KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : null;
      return isSavedLogin(parsed) ? parsed : null;
    } catch {
      return null;
    }
  },
  save: async (login: SavedLogin): Promise<void> => {
    const raw = JSON.stringify(login);
    if (isWeb) globalThis.localStorage?.setItem(KEY, raw);
    else await SecureStore.setItemAsync(KEY, raw).catch(() => undefined);
  },
  clear: async (): Promise<void> => {
    if (isWeb) globalThis.localStorage?.removeItem(KEY);
    else await SecureStore.deleteItemAsync(KEY).catch(() => undefined);
  },
};
