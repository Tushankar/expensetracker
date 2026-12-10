import { Pressable, View } from 'react-native';

import { AmountDisplay, Card, Icon, Text } from '@/components/ui';
import { useTheme } from '@/theme';
import type { PeriodSummary } from '@/types/models';
import { formatINR } from '@/utils/currency';

export type SavingsCardProps = {
  summary: PeriodSummary;
  onPress?: () => void;
};

/** The rate a savings figure is usually measured against. */
const HEALTHY_RATE = 20;

/**
 * Savings as a figure, a rate and a bar. The bar is the period's income split
 * into what was kept and what went out, with a tick at the 20% most guidance
 * aims for, so the rate has something to be read against without a paragraph
 * explaining it. Earned and spent sit underneath as the two inputs.
 */
export function SavingsCard({ summary, onPress }: SavingsCardProps) {
  const theme = useTheme();

  const rate = summary.income > 0 ? summary.saved / summary.income : 0;
  const overspent = summary.saved < 0;
  const percent = Math.round(Math.abs(rate) * 100);
  const accent = overspent ? theme.colors.negative : theme.colors.positive;
  const kept = overspent ? 1 : Math.min(1, Math.max(0, rate));
  const noIncome = summary.income <= 0;
  const note = noIncome
    ? overspent
      ? 'No income recorded, so all of it is spending'
      : 'No income recorded this period'
    : overspent
    ? `Spending ran ${percent}% past what came in`
    : percent >= HEALTHY_RATE
      ? `${percent}% kept, above the ${HEALTHY_RATE}% target`
      : `${percent}% kept, under the ${HEALTHY_RATE}% target`;

  return (
    <Card radius="xl" padding="lg">
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text variant="label">{overspent ? 'Overspent this period' : 'Saved this period'}</Text>
        <Text
          variant="caption"
          color={noIncome ? theme.colors.textTertiary : accent}
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {noIncome ? 'No income yet' : `${overspent ? '-' : ''}${percent}% of income`}
        </Text>
      </View>

      <AmountDisplay
        value={Math.abs(summary.saved)}
        size="display"
        showPaise={false}
        accessibilityLabel={`${overspent ? 'Overspent' : 'Saved'} ${formatINR(Math.abs(summary.saved))}`}
        style={{ marginTop: theme.spacing.sm }}
      />

      {/* Income split into kept and spent, with the target marked on the track. */}
      <View
        accessible
        accessibilityLabel={note}
        style={{ marginTop: theme.spacing.lg, gap: theme.spacing.xs }}
      >
        <View
          style={{
            height: 8,
            borderRadius: 4,
            overflow: 'hidden',
            backgroundColor: theme.colors.surfaceStrong,
          }}
        >
          <View
            style={{ width: `${kept * 100}%`, height: '100%', borderRadius: 4, backgroundColor: accent }}
          />
          {noIncome ? null : (
            <View
              style={{
                position: 'absolute',
                left: `${HEALTHY_RATE}%`,
                top: 0,
                bottom: 0,
                width: 2,
                backgroundColor: theme.colors.background,
              }}
            />
          )}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text variant="caption" tone="tertiary" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
            {note}
          </Text>
        </View>
      </View>

      <View
        style={{
          flexDirection: 'row',
          marginTop: theme.spacing.lg,
          paddingTop: theme.spacing.md,
          borderTopWidth: theme.layout.hairline,
          borderTopColor: theme.colors.divider,
        }}
      >
        <Figure label="Earned" value={formatINR(summary.income)} />
        <View style={{ width: theme.layout.hairline, backgroundColor: theme.colors.divider }} />
        <Figure label="Spent" value={formatINR(summary.spent)} inset />
        {onPress ? (
          <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel="See this period's transactions"
            hitSlop={8}
            style={({ pressed }) => ({
              alignSelf: 'center',
              padding: theme.spacing.xs,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Icon name="chevronRight" size={18} color={theme.colors.textTertiary} />
          </Pressable>
        ) : null}
      </View>
    </Card>
  );
}

function Figure({ label, value, inset = false }: { label: string; value: string; inset?: boolean }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 2, paddingLeft: inset ? theme.spacing.lg : 0 }}>
      <Text variant="caption" tone="tertiary" numberOfLines={1}>
        {label}
      </Text>
      <Text variant="amountSm" numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}
