/**
 * Whether this phone has seen the welcome slides. Saved in expo-secure-store so they show once,
 * not on every start. The web build has no secure storage: they show once per page load.
 */
import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

const STORAGE_KEY = 'mistri.onboarding-seen';
const persistent = Platform.OS !== 'web';

let seen: boolean | null = persistent ? null : false;

async function load(): Promise<boolean> {
  if (seen !== null) return seen;
  try {
    seen = (await SecureStore.getItemAsync(STORAGE_KEY)) === '1';
  } catch {
    // Unreadable storage: show the slides rather than block the app.
    seen = false;
  }
  return seen;
}

/** null while reading the saved flag. */
export function useOnboardingSeen(): boolean | null {
  const [value, setValue] = useState<boolean | null>(seen);
  useEffect(() => {
    let active = true;
    void load().then((result) => {
      if (active) setValue(result);
    });
    return () => {
      active = false;
    };
  }, []);
  return value;
}

export function markOnboardingSeen(): void {
  seen = true;
  if (persistent) SecureStore.setItemAsync(STORAGE_KEY, '1').catch(() => undefined);
}
