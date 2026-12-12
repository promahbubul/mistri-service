import type { ExpoPushMessage, ExpoPushTicket } from 'expo-server-sdk';
import { pino } from 'pino';
import { describe, expect, it, vi } from 'vitest';

import { createPushSender, type PushMessage, type PushTransport } from './push.ts';

const logger = pino({ level: 'silent' });
// Made-up tokens: nothing here talks to Expo.
const A = 'ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]';
const B = 'ExponentPushToken[bbbbbbbbbbbbbbbbbbbbbb]';

const message = (to: string): PushMessage => ({
  to,
  title: 'নতুন কাজ',
  body: 'বুকিং',
  data: { notificationId: 'n1', type: 'BOOKING_ASSIGNED' },
});

function fakeTransport(send: PushTransport['send']) {
  return {
    chunk: vi.fn((messages: ExpoPushMessage[]) => [messages]),
    send: vi.fn(send),
  };
}

describe('createPushSender', () => {
  it('does nothing without a transport', async () => {
    const sender = createPushSender({ transport: null, logger });
    expect(sender.enabled).toBe(false);
    await expect(sender.send([message(A)])).resolves.toEqual({ deadTokens: [] });
  });

  it('sends each message and reports DeviceNotRegistered tokens', async () => {
    const transport = fakeTransport(async () => [
      { status: 'ok', id: 'r1' },
      {
        status: 'error',
        message: 'gone',
        details: { error: 'DeviceNotRegistered' },
      } satisfies ExpoPushTicket,
    ]);
    const sender = createPushSender({ transport, logger, retryDelayMs: 0 });

    const result = await sender.send([message(A), message(B)]);

    expect(result.deadTokens).toEqual([B]);
    expect(transport.send).toHaveBeenCalledTimes(1);
    expect(transport.send.mock.calls[0]?.[0][0]).toMatchObject({
      to: A,
      title: 'নতুন কাজ',
      sound: 'default',
    });
  });

  it('ignores other ticket errors without dropping the token', async () => {
    const transport = fakeTransport(async () => [
      { status: 'error', message: 'slow down', details: { error: 'MessageRateExceeded' } },
    ]);
    const sender = createPushSender({ transport, logger, retryDelayMs: 0 });
    await expect(sender.send([message(A)])).resolves.toEqual({ deadTokens: [] });
  });

  it('retries a failed request up to 3 times', async () => {
    let calls = 0;
    const transport = fakeTransport(async () => {
      calls += 1;
      if (calls < 3) throw new Error('network down');
      return [{ status: 'ok', id: 'r1' }];
    });
    const sender = createPushSender({ transport, logger, retryDelayMs: 0 });

    await expect(sender.send([message(A)])).resolves.toEqual({ deadTokens: [] });
    expect(transport.send).toHaveBeenCalledTimes(3);
  });

  it('gives up after 3 failures and still resolves', async () => {
    const transport = fakeTransport(async () => {
      throw new Error('network down');
    });
    const sender = createPushSender({ transport, logger, retryDelayMs: 0 });

    await expect(sender.send([message(A)])).resolves.toEqual({ deadTokens: [] });
    expect(transport.send).toHaveBeenCalledTimes(3);
  });
});
