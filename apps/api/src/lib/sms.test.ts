import { describe, expect, it, vi } from 'vitest';

import { testLogger } from '../test/helpers.ts';

import { SmsError, createBulkSmsBd, smsConfigFromEnv } from './sms.ts';

const CONFIG = { apiKey: 'test-key', senderId: '8809600000000' };
const reply = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

describe('BulkSMSBD sender', () => {
  it('posts the key in the body, the number without +, and resolves on 202', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(reply({ response_code: 202 }));
    await createBulkSmsBd(CONFIG, testLogger, fetchImpl).send('+8801700000001', 'hello');
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe('https://bulksmsbd.net/api/smsapi');
    expect(String(url)).not.toContain('test-key');
    const body = new URLSearchParams(String(init?.body));
    expect(Object.fromEntries(body)).toEqual({
      api_key: 'test-key',
      type: 'text',
      senderid: '8809600000000',
      number: '8801700000001',
      message: 'hello',
    });
  });

  it('rejects with the gateway code otherwise', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(reply({ response_code: 1007 }));
    const error = await createBulkSmsBd(CONFIG, testLogger, fetchImpl)
      .send('+8801700000001', 'hello')
      .catch((err: unknown) => err);
    expect(error).toBeInstanceOf(SmsError);
    expect((error as SmsError).code).toBe(1007);
  });

  it('is on only with the provider, key and sender ID', () => {
    expect(
      smsConfigFromEnv({ SMS_PROVIDER: 'none', SMS_API_KEY: 'k', SMS_SENDER_ID: 's' }),
    ).toBeNull();
    expect(
      smsConfigFromEnv({ SMS_PROVIDER: 'bulksmsbd', SMS_API_KEY: 'k', SMS_SENDER_ID: 's' }),
    ).toEqual({ apiKey: 'k', senderId: 's' });
  });
});
