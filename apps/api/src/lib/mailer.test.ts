import { pino } from 'pino';
import { describe, expect, it, vi } from 'vitest';

import { AppError } from '../shared/app-error.ts';

import { createMailer, maskEmail, smtpConfigFromEnv, type MailTransport } from './mailer.ts';

const logger = pino({ level: 'silent' });
const FROM = 'Mistri <no-reply@mistri.example>';
const MESSAGE = { to: 'user@example.com', subject: 'Code', text: 'Your code is 123456' };

describe('mailer', () => {
  it('sends through the transport with the from address', async () => {
    const sendMail = vi.fn<MailTransport['sendMail']>(async () => ({}));
    const mailer = createMailer({ transport: { sendMail }, from: FROM, logger });

    expect(mailer.enabled).toBe(true);
    await mailer.send(MESSAGE);
    expect(sendMail).toHaveBeenCalledWith({ ...MESSAGE, from: FROM });
  });

  it('turns an SMTP failure into a 503 EMAIL_SEND_FAILED', async () => {
    const sendMail = vi.fn<MailTransport['sendMail']>(async () => {
      throw new Error('connection refused');
    });
    const mailer = createMailer({ transport: { sendMail }, from: FROM, logger });

    const error = await mailer.send(MESSAGE).catch((err: unknown) => err);
    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ status: 503, code: 'EMAIL_SEND_FAILED' });
  });

  it('only logs without a transport', async () => {
    const mailer = createMailer({ transport: null, from: FROM, logger });
    expect(mailer.enabled).toBe(false);
    await expect(mailer.send(MESSAGE)).resolves.toBeUndefined();
  });

  it('masks addresses for logs', () => {
    expect(maskEmail('rahim@gmail.com')).toBe('r***@gmail.com');
    expect(maskEmail('no-at-sign')).toBe('***');
  });

  it('needs host, user, password and from to build an SMTP config', () => {
    const env = {
      SMTP_HOST: 'smtp.example.com',
      SMTP_PORT: 465,
      SMTP_SECURE: true,
      SMTP_USER: 'no-reply@example.com',
      SMTP_PASS: 'secret',
      MAIL_FROM: FROM,
    };
    expect(smtpConfigFromEnv(env)).toEqual({
      host: 'smtp.example.com',
      port: 465,
      secure: true,
      user: 'no-reply@example.com',
      pass: 'secret',
      from: FROM,
    });
    expect(smtpConfigFromEnv({ ...env, SMTP_PASS: undefined })).toBeNull();
  });
});
