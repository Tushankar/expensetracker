import path from 'node:path';

import type { MailMessage } from '../../lib/mailer';

import type { OtpPurpose } from './otp.model';

/**
 * The one-time-code email.
 *
 * Laid out like the app's sign-in screen: a slab of Ledger green carrying the
 * P/₹ mark, the wordmark, a two-line headline and the brand's shapes cut
 * tone-on-tone into the green; then the code as large plain text.
 *
 * No boxes and no panel around the code. Per-digit boxes also break
 * copy-paste (each box copies as its own line). The 3 + 3 gap is padding, not
 * a space, so a copied code is exactly six digits.
 *
 * Light and dark: the light palette is inline; `prefers-color-scheme: dark`
 * swaps it in Apple Mail, iOS Mail and Outlook for Mac, and the `[data-ogsc]`
 * rules do the same for Outlook.com. The green header reads correctly in both,
 * so it does not change.
 *
 * Tables and inline styles only, because Outlook on Windows renders with Word.
 * The two images travel inside the email (CID), so they show without loading
 * anything remote; with images off, the logo cell still reads as a dark tile
 * with a "P".
 */

const ASSETS = path.resolve(__dirname, '../../../assets/email');

/**
 * Inter where the client loads web fonts (Apple Mail, iOS Mail, Outlook for Mac,
 * Samsung Mail); elsewhere each platform's own UI face: SF, Segoe UI, Roboto.
 * Host Grotesk, the app's face, is rarely available in a mail client, and a
 * half-loaded brand font looks worse than a good system one.
 */
const FONT =
  "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

/** Ledger green and the ink that sits on it, exactly as in the app. */
const BRAND = '#34A97D';
const ON_BRAND = '#04130D';

const LIGHT = {
  card: '#FFFFFF',
  line: '#E7E9ED',
  ink: '#111418',
  muted: '#545B68',
  faint: '#8A919E',
};

const DARK = {
  card: '#111317',
  line: '#252A31',
  ink: '#F2F4F6',
  muted: '#A6ADB8',
  faint: '#7D8592',
};

type Copy = {
  subject: (code: string) => string;
  headline: [string, string];
  lead: string;
  footnote: string;
};

