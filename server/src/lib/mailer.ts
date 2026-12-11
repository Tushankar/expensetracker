import nodemailer, { type Transporter } from 'nodemailer';

import { env } from '../config/env';
import { logger } from '../config/logger';

import { ApiError } from './ApiError';

export type MailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
  /**
   * Inline images, referenced from the HTML as `cid:<cid>`. Embedded rather
   * than linked: mail clients block remote images by default, and an image the
   * email carries itself shows up in Gmail, Apple Mail and Outlook alike.
   */
  inline?: { cid: string; path: string; filename: string }[];
};

/**
 * Addresses that can never receive mail: the reserved `.test` TLD and the
 * documentation domains. The integration suites register hundreds of these.
 * Outside production they are logged instead of sent, which keeps the suites
 * from spraying bounces at the Gmail account (and from getting it throttled).
 */
const UNDELIVERABLE = /(\.test|@example\.(com|org|net))$/i;

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (transporter) return transporter;

  transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    // 465 is implicit TLS; 587 starts in plain text and must be upgraded.
    secure: env.SMTP_SECURE ?? env.SMTP_PORT === 465,
    requireTLS: env.SMTP_PORT !== 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    // A reused connection makes the second code in a minute arrive in a second
    // rather than after a fresh TLS handshake and AUTH.
    pool: true,
    maxConnections: 3,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });

  return transporter;
}

/** True when this deployment can send mail at all. */
export function canSendMail(): boolean {
  return env.mailConfigured;
}

/**
 * Sends one message, or throws an ApiError the client can show.
 *
 * Failures become 503 rather than 500: the request was fine, the mail server was
 * not, and "try again in a moment" is the right advice.
 */
export async function sendMail(message: MailMessage): Promise<void> {
  if (!env.isProduction && UNDELIVERABLE.test(message.to)) {
    logger.debug({ to: message.to, subject: message.subject }, 'mail skipped: test address');
    return;
  }

  if (!env.mailConfigured) {
    throw ApiError.serviceUnavailable('Email is not set up on this server yet', {
      feature: 'email',
    });
  }

  try {
    const info = await getTransporter().sendMail({
      from: env.mailFrom,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
      attachments: message.inline?.map((image) => ({
        filename: image.filename,
        path: image.path,
        cid: image.cid,
        contentDisposition: 'inline' as const,
      })),
    });
    logger.info({ messageId: info.messageId }, 'mail sent');
  } catch (error) {
    logger.error({ err: error }, 'mail send failed');
    throw ApiError.serviceUnavailable('We could not send the email. Try again in a moment.', {
      feature: 'email',
    });
  }
}

/** Opens a connection and authenticates, without sending anything. */
export async function verifyMailTransport(): Promise<void> {
  await getTransporter().verify();
}

export function closeMailTransport(): void {
  transporter?.close();
  transporter = null;
}
