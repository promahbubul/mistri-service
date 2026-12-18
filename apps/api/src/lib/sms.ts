import type { Logger } from 'pino';

import type { Env } from '../config/env.ts';

/** Sends one text message. Rejects when the gateway did not accept it. */
export interface SmsSender {
  send(to: string, text: string): Promise<void>;
}

export interface BulkSmsBdConfig {
  apiKey: string;
  senderId: string;
}

const BULKSMSBD_URL = 'https://bulksmsbd.net/api/smsapi';
/** "SMS Submitted Successfully" (bulksmsbd.net/developers). */
const BULKSMSBD_OK = 202;
const TIMEOUT_MS = 15_000;

export class SmsError extends Error {
  readonly code: number | null;
  constructor(code: number | null) {
    super(`SMS gateway refused the message (code ${code ?? 'none'})`);
    this.code = code;
  }
}

const BULKSMSBD_BALANCE_URL = 'https://bulksmsbd.net/api/getBalanceApi';

/**
 * The account balance in poisha. Their API only takes the key in the query string, so this URL
 * must never be logged.
 */
export async function getBulkSmsBdBalance(
  config: Pick<BulkSmsBdConfig, 'apiKey'>,
  fetchImpl: typeof fetch = fetch,
): Promise<number> {
  const url = `${BULKSMSBD_BALANCE_URL}?${new URLSearchParams({ api_key: config.apiKey })}`;
  const response = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  const result = (await response.json().catch(() => null)) as {
    response_code?: unknown;
    balance?: unknown;
  } | null;
  const code = typeof result?.response_code === 'number' ? result.response_code : null;
  if (code !== BULKSMSBD_OK || typeof result?.balance !== 'number') throw new SmsError(code);
  return Math.round(result.balance * 100);
}

/** The gateway when SMS_PROVIDER=bulksmsbd, else null (decision 0007's default OTP stays). */
export function smsConfigFromEnv(
  env: Pick<Env, 'SMS_PROVIDER' | 'SMS_API_KEY' | 'SMS_SENDER_ID'>,
): BulkSmsBdConfig | null {
  if (env.SMS_PROVIDER !== 'bulksmsbd' || !env.SMS_API_KEY || !env.SMS_SENDER_ID) return null;
  return { apiKey: env.SMS_API_KEY, senderId: env.SMS_SENDER_ID };
}

/**
 * BulkSMSBD (decision 0001's alternative, chosen 2026-12-17). The key goes in a POST body, never
 * in a URL (URLs end up in logs). `fetchImpl` is for tests.
 */
export function createBulkSmsBd(
  config: BulkSmsBdConfig,
  logger: Logger,
  fetchImpl: typeof fetch = fetch,
): SmsSender {
  return {
    async send(to, text) {
      const body = new URLSearchParams({
        api_key: config.apiKey,
        type: 'text',
        senderid: config.senderId,
        // E.164 without the plus: 8801XXXXXXXXX.
        number: to.replace(/^\+/, ''),
        message: text,
      });
      const response = await fetchImpl(BULKSMSBD_URL, {
        method: 'POST',
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const result = (await response.json().catch(() => null)) as {
        response_code?: unknown;
      } | null;
      const code = typeof result?.response_code === 'number' ? result.response_code : null;
      if (code !== BULKSMSBD_OK) {
        // Never log the number or the text (it holds the code).
        logger.error({ smsCode: code, status: response.status }, 'SMS was not sent');
        throw new SmsError(code);
      }
    },
  };
}
