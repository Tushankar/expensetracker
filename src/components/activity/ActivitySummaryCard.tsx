import { View } from 'react-native';

import type { DailySpend } from '@/api/types';
import { DailyBars } from '@/components/charts/DailyBars';
import { Icon, PillButton, Text, withAlpha } from '@/components/ui';
import { useTheme } from '@/theme';
import type { PeriodSummary } from '@/types/models';
import { formatINR, percentChange } from '@/utils/currency';
import { dailyExpense, dayKeys, shortDayLabel, todayIndex } from '@/utils/dailySeries';

export type ActivitySummaryCardProps = {
  summary: PeriodSummary;
  /**
   * The server's daily buckets for the same period. Optional: until they arrive
   * the card shows its figures without the strip.
   */
  daily?: readonly DailySpend[];
  /** Opens the period picker. Omit it and the label is plain text. */
  onPeriodPress?: () => void;
};

/**
 * The period's money at the top of Activity, set like a statement: the total
 * and its change, the period day by day, then money in, money out and the net.
 *
 * Every figure is exact. The totals are the server's summary and the bars are
 * its daily buckets, both over the whole period, so neither depends on how far
 * the list below has been scrolled.
 *
 * The period control lives on the card because it changes these figures; in the
 * toolbar it crushed the type chips beside it.
 */
export function ActivitySummaryCard({ summary, daily, onPeriodPress }: ActivitySummaryCardProps) {
  const theme = useTheme();

  const delta = percentChange(summary.spent, summary.previousSpent);
  const spendingUp = (delta ?? 0) > 0;
  const deltaColor = spendingUp ? theme.colors.heroNegative : theme.colors.heroPositive;

  const keys = daily ? dayKeys(summary.from, summary.to) : [];
  const values = daily ? dailyExpense(daily, keys) : [];
  const today = daily ? todayIndex(keys) : -1;
  const elapsed = today >= 0 ? today + 1 : 0;
  const average = elapsed > 0 ? Math.round(summary.spent / elapsed) : 0;
  const showBars = daily !== undefined && keys.length >= 2 && today >= 0;

  return (
    <View
      style={{
        borderRadius: theme.radius.xl,
        padding: theme.spacing.xl,
        backgroundColor: theme.colors.heroSurface,
        borderWidth: theme.layout.hairline,
        borderColor: theme.colors.heroBorder,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
        <Text
          variant="labelSm"
          color={theme.colors.heroTextMuted}
          style={{ flex: 1, minWidth: 0 }}
          numberOfLines={1}
        >
          Total spent
        </Text>
        {onPeriodPress ? (
          <PillButton
            label={summary.label}
            leftIcon="calendar"
            rightIcon="chevronDown"
            onHero
            accessibilityLabel={`Period, ${summary.label}`}
            accessibilityHint="Changes the period shown"
            onPress={onPeriodPress}
            style={{ flexShrink: 1 }}
          />
        ) : (
          <Text variant="caption" color={theme.colors.heroTextMuted} numberOfLines={1}>
            {summary.label}
          </Text>
        )}
      </View>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-end',
          flexWrap: 'wrap',
          columnGap: theme.spacing.md,
          rowGap: theme.spacing.xs,
          marginTop: theme.spacing.sm,
        }}
      >
        <Text
          variant="display"
          color={theme.colors.heroText}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
        >
          {formatINR(summary.spent)}
        </Text>

        {delta !== null ? (
          <View
            accessible
            accessibilityLabel={`Spending ${spendingUp ? 'up' : 'down'} ${Math.abs(delta).toFixed(
              0,
            )} percent versus the previous period`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 3,
                paddingHorizontal: 7,
                paddingVertical: 2,
                borderRadius: theme.radius.xs,
                backgroundColor: withAlpha(deltaColor, 0.14),
              }}
            >
              <Icon
                name={spendingUp ? 'trendingUp' : 'trendingDown'}
                size={12}
                color={deltaColor}
                strokeWidth={2.2}
              />
              <Text variant="caption" color={deltaColor} maxFontSizeMultiplier={1.3}>
                {`${Math.abs(delta).toFixed(0)}%`}
              </Text>
            </View>
            <Text variant="caption" color={theme.colors.heroTextMuted} numberOfLines={1}>
              vs last period
            </Text>
          </View>
        ) : null}
      </View>

      {showBars ? (
        <View style={{ marginTop: theme.spacing.lg, gap: theme.spacing.sm }}>
          <DailyBars
            values={values}
            highlight={today}
            average={average}
            accessibilityLabel={`Daily spending, averaging ${formatINR(average)} a day`}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.md }}>
            <Text variant="caption" color={theme.colors.heroTextMuted} style={{ fontSize: 11 }}>
              {shortDayLabel(keys[0])}
            </Text>
            <Text variant="caption" color={theme.colors.heroTextMuted} style={{ fontSize: 11 }} numberOfLines={1}>
              {`Average ${formatINR(average)} a day`}
            </Text>
            <Text variant="caption" color={theme.colors.heroTextMuted} style={{ fontSize: 11 }}>
              {shortDayLabel(keys[keys.length - 1])}
            </Text>
          </View>
        </View>
      ) : null}

      {/* Money in, money out and the difference, as one ruled strip. */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'stretch',
          marginTop: theme.spacing.lg,
          paddingTop: theme.spacing.lg,
          borderTopWidth: theme.layout.hairline,
          borderTopColor: theme.colors.heroTileBorder,
        }}
      >
        <Figure label="Money in" value={formatINR(summary.income)} color={theme.colors.heroPositive} />
        <Rule />
        <Figure label="Money out" value={formatINR(summary.spent)} color={theme.colors.heroText} />
        <Rule />
        <Figure
          label="Net"
          value={formatINR(summary.saved, { signed: true })}
          color={summary.saved < 0 ? theme.colors.heroNegative : theme.colors.heroPositive}
        />
      </View>

      {/* Transfers move money without spending it, so they sit outside the figures
          entirely: visible, but never folded into either one. */}
      {summary.transferred > 0 ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            marginTop: theme.spacing.lg,
            paddingTop: theme.spacing.md,
            borderTopWidth: theme.layout.hairline,
            borderTopColor: theme.colors.heroTileBorder,
          }}
        >
          <Icon name="repeat" size={12} color={theme.colors.heroTextMuted} strokeWidth={2.2} />
          <Text variant="caption" color={theme.colors.heroTextMuted} numberOfLines={1}>
            {`${formatINR(summary.transferred)} moved between your accounts`}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** One column of the strip: a label over its figure. */
function Figure({ label, value, color }: { label: string; value: string; color: string }) {
  const theme = useTheme();

  return (
    <View
      accessible
      accessibilityLabel={`${label}, ${value}`}
      style={{ flex: 1, minWidth: 0, gap: 4, paddingHorizontal: theme.spacing.xs }}
    >
      <Text variant="caption" color={theme.colors.heroTextMuted} numberOfLines={1}>
        {label}
      </Text>
      <Text variant="amountSm" color={color} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {value}
      </Text>
    </View>
  );
}

function Rule() {
  const theme = useTheme();
  return (
    <View
      style={{
        width: theme.layout.hairline,
        alignSelf: 'stretch',
        backgroundColor: theme.colors.heroTileBorder,
        marginHorizontal: theme.spacing.sm,
      }}
    />
  );
}
