/**
 * Where the API client reads and writes the tokens.
 *
 * Reads are synchronous (from memory) so the request interceptor stays simple; every change is
 * also written to expo-secure-store (Keychain / Keystore), so the user stays signed in after the
 * app restarts. `load()` fills memory once at startup.
 * On the web build there is no secure storage: tokens live in memory only.
 */
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

const STORAGE_KEY = 'mistri.tokens';
const persistent = Platform.OS !== 'web';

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
  if (!persistent) return;
  writes = writes
    .then(() =>
      tokens
        ? SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(tokens))
        : SecureStore.deleteItemAsync(STORAGE_KEY),
    )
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
    if (!persistent) return current;
    try {
      const saved = await SecureStore.getItemAsync(STORAGE_KEY);
      const parsed: unknown = saved ? JSON.parse(saved) : null;
      current = isTokens(parsed) ? parsed : null;
    } catch {
      current = null;
    }
    return current;
  },
};
