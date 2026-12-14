import { View } from 'react-native';

import { useAccounts } from '@/api';
import { Card, Icon, Text } from '@/components/ui';
import { useUiStore } from '@/store/uiStore';
import { useTheme } from '@/theme';
import { formatINR } from '@/utils/currency';

import { HOLDS_MONEY, TopUpChoices } from './TopUpChoices';

/**
 * Shown while Cash or a bank account is below ₹0, with the same two ways out as
 * the expense sheet: add the money, or bring it in from the bank.
 *
 * Mostly this is history from before the app checked balances — an account
 * that opened at ₹0 and was spent from — and it should take one tap to fix.
 * Renders nothing when every account is fine.
 */
export function NegativeBalanceCard() {
  const theme = useTheme();
  const showToast = useUiStore((state) => state.showToast);
  const { data: accounts = [] } = useAccounts();

  const short = accounts.find((entry) => HOLDS_MONEY.has(entry.type) && entry.balance < 0);
  if (!short) return null;

  const needed = -short.balance;

  return (
    <Card
      variant="outlined"
      radius="xl"
      padding="lg"
      style={{ borderColor: theme.colors.negative }}
      accessibilityLabel={`${short.name} is below zero by ${formatINR(needed)}`}
    >
      <View style={{ gap: theme.spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <Icon name="alertCircle" size={18} color={theme.colors.negative} strokeWidth={2.1} />
          <Text variant="label" style={{ flex: 1, minWidth: 0 }}>
            {`${short.name} is at −${formatINR(needed)}`}
          </Text>
        </View>
        <Text variant="bodySm" tone="secondary">
          {`You spent more than ${short.name} had. Add ${formatINR(needed)} to bring it back to ₹0.`}
        </Text>
        <TopUpChoices
          // Remounted per account, so a second short account starts clean.
          key={short.id}
          account={short}
          accounts={accounts}
          needed={needed}
          onDone={(topped) =>
            showToast({ message: `${topped.name} is back above ₹0`, tone: 'success' })
          }
        />
      </View>
    </Card>
  );
}
