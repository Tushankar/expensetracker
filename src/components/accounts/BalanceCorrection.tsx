import { useState } from 'react';
import { View } from 'react-native';

import { errorMessage, useSetAccountBalance, type Account } from '@/api';
import { Button, Input, Text } from '@/components/ui';
import { useTheme } from '@/theme';
import { RUPEE, paiseToRupeeInput, rupeesToPaise } from '@/utils/currency';
import { errorFeedback, successFeedback } from '@/utils/haptics';

export type BalanceCorrectionProps = {
  account: Account;
  /** Called with the saved account once the new balance is stored. */
  onSaved?: (account: Account) => void;
  /** Wording above the field. Defaults to asking what is in the account now. */
  label?: string;
  /** Pre-fills the field, in paise. */
  initial?: number;
  submitLabel?: string;
};

/**
 * "How much is actually in here?" — one field and a Save.
 *
 * Every account starts at ₹0 and most people never type in an opening balance,
 * so this is where Cash and the bank account get their real figure. It sets the
 * balance as counted; the transactions already recorded stay as they are.
 */
export function BalanceCorrection({
  account,
  onSaved,
  label,
  initial,
  submitLabel = 'Save balance',
}: BalanceCorrectionProps) {
  const theme = useTheme();
  const setBalance = useSetAccountBalance();
  const [value, setValue] = useState(() =>
    initial !== undefined && initial > 0 ? paiseToRupeeInput(initial) : '',
  );
  const [error, setError] = useState<string>();

  async function save() {
    if (setBalance.isPending) return;
    const paise = rupeesToPaise(value);
    if (value.trim() === '' || paise < 0) {
      setError('Enter how much is in it right now');
      errorFeedback();
      return;
    }
    try {
      const saved = await setBalance.mutateAsync({ id: account.id, balance: paise });
      successFeedback();
      onSaved?.(saved);
    } catch (cause) {
      errorFeedback();
      setError(errorMessage(cause));
    }
  }

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <Input
        label={label ?? `How much is in ${account.name} right now?`}
        placeholder="0"
        prefix={RUPEE}
        value={value}
        onChangeText={(next) => {
          setValue(next);
          setError(undefined);
        }}
        keyboardType="decimal-pad"
        returnKeyType="done"
        onSubmitEditing={() => void save()}
        error={error}
      />
      <Button
        label={submitLabel}
        variant="brand"
        size="md"
        fullWidth
        loading={setBalance.isPending}
        onPress={() => void save()}
      />
      <Text variant="caption" tone="tertiary">
        Your past entries stay as they are. Only the balance changes.
      </Text>
    </View>
  );
}
