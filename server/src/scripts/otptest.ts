/* eslint-disable no-console */
import assert from 'node:assert/strict';

/**
 * Email verification and two-step verification, end to end over HTTP.
 *
 * Needs a server started with OTP_DEV_ECHO=true (development only) so each
 * challenge carries its code as `devCode`; the addresses are @paisa.test, which
 * the mailer never sends to outside production. The real SMTP path is covered by
 * `npm run test:mail`.
 *
 *   OTP_DEV_ECHO=true PORT=4100 npm run dev
 *   API_URL=http://localhost:4100/api/v1 npm run test:otp
 *
 * Every account it creates is deleted again at the end.
 */

const BASE = process.env.API_URL ?? 'http://localhost:4000/api/v1';

let passed = 0;
let failed = 0;
const failures: string[] = [];

async function test(name: string, run: () => Promise<void>): Promise<void> {
  try {
    await run();
    passed += 1;
    console.log(`  \x1b[32mPASS\x1b[0m  ${name}`);
  } catch (error) {
    failed += 1;
    const message = error instanceof Error ? error.message : String(error);
    failures.push(`${name}\n        ${message.split('\n').join('\n        ')}`);
    console.log(`  \x1b[31mFAIL\x1b[0m  ${name}`);
    console.log(`        ${message.split('\n')[0]}`);
  }
}

function section(title: string): void {
  console.log(`\n\x1b[1m${title}\x1b[0m`);
}

type Envelope<T> = {
  success: boolean;
  data?: T;
  error?: { code: string; message: string; meta?: Record<string, unknown> };
};
type ApiResponse<T> = { status: number; body: Envelope<T> };

async function call<T = Record<string, unknown>>(
  method: string,
  path: string,
  options: { token?: string; body?: unknown } = {},
): Promise<ApiResponse<T>> {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
    },
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  });
  const text = await response.text();
  try {
    return { status: response.status, body: JSON.parse(text) as Envelope<T> };
  } catch {
    throw new Error(`${method} ${path} returned non-JSON (${response.status}): ${text.slice(0, 200)}`);
  }
}

function data<T>(response: ApiResponse<T>): T {
  if (!response.body.success || !response.body.data) {
    throw new Error(
      `expected success, got ${response.status} ${response.body.error?.code}: ${response.body.error?.message}`,
    );
  }
  return response.body.data;
}

function expectError(response: ApiResponse<unknown>, status: number, code: string): void {
  assert.equal(
    response.status,
    status,
    `expected HTTP ${status}, got ${response.status} ${response.body.error?.code}: ${response.body.error?.message}`,
  );
  assert.equal(response.body.error?.code, code);
}

type User = { id: string; email: string; twoFactorEnabled: boolean; emailVerified: boolean };
type Session = { user: User; accessToken: string; refreshToken: string };
type Challenge = {
  challengeId: string;
  purpose: string;
  email: string;
  codeLength: number;
  expiresIn: number;
  resendIn: number;
  devCode?: string;
};
type Verification = { verification: Challenge };

