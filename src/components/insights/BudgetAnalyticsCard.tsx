import { View } from 'react-native';

import type { AnalyticsBudgetStatus, BudgetItem } from '@/api/types';
import { Card, ProgressBar, Text } from '@/components/ui';
import { categoryColor, useTheme } from '@/theme';
import { formatINR } from '@/utils/currency';

export type BudgetAnalyticsCardProps = {
  budgetStatus: AnalyticsBudgetStatus;
};

/**
 * The period's budgets, one pane of glass each.
 *
 * Every figure is the budget service's — spent, budgeted, remaining, percent and
 * state — exactly as the Budgets tab shows them. The bar wears the category's own
 * hue while it is on track and changes to orange or red only when the budget's
 * state says so, so colour only ever means one thing here.
 */
export function BudgetAnalyticsCard({ budgetStatus }: BudgetAnalyticsCardProps) {
  const theme = useTheme();

  const items = budgetStatus.items ?? [];
  if (!budgetStatus.hasBudgets || items.length === 0) {
    return null;
  }

  return (
    <View style={{ gap: theme.spacing.sm }}>
      {items.map((item, index) => (
        <BudgetItemCard key={`budget-status-${item.id || index}-${index}`} item={item} />
      ))}
    </View>
  );
}

function BudgetItemCard({ item }: { item: BudgetItem }) {
  const theme = useTheme();

  const exceeded = item.state === 'exceeded';
  const warning = item.state === 'warning';
  // An overall budget has no category, so it takes the accent.
  const hue = item.color ? categoryColor(item.color, theme.mode) : theme.colors.brand;
  const barColor = exceeded ? theme.colors.negative : warning ? theme.colors.warning : hue;

  const remaining = exceeded
    ? `${formatINR(Math.abs(item.remaining))} over budget`
    : `${formatINR(item.remaining)} left`;

  return (
    <Card variant="outlined" radius="lg" padding="lg">
      <View
        accessible
        accessibilityLabel={`${item.name}, ${formatINR(item.spent)} of ${formatINR(
          item.budgeted,
        )}, ${remaining}, ${item.percent} percent used`}
        style={{ gap: theme.spacing.sm }}
      >
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: theme.spacing.md,
          }}
        >
          <Text variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>
            {item.name}
          </Text>
          <Text
            variant="labelSm"
            tone={exceeded ? 'negative' : 'secondary'}
            numberOfLines={1}
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {`${formatINR(item.spent)} / ${formatINR(item.budgeted)}`}
          </Text>
        </View>

        <ProgressBar value={item.budgeted > 0 ? item.spent / item.budgeted : 0} color={barColor} />

        <View
          style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <Text variant="caption" tone={exceeded ? 'negative' : 'tertiary'} numberOfLines={1}>
            {remaining}
          </Text>
          <Text
            variant="caption"
            color={
              exceeded
                ? theme.colors.negative
                : warning
                  ? theme.colors.warning
                  : theme.colors.textSecondary
            }
          >
            {`${item.percent}% used`}
          </Text>
        </View>
      </View>
    </Card>
  );
}
