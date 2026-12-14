import { useState } from 'react';
import { View } from 'react-native';

import {
  errorMessage,
  useCreateTransaction,
  useSetAccountBalance,
  type Account,
} from '@/api';
import { Button, Input, Text } from '@/components/ui';
import { useTheme } from '@/theme';
import { RUPEE, formatINR, paiseToRupeeInput, rupeesToPaise } from '@/utils/currency';
import { errorFeedback, successFeedback } from '@/utils/haptics';

/** Accounts that hold real money, and so should never sit below ₹0. */
export const HOLDS_MONEY: ReadonlySet<string> = new Set(['cash', 'bank', 'savings', 'wallet']);

export type TopUpChoicesProps = {
  /** The account that is short. */
  account: Account;
  accounts: Account[];
  /** How much it is short by, in paise. */
  needed: number;
  /** Called once the account has been topped up. */
  onDone: (account: Account) => void;
};

/**
 * The two ways to cover money an account does not have:
 *
 *   1. Add money — you have more cash than Paisa knew, so add it.
 *   2. Add from bank — you took it out of the bank, so it moves from there.
 *
 * Used when an expense is bigger than the balance, and to bring an account that
 * is already below ₹0 back up.
 */
export function TopUpChoices({ account, accounts, needed, onDone }: TopUpChoicesProps) {
  const theme = useTheme();
  const setBalance = useSetAccountBalance();
  const transfer = useCreateTransaction();
  const [adding, setAdding] = useState(false);
  const [value, setValue] = useState(() => paiseToRupeeInput(needed));
  const [error, setError] = useState<string>();

  // Money for Cash comes from the bank; money for a bank account from cash.
  const preferred = account.type === 'cash' ? ['bank', 'savings'] : ['cash'];
  const candidates = accounts.filter(
    (entry) => entry.id !== account.id && preferred.includes(entry.type),
  );
  const source =
    candidates.find((entry) => entry.balance >= needed) ??
    candidates.sort((a, b) => b.balance - a.balance)[0];
  const sourceHasEnough = Boolean(source && source.balance >= needed);

  async function addMoney() {
    const added = rupeesToPaise(value);
    if (added <= 0) {
      setError('Enter how much you are adding');
      errorFeedback();
      return;
    }
    try {
      const saved = await setBalance.mutateAsync({ id: account.id, balance: account.balance + added });
      successFeedback();
      onDone(saved);
    } catch (cause) {
      errorFeedback();
      setError(errorMessage(cause));
    }
  }

  async function addFromSource() {
    if (!source) return;
    try {
      await transfer.mutateAsync({
        type: 'transfer',
        amount: needed,
        accountId: source.id,
        destinationAccountId: account.id,
        merchant: '',
        description: account.type === 'cash' ? 'Cash withdrawal' : `From ${source.name}`,
        paymentMethod: 'bank_transfer',
        date: new Date().toISOString(),
      });
      successFeedback();
      onDone({ ...account, balance: account.balance + needed });
    } catch (cause) {
      errorFeedback();
      setError(errorMessage(cause));
    }
  }

  return (
    <View style={{ gap: theme.spacing.md }}>
      {adding ? (
        <View style={{ gap: theme.spacing.sm }}>
          <Input
            label={`How much are you adding to ${account.name}?`}
            prefix={RUPEE}
            value={value}
            onChangeText={(next) => {
              setValue(next);
              setError(undefined);
            }}
            keyboardType="decimal-pad"
            returnKeyType="done"
            onSubmitEditing={() => void addMoney()}
          />
          <Button
            label="Add and continue"
            variant="brand"
            size="md"
            fullWidth
            loading={setBalance.isPending}
            onPress={() => void addMoney()}
          />
        </View>
      ) : (
        <Button
          label={`Add money to ${account.name}`}
          leftIcon="plus"
          variant="brand"
          size="lg"
          fullWidth
          onPress={() => setAdding(true)}
          accessibilityHint="Adds money you have but Paisa did not know about"
        />
      )}

      {source ? (
        <View style={{ gap: 4 }}>
          <Button
            label={`Add ${formatINR(needed)} from ${source.name}`}
            leftIcon={account.type === 'cash' ? 'bank' : 'cash'}
            variant="secondary"
            size="lg"
            fullWidth
            disabled={!sourceHasEnough}
            loading={transfer.isPending}
            onPress={() => void addFromSource()}
            accessibilityHint={`Moves ${formatINR(needed)} from ${source.name} into ${account.name}`}
          />
          <Text variant="caption" tone="tertiary" align="center">
            {sourceHasEnough
              ? `${source.name} has ${formatINR(source.balance)}`
              : `${source.name} has only ${formatINR(Math.max(0, source.balance))}`}
          </Text>
        </View>
      ) : null}

      {error ? (
        <Text variant="caption" tone="negative">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
