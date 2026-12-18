/**
 * A random id for this install, kept in expo-secure-store and sent as X-Device-Id. The API counts
 * sign-ups per device with it (sign-up guard). It goes away when the app is removed, so the API
 * also counts per IP. On the web build it lives in memory only.
 */
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const STORAGE_KEY = 'mistri.device-id';

/** 32 hex characters; an id, not a secret, so Math.random is enough. */
function newId(): string {
  let id = Platform.OS === 'android' ? 'and-' : Platform.OS === 'ios' ? 'ios-' : 'app-';
  for (let i = 0; i < 32; i += 1) id += Math.floor(Math.random() * 16).toString(16);
  return id;
}

let loading: Promise<string | null> | null = null;

async function load(): Promise<string | null> {
  if (Platform.OS === 'web') return newId();
  try {
    const stored = await SecureStore.getItemAsync(STORAGE_KEY);
    if (stored) return stored;
    const created = newId();
    await SecureStore.setItemAsync(STORAGE_KEY, created);
    return created;
  } catch {
    return null;
  }
}

/** Read once per app start, then from memory. Null when the store cannot be used. */
export function deviceId(): Promise<string | null> {
  loading ??= load();
  return loading;
}
