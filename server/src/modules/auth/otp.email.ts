import type { MailMessage } from '../../lib/mailer';

import type { OtpPurpose } from './otp.model';

/**
 * The one-time-code email.
 *
 * Table layout and inline styles only: Gmail strips <style> blocks in some views
 * and Outlook ignores flexbox entirely. Brand colours are Paisa's Ledger green
 * and graphite; the font falls back to the platform sans where Host Grotesk
 * cannot load, which is most mail clients.
 */

const BRAND = '#34A97D';
const INK = '#16181D';
const MUTED = '#5B6270';
const FAINT = '#8A919E';
const LINE = '#E6E8EC';
const PAGE = '#F3F4F6';
const CODE_BG = '#F1F8F5';
const FONT =
  "'Host Grotesk', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

type Copy = {
  subject: (code: string) => string;
  heading: string;
  lead: string;
  footnote: string;
};

const COPY: Record<OtpPurpose, Copy> = {
  signup: {
    subject: (code) => `${code} is your Paisa verification code`,
    heading: 'Confirm your email',
    lead: 'Enter this code in Paisa to finish creating your account.',
    footnote:
      'If you did not try to create a Paisa account, you can ignore this email. No account is created without this code.',
  },
  login: {
    subject: (code) => `${code} is your Paisa sign-in code`,
    heading: 'Your sign-in code',
    lead: 'Someone signed in to your Paisa account with your password. Enter this code to finish signing in.',
    footnote:
      'If this was not you, do not share this code. Change your password in Paisa, under Settings → Change password.',
  },
  enable_2fa: {
    subject: (code) => `${code} is your Paisa security code`,
    heading: 'Turn on two-step verification',
    lead: 'Enter this code in Paisa to confirm this inbox. After that, every sign-in will ask for a code sent here.',
    footnote: 'If you did not ask for this, you can ignore this email. Nothing changes without the code.',
  },
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildOtpEmail(input: {
  to: string;
  name?: string;
  code: string;
  purpose: OtpPurpose;
  expiresInMinutes: number;
}): MailMessage {
  const copy = COPY[input.purpose];
  const greeting = input.name ? `Hi ${input.name.split(' ')[0]},` : 'Hi,';
  const spaced = `${input.code.slice(0, 3)} ${input.code.slice(3)}`;

  const text = [
    greeting,
    '',
    copy.lead,
    '',
    `Your code: ${spaced}`,
    '',
    `It expires in ${input.expiresInMinutes} minutes and works once. Paisa will never ask for it by phone, chat or email.`,
    '',
    copy.footnote,
    '',
    '— Paisa',
  ].join('\n');

  const digits = input.code
    .split('')
    .map(
      (digit, index) =>
        `<td style="padding:0 ${index === 2 ? '10px' : '3px'} 0 ${index === 3 ? '10px' : '3px'};">` +
        `<div style="width:44px;height:56px;line-height:56px;border-radius:10px;background:#FFFFFF;border:1px solid ${LINE};` +
        `font-family:${FONT};font-size:28px;font-weight:600;color:${INK};text-align:center;">${digit}</div></td>`,
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(copy.subject(input.code))}</title>
<link href="https://fonts.googleapis.com/css2?family=Host+Grotesk:wght@400;500;600&display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:${PAGE};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(
    `${spaced} — ${copy.lead}`,
  )}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${PAGE};">
<tr><td align="center" style="padding:40px 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;">
    <tr><td style="padding:0 4px 20px 4px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
        <td style="width:36px;height:36px;border-radius:9px;background:${BRAND};text-align:center;vertical-align:middle;font-family:${FONT};font-size:20px;font-weight:600;color:${INK};">P</td>
        <td style="padding-left:10px;font-family:${FONT};font-size:18px;font-weight:600;color:${INK};letter-spacing:-0.2px;">Paisa</td>
      </tr></table>
    </td></tr>
    <tr><td style="background:#FFFFFF;border:1px solid ${LINE};border-radius:16px;padding:36px 32px;">
      <p style="margin:0 0 8px 0;font-family:${FONT};font-size:14px;color:${MUTED};">${escapeHtml(greeting)}</p>
      <h1 style="margin:0 0 12px 0;font-family:${FONT};font-size:26px;line-height:32px;font-weight:600;color:${INK};letter-spacing:-0.5px;">${escapeHtml(
        copy.heading,
      )}</h1>
      <p style="margin:0 0 28px 0;font-family:${FONT};font-size:15px;line-height:23px;color:${MUTED};">${escapeHtml(
        copy.lead,
      )}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${CODE_BG};border-radius:12px;">
        <tr><td align="center" style="padding:22px 8px;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>${digits}</tr></table>
        </td></tr>
      </table>
      <p style="margin:20px 0 0 0;font-family:${FONT};font-size:13px;line-height:20px;color:${MUTED};">
        Expires in <strong style="color:${INK};">${input.expiresInMinutes} minutes</strong> and works once. Paisa will never ask you for this code by phone, chat or email.
      </p>
      <hr style="border:none;border-top:1px solid ${LINE};margin:28px 0 20px 0;">
      <p style="margin:0;font-family:${FONT};font-size:12px;line-height:19px;color:${FAINT};">${escapeHtml(
        copy.footnote,
      )}</p>
    </td></tr>
    <tr><td style="padding:20px 4px 0 4px;font-family:${FONT};font-size:12px;line-height:18px;color:${FAINT};">
      Sent to ${escapeHtml(input.to)} because of activity on your Paisa account.
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;

  return { to: input.to, subject: copy.subject(input.code), text, html };
}
