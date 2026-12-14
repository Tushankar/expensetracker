import type { Account, AccountType, PaymentMethod } from '@/api/types';

/**
 * Which ways of paying make sense for each kind of account — the app's copy of
 * `server/src/modules/accounts/paymentMethods.ts`.
 *
 * The account is where the money moved; the method is only how it left. So the
 * method follows the account: pick Cash and it is a cash payment, pick the bank
 * and it is UPI unless you say card or net banking. That is what stops "UPI from
 * Cash" from ever being saved. The first entry is each account's default.
 */
export const METHODS_FOR_ACCOUNT: Record<AccountType, readonly PaymentMethod[]> = {
  bank: ['upi', 'debit_card', 'net_banking', 'bank_transfer'],
  savings: ['upi', 'debit_card', 'net_banking', 'bank_transfer'],
  cash: ['cash'],
  credit_card: ['credit_card'],
  wallet: ['wallet', 'upi'],
  other: ['upi', 'cash', 'credit_card', 'debit_card', 'net_banking', 'bank_transfer', 'wallet', 'other'],
};

export function methodsFor(account: Pick<Account, 'type'> | undefined): readonly PaymentMethod[] {
  return METHODS_FOR_ACCOUNT[account?.type ?? 'other'] ?? METHODS_FOR_ACCOUNT.other;
}

/** The first of the wanted methods this account can take, else the account's default. */
export function fitMethod(
  account: Pick<Account, 'type'> | undefined,
  ...wanted: (PaymentMethod | undefined)[]
): PaymentMethod {
  const allowed = methodsFor(account);
  for (const method of wanted) if (method && allowed.includes(method)) return method;
  return allowed[0] ?? 'upi';
}

/**
 * The account a new entry starts on when nothing has been used yet: the bank,
 * because UPI, cards and net banking all draw on it. Cash only if there is no
 * bank account at all.
 */
export function defaultAccount<T extends Pick<Account, 'type'>>(accounts: readonly T[]): T | undefined {
  return accounts.find((a) => a.type === 'bank' || a.type === 'savings') ?? accounts[0];
}

/** "UPI, card & net banking" — what an account can pay with, for its sublabel. */
export function methodsSummary(account: Pick<Account, 'type'>): string {
  switch (account.type) {
    case 'bank':
    case 'savings':
      return 'UPI, debit card & net banking';
    case 'cash':
      return 'Cash in hand';
    case 'credit_card':
      return 'Card payments';
    case 'wallet':
      return 'Wallet & UPI';
    default:
      return 'Any method';
  }
}
