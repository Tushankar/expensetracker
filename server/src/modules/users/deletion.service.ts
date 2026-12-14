import { Types, type ClientSession } from 'mongoose';

import { logger } from '../../config/logger';
import { ApiError } from '../../lib/ApiError';
import { destroyUpload } from '../../lib/cloudinary';
import { verifyPassword } from '../../lib/password';
import { withTransaction } from '../../lib/session';
import { seedUserDefaults } from '../../seed/seedUser';
import { AccountModel } from '../accounts/account.model';
import { AiMessageModel } from '../ai/aiMessage.model';
import { OtpChallengeModel } from '../auth/otp.model';
import { RefreshTokenModel } from '../auth/refreshToken.model';
import { BudgetModel } from '../budgets/budget.model';
import { CategoryModel } from '../categories/category.model';
import { MerchantMemoryModel } from '../merchants/merchantMemory.model';
import { MoneyOwedModel } from '../moneyOwed/moneyOwed.model';
import { RepaymentModel } from '../moneyOwed/repayment.model';
import { NotificationModel } from '../notifications/notification.model';
import { PersonModel } from '../people/person.model';
import { ReceiptModel } from '../receipts/receipt.model';
import { RecurringModel } from '../recurring/recurring.model';
import { TransactionModel } from '../transactions/transaction.model';

import { UserModel } from './user.model';

/**
 * Deleting an account, and meaning it.
 *
 * Not a soft delete, not a flag, not a thirty-day grace period during which a
 * finance company still holds a year of someone's spending. When a person asks to
 * be forgotten the only honest implementation removes the rows — including the
 * receipt images, which live on a third party and would otherwise outlive
 * everything that pointed at them.
 *
 * The password is required for the same reason a bank asks: this is the one call
 * in the API that cannot be undone, and a stolen access token should not be
 * enough to destroy someone's records.
 */

export type DeletionSummary = {
  transactions: number;
  accounts: number;
  categories: number;
  budgets: number;
  recurring: number;
  notifications: number;
  receipts: number;
  merchantMemories: number;
  aiMessages: number;
  people: number;
  moneyOwed: number;
  sessions: number;
};

/** Everything a reset clears. The same as a deletion, minus the sign-in itself. */
export type ResetSummary = Omit<DeletionSummary, 'sessions'>;

/** Checks the password, the one thing a stolen access token does not carry. */
async function requirePassword(userId: string, password: string) {
  const user = await UserModel.findById(userId).select('passwordHash currency');
  if (!user) throw ApiError.notFound('Account not found');

  const correct = await verifyPassword(password, user.passwordHash);
  if (!correct) {
    // Deliberately the same wording as a failed sign-in. Confirming that a
    // password was wrong is fine; hinting at anything else is not.
    throw ApiError.unauthorized('Password is incorrect');
  }
  return user;
}

/**
 * Receipt images live on a third party, so they go first and outside any
 * database work.
 *
 * Cloudinary can be slow or down, and a delete that refused to proceed because of
 * it would leave someone unable to close their account. So the images are
 * best-effort and the rows go regardless — the worst case is an orphaned file
 * with nothing pointing at it, which is a cleanup job rather than a privacy hole
 * with a name attached.
 */
async function destroyReceiptImages(owner: Types.ObjectId): Promise<void> {
  const receipts = await ReceiptModel.find({ userId: owner }).select('publicId').lean();
  for (const receipt of receipts) {
    await destroyUpload(receipt.publicId).catch(() => false);
  }
}

/**
 * Every record this user owns, except the user and their sign-in sessions.
 *
 * Written as an explicit list rather than a loop over registered models,
 * because a new collection that silently fails to be deleted is a privacy bug
 * that nothing would catch — an explicit list at least shows up in a diff when
 * a module is added. `step6test` asserts the count of collections cleared.
 *
 * One at a time: operations inside a Mongo transaction must not run in parallel
 * on the same session.
 */
async function wipeRecords(owner: Types.ObjectId, session?: ClientSession): Promise<ResetSummary> {
  const by = { userId: owner };
  const options = { session };
  const count = async (work: Promise<{ deletedCount?: number }>) => (await work).deletedCount ?? 0;

  return {
    transactions: await count(TransactionModel.deleteMany(by, options)),
    accounts: await count(AccountModel.deleteMany(by, options)),
    // Only this user's own copies. The shared defaults have `userId: null` and
    // belong to everybody, so a `$or` here would empty the tree for all of them.
    categories: await count(CategoryModel.deleteMany(by, options)),
    budgets: await count(BudgetModel.deleteMany(by, options)),
    recurring: await count(RecurringModel.deleteMany(by, options)),
    notifications: await count(NotificationModel.deleteMany(by, options)),
    receipts: await count(ReceiptModel.deleteMany(by, options)),
    merchantMemories: await count(MerchantMemoryModel.deleteMany(by, options)),
    aiMessages: await count(AiMessageModel.deleteMany(by, options)),
    people: await count(PersonModel.deleteMany(by, options)),
    moneyOwed:
      (await count(MoneyOwedModel.deleteMany(by, options))) +
      (await count(RepaymentModel.deleteMany(by, options))),
  };
}

export async function deleteUserAccount(
  userId: string,
  password: string,
): Promise<DeletionSummary> {
  await requirePassword(userId, password);
  const owner = new Types.ObjectId(userId);

  await destroyReceiptImages(owner);
  const records = await wipeRecords(owner);

  const [sessions] = await Promise.all([
    RefreshTokenModel.deleteMany({ userId: owner }).then((result) => result.deletedCount ?? 0),
    OtpChallengeModel.deleteMany({ userId: owner }),
  ]);

  await UserModel.deleteOne({ _id: owner });

  const summary: DeletionSummary = { ...records, sessions };

  // The one place an account deletion is recorded. No email, no name — just that
  // it happened and roughly how much went, which is what an operator needs to
  // answer "did the delete actually run" without retaining the person.
  logger.info({ summary }, 'account deleted');

  return summary;
}

/**
 * Starts the account over: every transaction, account, budget, person and
 * category goes, and the fresh starter set (a bank account, cash, the default
 * categories) comes back — exactly what a new sign-up gets. The sign-in, the
 * profile and the settings stay.
 *
 * Password-confirmed for the same reason deletion is: nothing comes back.
 * The wipe and the reseed are one database transaction where the deployment
 * supports it, so a failure halfway never leaves an account with no accounts.
 */
export async function resetUserData(userId: string, password: string): Promise<ResetSummary> {
  const user = await requirePassword(userId, password);
  const owner = new Types.ObjectId(userId);

  await destroyReceiptImages(owner);

  const summary = await withTransaction(async (session) => {
    const wiped = await wipeRecords(owner, session);
    await seedUserDefaults(owner, user.currency ?? 'INR', session);
    return wiped;
  });

  logger.info({ summary }, 'account data reset');
  return summary;
}
