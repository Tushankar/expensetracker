/* eslint-disable no-console */
import { env } from '../config/env';
import { closeMailTransport, sendMail, verifyMailTransport } from '../lib/mailer';
import { buildOtpEmail } from '../modules/auth/otp.email';
import type { OtpPurpose } from '../modules/auth/otp.model';

/**
 * Sends one real code email through the configured SMTP account.
 *
 *   npm run test:mail                       to SMTP_USER itself
 *   npm run test:mail -- you@example.org    to another inbox
 *   npm run test:mail -- you@x.com login    as the sign-in variant
 *
 * The code in it is random and works nowhere: this checks delivery and layout.
 */
async function main(): Promise<void> {
  const to = process.argv[2] || env.SMTP_USER;
  const purpose = (process.argv[3] as OtpPurpose | undefined) ?? 'signup';
  if (!env.mailConfigured || !to) throw new Error('SMTP_HOST, SMTP_USER and SMTP_PASS must be set');

  await verifyMailTransport();
  console.log(`SMTP login ok (${env.SMTP_HOST}:${env.SMTP_PORT})`);

  const code = String(Math.floor(100000 + Math.random() * 900000));
  await sendMail(buildOtpEmail({ to, name: 'Paisa Test', code, purpose, expiresInMinutes: 10 }));
  console.log(`Sent a ${purpose} code email to ${to.replace(/^(.).*(@.*)$/, '$1***$2')}`);
  closeMailTransport();
}

main().catch((error: unknown) => {
  console.error('Mail test failed:', error instanceof Error ? error.message : error);
  closeMailTransport();
  process.exit(1);
});
