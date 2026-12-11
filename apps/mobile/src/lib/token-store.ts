/**
 * Where the API client reads and writes the tokens.
 *
 * STUB until K3: memory only, so the user is signed out when the app restarts.
 * K3 keeps this interface and stores the refresh token in expo-secure-store.
 */
export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

let current: Tokens | null = null;

export const tokenStore = {
  get: (): Tokens | null => current,
  set: (tokens: Tokens): void => {
    current = tokens;
  },
  clear: (): void => {
    current = null;
  },
};
