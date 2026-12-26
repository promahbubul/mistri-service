/**
 * Where the API client reads and writes the tokens.
 *
 * Reads are synchronous (from memory) so the request interceptor stays simple; every change is
 * also written to expo-secure-store (Keychain / Keystore), so the user stays signed in after the
 * app restarts. `load()` fills memory once at startup.
 * The web build (testing in a browser only; the public site is apps/web) has no secure storage,
 * so it keeps them in localStorage, else every reload signs the tester out.
 */
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

const STORAGE_KEY = 'mistri.tokens';
const isWeb = Platform.OS === 'web';

const storage = {
  set: (value: string) =>
    isWeb
      ? Promise.resolve(globalThis.localStorage?.setItem(STORAGE_KEY, value))
      : SecureStore.setItemAsync(STORAGE_KEY, value),
  remove: () =>
    isWeb
      ? Promise.resolve(globalThis.localStorage?.removeItem(STORAGE_KEY))
      : SecureStore.deleteItemAsync(STORAGE_KEY),
  get: () =>
    isWeb
      ? Promise.resolve(globalThis.localStorage?.getItem(STORAGE_KEY) ?? null)
      : SecureStore.getItemAsync(STORAGE_KEY),
};

let current: Tokens | null = null;

function isTokens(value: unknown): value is Tokens {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Tokens).accessToken === 'string' &&
    typeof (value as Tokens).refreshToken === 'string'
  );
}

/** Writes run one after another, so a quick sign-in → sign-out never ends with the old tokens. */
let writes: Promise<void> = Promise.resolve();
function persist(tokens: Tokens | null): void {
  writes = writes
    .then(() => (tokens ? storage.set(JSON.stringify(tokens)) : storage.remove()))
    // A failed write only means the user signs in again after a restart.
    .catch(() => undefined);
}

export const tokenStore = {
  get: (): Tokens | null => current,
  set: (tokens: Tokens): void => {
    current = tokens;
    persist(tokens);
  },
  clear: (): void => {
    current = null;
    persist(null);
  },
  /** Reads the saved tokens into memory (app start). Unreadable data counts as signed out. */
  load: async (): Promise<Tokens | null> => {
    try {
      const saved = await storage.get();
      const parsed: unknown = saved ? JSON.parse(saved) : null;
      current = isTokens(parsed) ? parsed : null;
    } catch {
      current = null;
    }
    return current;
  },
};
