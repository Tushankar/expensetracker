import type { Server } from 'node:http';

import { createApp } from './app';
import { connectDatabase, disconnectDatabase } from './config/db';
import { env } from './config/env';
import { logger } from './config/logger';
import { closeMailTransport, verifyMailTransport } from './lib/mailer';
import { ensureOtpIndexes } from './modules/auth/otp.model';
import { startScheduler, stopScheduler } from './modules/recurring/recurring.scheduler';
import { backfillNewCategories } from './seed/backfillCategories';

async function main(): Promise<void> {
  // Connect first. A server that accepts requests before the database is up
  // answers the first few with a 500 and looks broken on every cold start.
  await connectDatabase();

  // The unique index on (email, purpose) is part of how codes stay one-per-inbox,
  // so it is built even in production, where autoIndex is off. See otp.model.ts.
  await ensureOtpIndexes();

  // Starter categories added after launch reach accounts that already existed.
  // Insert-only and idempotent; a failure here must not stop the server.
  backfillNewCategories(true).catch((error: unknown) =>
    logger.error({ err: error }, 'category backfill failed'),
  );

  // Checked at boot so a wrong app password shows up in the log now, not as a
  // sign-up that silently fails later. Not fatal: everything except emailed
  // codes still works without mail.
  if (env.mailConfigured) {
    verifyMailTransport()
      .then(() => logger.info({ host: env.SMTP_HOST }, 'smtp ready'))
      .catch((error: unknown) => logger.error({ err: error }, 'smtp login failed — codes cannot be sent'));
  } else {
    logger.warn('SMTP is not configured — sign-up and two-step verification cannot send codes');
  }

  // After the database, before the listener: the first pass catches everything
  // that came due while the process was down.
  if (env.RECURRING_ENABLED) startScheduler(env.RECURRING_INTERVAL_MS);

  const app = createApp();
  const server: Server = app.listen(env.PORT, () => {
    logger.info(
      { port: env.PORT, env: env.NODE_ENV, base: `http://localhost:${env.PORT}/api/v1` },
      'paisa api listening',
    );
  });

  /**
   * Stop taking new connections, let in-flight requests finish, then close the
   * database. A hard exit here can abort a request between writing a transaction
   * and updating the balance behind it.
   */
  async function shutdown(signal: string): Promise<void> {
    logger.info({ signal }, 'shutting down');

    const forced = setTimeout(() => {
      logger.error('shutdown timed out, exiting');
      process.exit(1);
    }, 10_000);
    forced.unref();

    stopScheduler();
    closeMailTransport();

    server.close(async () => {
      await disconnectDatabase();
      clearTimeout(forced);
      process.exit(0);
    });
  }

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  // A promise nobody handled has left the process in a state it did not plan for.
  // Log it loudly and let the supervisor restart rather than carry on half-broken.
  process.on('unhandledRejection', (reason) => {
    logger.fatal({ err: reason }, 'unhandled rejection');
    process.exit(1);
  });
  process.on('uncaughtException', (error) => {
    logger.fatal({ err: error }, 'uncaught exception');
    process.exit(1);
  });
}

void main().catch((error: unknown) => {
  logger.fatal({ err: error }, 'failed to start');
  process.exit(1);
});