const COPY: Record<OtpPurpose, Copy> = {
  signup: {
    subject: (code) => `${code} is your Paisa verification code`,
    headline: ['Verify your', 'email.'],
    lead: 'Enter this code in Paisa to finish creating your account.',
    footnote:
      'Didn’t try to create a Paisa account? You can ignore this email. No account is created without this code.',
  },
  login: {
    subject: (code) => `${code} is your Paisa sign-in code`,
    headline: ['Your sign-in', 'code.'],
    lead: 'Someone signed in to your Paisa account with your password. Enter this code to finish signing in.',
    footnote:
      'Wasn’t you? Don’t share this code with anyone, and change your password in Paisa under Settings → Change password.',
  },
  enable_2fa: {
    subject: (code) => `${code} is your Paisa security code`,
    headline: ['Confirm your', 'inbox.'],
    lead: 'Enter this code in Paisa to turn on two-step verification. After that, every sign-in will ask for a code sent here.',
    footnote: 'Didn’t ask for this? You can ignore this email. Nothing changes without the code.',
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

function styles(): string {
  const d = DARK;
  // Each dark rule is written twice: once for prefers-color-scheme, once for
  // Outlook.com, which marks dark mode with [data-ogsc] (text) / [data-ogsb]
  // (backgrounds) instead.
  const darkRules = (prefix: string) => `
    ${prefix} .bg-card { background-color: ${d.card} !important; }
    ${prefix} .line { border-color: ${d.line} !important; }
    ${prefix} .t-ink { color: ${d.ink} !important; }
    ${prefix} .t-muted { color: ${d.muted} !important; }
    ${prefix} .t-faint { color: ${d.faint} !important; }`;

  return `
    :root { color-scheme: light dark; supported-color-schemes: light dark; }
    html, body { margin: 0 !important; padding: 0 !important; height: 100% !important; }
    body { width: 100% !important; -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    img { border: 0; outline: none; text-decoration: none; -ms-interpolation-mode: bicubic; }
    a { color: inherit; }
    @media (prefers-color-scheme: dark) {${darkRules('')}
    }
    ${darkRules('[data-ogsb]').replace(/\[data-ogsb\] \.t-/g, '[data-ogsc] .t-')}
    @media only screen and (max-width: 540px) {
      .hdr { padding: 28px 24px 32px 24px !important; }
      .px { padding-left: 24px !important; padding-right: 24px !important; }
      .h1 { font-size: 32px !important; line-height: 34px !important; }
      .shapes { width: 84px !important; }
      .shapes img { width: 84px !important; height: 84px !important; }
      .code { font-size: 38px !important; line-height: 46px !important; }
    }`;
}

export function buildOtpEmail(input: {
  to: string;
  name?: string;
  code: string;
  purpose: OtpPurpose;
  expiresInMinutes: number;
}): MailMessage {
  const copy = COPY[input.purpose];
  const firstName = input.name?.trim().split(/\s+/)[0];
  const greeting = firstName ? `Hi ${firstName},` : 'Hi,';
  const spaced = `${input.code.slice(0, 3)} ${input.code.slice(3)}`;
  const l = LIGHT;

  const text = [
    greeting,
    '',
    copy.lead,
    '',
    `Your code: ${spaced}`,
    '',
    `It expires in ${input.expiresInMinutes} minutes and works once. Paisa will never ask you for this code by phone, chat or email.`,
    '',
    copy.footnote,
    '',
    '— Paisa',
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" style="margin:0;padding:0;height:100%;">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(copy.subject(input.code))}</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&amp;display=swap" rel="stylesheet">
<style>${styles()}</style>
</head>
<body class="bg-card" style="margin:0;padding:0;height:100%;background-color:${l.card};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${escapeHtml(
    `${spaced} is your code. ${copy.lead}`,
  )}&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>

<!-- Full bleed: the green header and the body run edge to edge, with no frame
     around them. The text keeps a 600px column so lines stay readable on a
     wide screen; on a phone that column is the whole width. -->
<table role="presentation" width="100%" height="100%" cellpadding="0" cellspacing="0" border="0" class="bg-card" bgcolor="${l.card}" style="width:100%;height:100%;background-color:${l.card};">

  <!-- Header: Ledger green, as at the top of the sign-in screen. -->
  <tr><td align="center" bgcolor="${BRAND}" style="background-color:${BRAND};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
      <tr><td class="hdr" style="padding:36px 40px 40px 40px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
          <td valign="top">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
              <td width="40" height="40" bgcolor="${ON_BRAND}" style="width:40px;height:40px;border-radius:10px;background-color:${ON_BRAND};text-align:center;vertical-align:middle;">
                <img src="cid:paisa-logo" width="40" height="40" alt="P" style="display:block;width:40px;height:40px;border-radius:10px;font-family:${FONT};font-size:22px;font-weight:700;line-height:40px;color:${BRAND};text-align:center;">
              </td>
              <td style="padding-left:12px;font-family:${FONT};font-size:21px;line-height:24px;font-weight:700;letter-spacing:-0.4px;color:${ON_BRAND};">Paisa</td>
            </tr></table>
            <h1 class="h1" style="margin:36px 0 0 0;font-family:${FONT};font-size:42px;line-height:44px;font-weight:700;letter-spacing:-1.4px;color:${ON_BRAND};">${escapeHtml(
              copy.headline[0],
            )}<br>${escapeHtml(copy.headline[1])}</h1>
          </td>
          <td class="shapes" width="120" valign="top" align="right" style="width:120px;">
            <img src="cid:paisa-shapes" width="120" height="120" alt="" style="display:block;width:120px;height:120px;">
          </td>
        </tr></table>
      </td></tr>
    </table>
  </td></tr>

  <!-- Body -->
  <tr><td align="center" valign="top" class="bg-card" bgcolor="${l.card}" style="background-color:${l.card};height:100%;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
      <tr><td class="px" style="padding:40px 40px 0 40px;">
        <p class="t-ink" style="margin:0 0 8px 0;font-family:${FONT};font-size:16px;line-height:24px;font-weight:600;color:${l.ink};">${escapeHtml(
          greeting,
        )}</p>
        <p class="t-muted" style="margin:0 0 32px 0;font-family:${FONT};font-size:16px;line-height:25px;color:${l.muted};">${escapeHtml(
          copy.lead,
        )}</p>

        <!-- The code: plain, large and left-aligned with the text, as Apple and
             Stripe set theirs. No box, no spaced-out label. -->
        <p class="t-muted" style="margin:0;font-family:${FONT};font-size:14px;line-height:20px;font-weight:500;color:${l.muted};">Your verification code</p>
        <p class="code t-ink" style="margin:6px 0 0 0;font-family:${FONT};font-size:42px;line-height:50px;font-weight:700;letter-spacing:1px;color:${l.ink};font-variant-numeric:tabular-nums;font-feature-settings:'tnum' 1;white-space:nowrap;"><span>${input.code.slice(
          0,
          3,
        )}</span><span style="padding-left:14px;">${input.code.slice(3)}</span></p>
        <p class="t-muted" style="margin:6px 0 0 0;font-family:${FONT};font-size:14px;line-height:20px;color:${l.muted};">Expires in ${
          input.expiresInMinutes
        } minutes and works once.</p>

        <p class="t-muted" style="margin:28px 0 0 0;font-family:${FONT};font-size:14px;line-height:22px;color:${l.muted};">
          Paisa will never ask you for this code by phone, chat or email. Don’t share it with anyone.
        </p>
      </td></tr>

      <tr><td class="px" style="padding:32px 40px 0 40px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
          <td class="line" style="border-top:1px solid ${l.line};padding-top:20px;font-family:${FONT};font-size:13px;line-height:20px;">
            <span class="t-faint" style="color:${l.faint};">${escapeHtml(copy.footnote)}</span>
          </td>
        </tr></table>
      </td></tr>

      <!-- Footer -->
      <tr><td class="px" style="padding:32px 40px 40px 40px;font-family:${FONT};">
        <p class="t-muted" style="margin:0;font-size:13px;line-height:18px;font-weight:600;color:${l.muted};">Paisa</p>
        <p class="t-faint" style="margin:2px 0 0 0;font-size:12px;line-height:18px;color:${l.faint};">Track every rupee, from Swiggy to SIPs.</p>
        <p class="t-faint" style="margin:10px 0 0 0;font-size:12px;line-height:18px;color:${l.faint};">Sent to ${escapeHtml(
          input.to,
        )} because of activity on your Paisa account.</p>
      </td></tr>
    </table>
  </td></tr>

</table>
</body>
</html>`;

  return {
    to: input.to,
    subject: copy.subject(input.code),
    text,
    html,
    inline: [
      { cid: 'paisa-logo', filename: 'paisa-logo.png', path: path.join(ASSETS, 'logo.png') },
      { cid: 'paisa-shapes', filename: 'paisa-shapes.png', path: path.join(ASSETS, 'shapes.png') },
    ],
  };
}
