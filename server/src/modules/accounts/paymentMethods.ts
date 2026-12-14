import type { PaymentMethod } from '../transactions/transaction.model';

import type { AccountType } from './account.model';

/**
 * Which ways of paying make sense for each kind of account.
 *
 * The account is where the money actually moves, and the method is only how it
 * left. So the method follows the account, never the other way round: cash
 * cannot leave a bank account as "Cash", and UPI cannot be paid out of a wallet
 * of notes. The first entry is the default — UPI for a bank, because that is
 * how most money leaves an Indian bank account today.
 *
 * Mirrored in the app at `src/utils/paymentMethods.ts`.
 */
export const METHODS_FOR_ACCOUNT: Record<AccountType, readonly PaymentMethod[]> = {
  bank: ['upi', 'debit_card', 'net_banking', 'bank_transfer'],
  savings: ['upi', 'debit_card', 'net_banking', 'bank_transfer'],
  cash: ['cash'],
  credit_card: ['credit_card'],
  wallet: ['wallet', 'upi'],
  other: ['upi', 'cash', 'credit_card', 'debit_card', 'net_banking', 'bank_transfer', 'wallet', 'other'],
};

/** The method to store: the one asked for if this account can pay that way, else its default. */
export function fitPaymentMethod(
  accountType: string | undefined,
  requested: PaymentMethod | undefined,
): PaymentMethod {
  const allowed = METHODS_FOR_ACCOUNT[(accountType ?? 'other') as AccountType] ?? METHODS_FOR_ACCOUNT.other;
  if (requested && allowed.includes(requested)) return requested;
  return allowed[0] ?? 'upi';
}

/** Account types to prefer for a given method, best first. Used to pick an account from a method. */
export function accountTypesForMethod(method: PaymentMethod): readonly AccountType[] {
  switch (method) {
    case 'cash':
      return ['cash'];
    case 'credit_card':
      return ['credit_card'];
    case 'wallet':
      return ['wallet'];
    default:
      return ['bank', 'savings'];
  }
}