function wrongCode(code: string): string {
  return code === '000000' ? '111111' : '000000';
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main(): Promise<void> {
  console.log(`\nPaisa OTP tests — ${BASE}\n${'='.repeat(60)}`);

  const stamp = Date.now();
  const password = 'Password123';
  const email = `otp.${stamp}@paisa.test`;
  const lockedEmail = `otp.locked.${stamp}@paisa.test`;
  const legacyEmail = `otp.legacy.${stamp}@paisa.test`;
  const created: { token: string }[] = [];

  let first: Challenge | undefined;
  let current: Challenge | undefined;
  let session: Session | undefined;

  // --------------------------------------------------------------- sign-up
  section('Sign-up sends a code and creates nothing yet');

  await test('register returns a challenge, not a session', async () => {
    const response = await call<Verification>('POST', '/auth/register', {
      body: { name: 'Otp Tester', email, password, supportsOtp: true },
    });
    assert.equal(response.status, 200);
    const body = data(response);
    assert.ok(!('accessToken' in body), 'a session was issued before verification');
    first = body.verification;
    assert.equal(first.purpose, 'signup');
    assert.equal(first.email, email);
    assert.equal(first.codeLength, 6);
    assert.ok(first.expiresIn > 590 && first.expiresIn <= 600, `expiresIn ${first.expiresIn}`);
    assert.ok(first.resendIn > 25 && first.resendIn <= 30, `resendIn ${first.resendIn}`);
    assert.match(first.devCode ?? '', /^\d{6}$/, 'start the server with OTP_DEV_ECHO=true');
    assert.ok(first.challengeId.length >= 24);
  });

  await test('the account does not exist until the code is entered', async () => {
    expectError(await call('POST', '/auth/login', { body: { email, password } }), 401, 'UNAUTHORIZED');
  });

  await test('the response never contains the password or its hash', async () => {
    const response = await call('POST', '/auth/register', {
      body: { name: 'Otp Tester', email, password, supportsOtp: true },
    });
    const text = JSON.stringify(response.body);
    assert.ok(!text.includes(password) && !text.includes('passwordHash') && !text.includes('codeHash'));
    // Asking again inside the cooldown re-uses the code already in the inbox…
    current = data(response as ApiResponse<Verification>).verification;
    assert.equal(current.devCode, first?.devCode, 'a second email was sent inside the cooldown');
    assert.notEqual(current.challengeId, first?.challengeId, 'the challenge id was not rotated');
  });

  await test('…and the earlier challenge id stops working', async () => {
    const response = await call('POST', '/auth/verify', {
      body: { challengeId: first!.challengeId, code: first!.devCode },
    });
    expectError(response, 410, 'CODE_EXPIRED');
  });

  await test('a wrong code is refused and says how many tries are left', async () => {
    const response = await call('POST', '/auth/verify', {
      body: { challengeId: current!.challengeId, code: wrongCode(current!.devCode!) },
    });
    expectError(response, 400, 'INVALID_CODE');
    assert.equal(response.body.error?.meta?.attemptsLeft, 4);
    assert.match(response.body.error?.message ?? '', /4 tries left/);
  });

  await test('a malformed code is a validation error, not a spent attempt', async () => {
    const response = await call('POST', '/auth/verify', {
      body: { challengeId: current!.challengeId, code: '12ab' },
    });
    expectError(response, 400, 'VALIDATION_ERROR');
  });

  await test('resend inside the 30-second cooldown is refused with a wait time', async () => {
    const response = await call('POST', '/auth/resend', {
      body: { challengeId: current!.challengeId },
    });
    expectError(response, 429, 'RATE_LIMITED');
    const wait = response.body.error?.meta?.retryAfter as number;
    assert.ok(wait > 0 && wait <= 30, `retryAfter ${wait}`);
  });

  await test('the right code, pasted as "123 456", creates the account and signs in', async () => {
    const code = current!.devCode!;
    const response = await call<Session>('POST', '/auth/verify', {
      body: { challengeId: current!.challengeId, code: `${code.slice(0, 3)} ${code.slice(3)}` },
    });
    session = data(response);
    created.push({ token: session.accessToken });
    assert.equal(session.user.email, email);
    assert.equal(session.user.emailVerified, true);
    assert.equal(session.user.twoFactorEnabled, false, 'two-step verification must be off by default');
    assert.ok(session.accessToken && session.refreshToken);
  });

  await test('the account is seeded like any other (categories exist)', async () => {
    const response = await call<{ categories: unknown[] }>('GET', '/categories', {
      token: session!.accessToken,
    });
    assert.ok(data(response).categories.length > 5);
  });

  await test('a code works once', async () => {
    const response = await call('POST', '/auth/verify', {
      body: { challengeId: current!.challengeId, code: current!.devCode },
    });
    expectError(response, 410, 'CODE_EXPIRED');
  });

  await test('registering the same address again is a conflict', async () => {
    const response = await call('POST', '/auth/register', {
      body: { name: 'Again', email, password, supportsOtp: true },
    });
    expectError(response, 409, 'CONFLICT');
  });

  await test('with two-step verification off, login signs straight in', async () => {
    const response = await call<Session>('POST', '/auth/login', {
      body: { email, password, supportsOtp: true },
    });
    assert.ok(data(response).accessToken, 'login asked for a code with 2FA off');
  });

  // ------------------------------------------------------- attempt limit
  section('Five wrong codes burn the code');

  await test('the fifth wrong guess ends the challenge, and the right code no longer works', async () => {
    const challenge = data(
      await call<Verification>('POST', '/auth/register', {
        body: { name: 'Locked Out', email: lockedEmail, password, supportsOtp: true },
      }),
    ).verification;
    const wrong = wrongCode(challenge.devCode!);

    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const response = await call('POST', '/auth/verify', {
        body: { challengeId: challenge.challengeId, code: wrong },
      });
      expectError(response, 400, 'INVALID_CODE');
      assert.equal(response.body.error?.meta?.attemptsLeft, 5 - attempt);
    }
    expectError(
      await call('POST', '/auth/verify', { body: { challengeId: challenge.challengeId, code: wrong } }),
      410,
      'CODE_EXPIRED',
    );
    expectError(
      await call('POST', '/auth/verify', {
        body: { challengeId: challenge.challengeId, code: challenge.devCode },
      }),
      410,
      'CODE_EXPIRED',
    );
    expectError(
      await call('POST', '/auth/login', { body: { email: lockedEmail, password } }),
      401,
      'UNAUTHORIZED',
    );
  });

  // ---------------------------------------------------------------- legacy
  section('Older app builds');

  await test('outside production, a register without supportsOtp still works (test suites)', async () => {
    const response = await call<Session>('POST', '/auth/register', {
      body: { name: 'Legacy', email: legacyEmail, password },
    });
    assert.equal(response.status, 201);
    const legacy = data(response);
    created.push({ token: legacy.accessToken });
    assert.equal(legacy.user.emailVerified, false);
    assert.equal(legacy.user.twoFactorEnabled, false);
  });

  // ---------------------------------------------------- two-step: enable
  section('Two-step verification: turning it on');

  let enable: Challenge | undefined;

  await test('start emails a code to the account address', async () => {
    const response = await call<Verification>('POST', '/users/me/two-factor/start', {
      token: session!.accessToken,
    });
    enable = data(response).verification;
    assert.equal(enable.purpose, 'enable_2fa');
    assert.equal(enable.email, email);
  });

  await test('start needs a signed-in user', async () => {
    expectError(await call('POST', '/users/me/two-factor/start'), 401, 'UNAUTHORIZED');
  });

  await test('an enable code cannot be used to sign in', async () => {
    const response = await call('POST', '/auth/verify', {
      body: { challengeId: enable!.challengeId, code: enable!.devCode },
    });
    expectError(response, 410, 'CODE_EXPIRED');
  });

  await test('a wrong code does not turn it on', async () => {
    const response = await call('POST', '/users/me/two-factor/enable', {
      token: session!.accessToken,
      body: { challengeId: enable!.challengeId, code: wrongCode(enable!.devCode!) },
    });
    expectError(response, 400, 'INVALID_CODE');
    const me = data(await call<{ user: User }>('GET', '/auth/me', { token: session!.accessToken }));
    assert.equal(me.user.twoFactorEnabled, false);
  });

  await test('the right code turns it on', async () => {
    const response = await call<{ user: User }>('POST', '/users/me/two-factor/enable', {
      token: session!.accessToken,
      body: { challengeId: enable!.challengeId, code: enable!.devCode },
    });
    assert.equal(data(response).user.twoFactorEnabled, true);
  });

  await test('starting again once it is on is a conflict', async () => {
    expectError(
      await call('POST', '/users/me/two-factor/start', { token: session!.accessToken }),
      409,
      'CONFLICT',
    );
  });

  // ---------------------------------------------------- two-step: sign-in
  section('Two-step verification: every sign-in asks for a code');

  let login: Challenge | undefined;

  await test('a wrong password still fails before any code is sent', async () => {
    expectError(
      await call('POST', '/auth/login', { body: { email, password: 'WrongPass99', supportsOtp: true } }),
      401,
      'UNAUTHORIZED',
    );
  });

  await test('an app without the code screen is told to update', async () => {
    expectError(await call('POST', '/auth/login', { body: { email, password } }), 426, 'UPGRADE_REQUIRED');
  });

  await test('the right password returns a challenge and no tokens', async () => {
    const response = await call<Verification & { accessToken?: string }>('POST', '/auth/login', {
      body: { email, password, supportsOtp: true },
    });
    const body = data(response);
    assert.equal(body.accessToken, undefined, 'tokens were issued before the code');
    login = body.verification;
    assert.equal(login.purpose, 'login');
  });

  await test('resend after the cooldown sends a new code and retires the old one', async () => {
    console.log('        (waiting 31s for the resend cooldown)');
    await sleep(31_000);
    const response = await call<Verification>('POST', '/auth/resend', {
      body: { challengeId: login!.challengeId },
    });
    const next = data(response).verification;
    assert.equal(next.challengeId, login!.challengeId);
    assert.ok(next.resendIn >= 29, `resendIn ${next.resendIn}`);
    const oldCode = login!.devCode!;
    login = next;
    if (oldCode !== next.devCode) {
      expectError(
        await call('POST', '/auth/verify', { body: { challengeId: login.challengeId, code: oldCode } }),
        400,
        'INVALID_CODE',
      );
    }
  });

  await test('the new code completes the sign-in', async () => {
    const response = await call<Session>('POST', '/auth/verify', {
      body: { challengeId: login!.challengeId, code: login!.devCode },
    });
    const signedIn = data(response);
    assert.equal(signedIn.user.email, email);
    assert.equal(signedIn.user.twoFactorEnabled, true);
    session = { ...signedIn };
    created[0] = { token: signedIn.accessToken };
  });

  // --------------------------------------------------- two-step: disable
  section('Two-step verification: turning it off');

  await test('a wrong password does not turn it off', async () => {
    const response = await call('POST', '/users/me/two-factor/disable', {
      token: session!.accessToken,
      body: { password: 'WrongPass99' },
    });
    expectError(response, 400, 'VALIDATION_ERROR');
  });

  await test('the right password turns it off', async () => {
    const response = await call<{ user: User }>('POST', '/users/me/two-factor/disable', {
      token: session!.accessToken,
      body: { password },
    });
    assert.equal(data(response).user.twoFactorEnabled, false);
  });

  await test('and sign-in goes straight through again', async () => {
    const response = await call<Session>('POST', '/auth/login', {
      body: { email, password, supportsOtp: true },
    });
    assert.ok(data(response).accessToken);
  });

  // --------------------------------------------------------------- cleanup
  section('Cleanup');

  await test('every account this suite created is deleted', async () => {
    for (const { token } of created) {
      const response = await call('DELETE', '/users/me', {
        token,
        body: { password, confirm: 'DELETE' },
      });
      assert.equal(response.status, 200, `delete failed: ${response.body.error?.message}`);
    }
  });

  console.log(`\n${'='.repeat(60)}\n${passed} passed, ${failed} failed`);
  if (failed > 0) {
    console.log(`\nFailures:\n  ${failures.join('\n  ')}`);
    process.exitCode = 1;
  }
}

void main();
