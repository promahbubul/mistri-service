import nodemailer from 'nodemailer';
import type { Logger } from 'pino';

import type { Env } from '../config/env.ts';
import { AppError } from '../shared/app-error.ts';

/** One email to one address. */
export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

/** The slice of a nodemailer transport the API uses; tests pass a fake. */
export interface MailTransport {
  sendMail(message: MailMessage & { from: string }): Promise<unknown>;
}

export interface Mailer {
  /** False without SMTP (local runs, tests): send() then only logs the message. */
  readonly enabled: boolean;
  /** Rejects with a 503 AppError when SMTP refuses, so the user can ask for a new code. */
  send(message: MailMessage): Promise<void>;
}

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

/** SMTP settings, or null when they are not set (allowed outside production only). */
export function smtpConfigFromEnv(
  env: Pick<
    Env,
    'SMTP_HOST' | 'SMTP_PORT' | 'SMTP_SECURE' | 'SMTP_USER' | 'SMTP_PASS' | 'MAIL_FROM'
  >,
): SmtpConfig | null {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS || !env.MAIL_FROM) return null;
  return {
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
    from: env.MAIL_FROM,
  };
}

/** Hostinger SMTP (smtp.hostinger.com:465). Short timeouts: the user is waiting for the code. */
export function createSmtpTransport(config: SmtpConfig): MailTransport {
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: { user: config.user, pass: config.pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
}

/** s***@gmail.com: enough to tell addresses apart in logs, without storing the address. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at < 1) return '***';
  return `${email[0]}***${email.slice(at)}`;
}

export interface MailerOptions {
  transport: MailTransport | null;
  from: string;
  logger: Logger;
}

export function createMailer({ transport, from, logger }: MailerOptions): Mailer {
  return {
    enabled: transport !== null,

    async send(message) {
      if (!transport) {
        // Only without SMTP, which production refuses (config/env.ts): developers read the code here.
        logger.info(
          { to: maskEmail(message.to), subject: message.subject, text: message.text },
          'Email not sent (SMTP is not set)',
        );
        return;
      }
      try {
        await transport.sendMail({ ...message, from });
      } catch (err) {
        // Never log the text: it carries the code.
        logger.error({ err, to: maskEmail(message.to) }, 'Email could not be sent');
        throw new AppError(
          503,
          'EMAIL_SEND_FAILED',
          'ইমেইল পাঠানো যায়নি, একটু পরে আবার চেষ্টা করুন',
          undefined,
          { cause: err },
        );
      }
    },
  };
}
