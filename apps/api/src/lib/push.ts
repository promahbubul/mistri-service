import { setTimeout as sleep } from 'node:timers/promises';

import { PUSH_MAX_ATTEMPTS } from '../contracts/index.ts';
import { Expo, type ExpoPushMessage, type ExpoPushTicket } from 'expo-server-sdk';
import type { Logger } from 'pino';

/** One push to one device. */
export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data: Record<string, string>;
}

/** The slice of expo-server-sdk the API uses; tests pass a fake. */
export interface PushTransport {
  chunk(messages: ExpoPushMessage[]): ExpoPushMessage[][];
  send(messages: ExpoPushMessage[]): Promise<ExpoPushTicket[]>;
}

export interface PushSender {
  /** False without a transport (tests, local runs): send() then does nothing. */
  readonly enabled: boolean;
  /**
   * Send every message. Resolves to the tokens Expo reports as DeviceNotRegistered, which the
   * caller deletes. Never rejects: a failed push must never fail the request (decision E4).
   */
  send(messages: PushMessage[]): Promise<{ deadTokens: string[] }>;
}

/** Expo push works without an access token; with one, Expo refuses pushes not signed by it. */
export function createExpoTransport(accessToken?: string): PushTransport {
  const expo = new Expo(accessToken ? { accessToken } : {});
  return {
    chunk: (messages) => expo.chunkPushNotifications(messages),
    send: (messages) => expo.sendPushNotificationsAsync(messages),
  };
}

export interface PushSenderOptions {
  transport: PushTransport | null;
  logger: Logger;
  /** Wait before retry n is n × this. Tests pass 0. */
  retryDelayMs?: number;
}

export function createPushSender({
  transport,
  logger,
  retryDelayMs = 500,
}: PushSenderOptions): PushSender {
  async function sendChunk(
    sender: PushTransport,
    chunk: ExpoPushMessage[],
  ): Promise<ExpoPushTicket[] | null> {
    for (let attempt = 1; attempt <= PUSH_MAX_ATTEMPTS; attempt += 1) {
      try {
        return await sender.send(chunk);
      } catch (err) {
        if (attempt === PUSH_MAX_ATTEMPTS) {
          logger.warn({ err, messages: chunk.length }, 'Push failed, giving up');
          return null;
        }
        await sleep(retryDelayMs * attempt);
      }
    }
    return null;
  }

  return {
    enabled: transport !== null,
    async send(messages) {
      const deadTokens: string[] = [];
      if (!transport || messages.length === 0) return { deadTokens };
      const expoMessages: ExpoPushMessage[] = messages.map((message) => ({
        ...message,
        sound: 'default',
        priority: 'high',
      }));
      for (const chunk of transport.chunk(expoMessages)) {
        const tickets = await sendChunk(transport, chunk);
        tickets?.forEach((ticket, index) => {
          if (ticket.status === 'ok') return;
          const to = chunk[index]?.to;
          if (ticket.details?.error === 'DeviceNotRegistered' && typeof to === 'string') {
            deadTokens.push(to);
            return;
          }
          // Tokens identify a device; log only the error code.
          logger.warn({ error: ticket.details?.error ?? 'unknown' }, 'Push ticket error');
        });
      }
      return { deadTokens };
    },
  };
}
