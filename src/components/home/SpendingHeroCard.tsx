import { Pressable, View } from 'react-native';

import type { BudgetProgress } from '@/api/types';
import { CumulativeSpendChart } from '@/components/charts/CumulativeSpendChart';
import { AmountDisplay, Card, Icon, ProgressBar, Text } from '@/components/ui';
import { useTheme, withAlpha } from '@/theme';
import type { Paise } from '@/types/models';
import { formatINR, percentChange } from '@/utils/currency';
import { tapFeedback } from '@/utils/haptics';

export type SpendingHeroCardProps = {
  /** Spending in the selected period, from the server's summary. */
  spent: Paise;
  /** The same window immediately before, for the change chip. */
  previousSpent: Paise;
  /** "Spent in September", "Spent this week". */
  headline: string;
  /** What the change is measured against: "last month", "last week". */
  comparisonLabel: string;
  /** Opens the period sheet. */
  onPeriodPress: () => void;
  /**
   * The month's overall budget, as the budget service reports it. Null when none
   * is set — the card then offers to set one instead of inventing a target.
   */
  budget: BudgetProgress | null;
  /**
   * Names the budget's month when it is not the period on screen — a week's
   * spending sits over September's budget, and the label has to say so.
   */
  budgetMonth?: string;
  /** Days left in the budget's month, counting today. Null outside the current month. */
  daysLeft: number | null;
  onBudgetPress: () => void;
  /**
   * Day-by-day running totals for this period and the one before, from the
   * server's daily buckets. Null while they load or when the window is too
   * short to draw (a single day).
   */
  trend?: SpendTrendLine | null;
};

export type SpendTrendLine = {
  current: readonly number[];
  previous: readonly number[];
  totalDays: number;
  startLabel: string;
  endLabel: string;
  /** Legend names: "This month", "Last month". */
  currentLabel: string;
  previousLabel: string;
};

/**
 * Home's headline: what went out, in one large figure, and how that sits against
 * the month's budget.
 *
 * Every number here is read, not worked out. The figure is the server's summary
 * for the period; the bar, the percentage and "left" are the budget service's own
 * `spent`, `percent` and `remaining` — the same values the Budgets tab shows — so
 * the two screens can never disagree about how much is left.
 *
 * The headline is the period control. Tapping "Spent in September" opens the
 * range sheet, which is where every window the dashboard supports lives; a row of
 * chips above the card would say the same thing louder than the figure.
 */
export function SpendingHeroCard({
  spent,
  previousSpent,
  headline,
  comparisonLabel,
  onPeriodPress,
  budget,
  budgetMonth,
  daysLeft,
  onBudgetPress,
  trend,
}: SpendingHeroCardProps) {
  const theme = useTheme();

  const delta = percentChange(spent, previousSpent);
  const under = (delta ?? 0) <= 0;
  const deltaColor = under ? theme.colors.positive : theme.colors.negative;
  const deltaText =
    delta === null
      ? null
      : Math.round(Math.abs(delta)) === 0
        ? `Level with ${comparisonLabel}`
        : `${Math.round(Math.abs(delta))}% ${under ? 'under' : 'over'} ${comparisonLabel}`;

  return (
    <Card variant="hero" radius="xxl" padding={22}>
      {/* The headline and the change chip share a line where they fit and the
          chip drops beneath where they do not — both are sentences, and cutting
          either one to "Spent in Septem…" says nothing. */}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          columnGap: theme.spacing.sm,
          rowGap: theme.spacing.xs,
        }}
      >
        <Pressable
          onPress={() => {
            tapFeedback();
            onPeriodPress();
          }}
          accessibilityRole="button"
          accessibilityLabel={`${headline}. Change period`}
          accessibilityHint="Opens the period picker"
          hitSlop={10}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            maxWidth: '100%',
            minHeight: 32,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Text
            variant="labelSm"
            color={theme.colors.heroTextMuted}
            numberOfLines={1}
            style={{ flexShrink: 1 }}
          >
            {headline}
          </Text>
          <Icon name="chevronDown" size={14} color={theme.colors.heroTextMuted} strokeWidth={2} />
        </Pressable>

        {deltaText ? (
          <View
            accessible
            accessibilityLabel={deltaText}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: theme.radius.pill,
              backgroundColor: withAlpha(deltaColor, 0.14),
              borderWidth: theme.layout.hairline,
              borderColor: withAlpha(deltaColor, 0.26),
              maxWidth: '100%',
            }}
          >
            <Icon
              name={under ? 'trendingDown' : 'trendingUp'}
              size={12}
              color={deltaColor}
              strokeWidth={2.2}
            />
            <Text
              variant="caption"
              color={deltaColor}
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
            >
              {deltaText}
            </Text>
          </View>
        ) : null}
      </View>

      <AmountDisplay
        value={spent}
        size="hero"
        color={theme.colors.heroText}
        accessibilityLabel={`${headline}, ${formatINR(spent, { showPaise: true })}`}
        style={{ marginTop: theme.spacing.md }}
      />

      {trend ? <TrendBlock trend={trend} cap={budget && !budgetMonth ? budget.amount : null} /> : null}

      <View style={{ marginTop: theme.spacing.lg }}>
        {budget ? (
          <BudgetLine
            budget={budget}
            budgetMonth={budgetMonth}
            daysLeft={daysLeft}
            onPress={onBudgetPress}
          />
        ) : (
          <Pressable
            onPress={() => {
              tapFeedback();
              onBudgetPress();
            }}
            accessibilityRole="button"
            accessibilityLabel="No monthly budget set. Set one"
            accessibilityHint="Opens budgets"
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.spacing.sm,
              minHeight: 44,
              paddingHorizontal: theme.spacing.md,
              borderRadius: theme.radius.md,
              backgroundColor: pressed ? theme.glass.pressed : theme.colors.heroTile,
              borderWidth: theme.layout.hairline,
              borderColor: theme.colors.heroTileBorder,
            })}
          >
            <Icon name="gauge" size={16} color={theme.colors.brandText} strokeWidth={2} />
            <Text
              variant="caption"
              color={theme.colors.heroTextMuted}
              numberOfLines={1}
              style={{ flex: 1, minWidth: 0 }}
            >
              {`No budget for ${budgetMonth ?? 'this month'} yet`}
            </Text>
            <Text variant="labelSm" tone="brand">
              Set one
            </Text>
            <Icon name="chevronRight" size={14} color={theme.colors.brandText} strokeWidth={2} />
          </Pressable>
        )}
      </View>
    </Card>
  );
}

/**
 * The budget rail and its two captions.
 *
 * Colour follows the budget's own state — accent while on track, orange past the
 * warning line, red once blown — so the bar says the same thing the Budgets tab
 * would, at a glance.
 */
function BudgetLine({
  budget,
  budgetMonth,
  daysLeft,
  onPress,
}: {
  budget: BudgetProgress;
  budgetMonth?: string;
  daysLeft: number | null;
  onPress: () => void;
}) {
  const theme = useTheme();

  const color =
    budget.state === 'exceeded'
      ? theme.colors.negative
      : budget.state === 'warning'
        ? theme.colors.warning
        : theme.colors.brand;

  const percent = Math.round(budget.percent);
  const scope = budgetMonth ? `${budgetMonth} budget` : 'budget';
  const left =
    budget.overBy > 0
      ? `${formatINR(budget.overBy)} over`
      : `${formatINR(budget.remaining)} left${
          daysLeft !== null ? `, ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}` : ''
        }`;

  return (
    <Pressable
      onPress={() => {
        tapFeedback();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${percent} percent of ${formatINR(budget.amount)} ${scope} used, ${left}`}
      accessibilityHint="Opens budgets"
      hitSlop={6}
      style={({ pressed }) => ({ gap: theme.spacing.sm, opacity: pressed ? 0.8 : 1 })}
    >
      <ProgressBar value={budget.amount > 0 ? budget.spent / budget.amount : 0} color={color} height={8} />
      {/* Two captions that wrap onto two lines on the narrowest phones rather
          than both being cut short. */}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          columnGap: theme.spacing.md,
          rowGap: 2,
        }}
      >
        <Text variant="caption" color={theme.colors.heroTextMuted} numberOfLines={1}>
          {`${percent}% of ${formatINR(budget.amount)} ${scope}`}
        </Text>
        <Text
          variant="caption"
          color={budget.overBy > 0 ? theme.colors.negative : theme.colors.heroTextMuted}
          numberOfLines={1}
        >
          {left}
        </Text>
      </View>
    </Pressable>
  );
}

/**
 * The running-total chart and its axis: the period's first and last day at the
 * ends, the legend between them.
 */
function TrendBlock({ trend, cap }: { trend: SpendTrendLine; cap: number | null }) {
  const theme = useTheme();
  const spentSoFar = trend.current[trend.current.length - 1] ?? 0;
  const before = trend.previous[Math.min(trend.current.length, trend.previous.length) - 1] ?? 0;

  return (
    <View style={{ marginTop: theme.spacing.lg, gap: theme.spacing.sm }}>
      <CumulativeSpendChart
        current={trend.current}
        previous={trend.previous}
        totalDays={trend.totalDays}
        cap={cap}
        accessibilityLabel={`${formatINR(spentSoFar)} so far, against ${formatINR(
          before,
        )} by the same day ${trend.previousLabel.toLowerCase()}`}
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
        <Text variant="caption" color={theme.colors.heroTextMuted} style={{ fontSize: 11 }}>
          {trend.startLabel}
        </Text>
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            justifyContent: 'center',
            alignItems: 'center',
            gap: theme.spacing.md,
          }}
        >
          <LegendKey color={theme.colors.brand} label={trend.currentLabel} />
          <LegendKey color={withAlpha(theme.colors.heroTextMuted, 0.6)} label={trend.previousLabel} />
        </View>
        <Text variant="caption" color={theme.colors.heroTextMuted} style={{ fontSize: 11 }}>
          {trend.endLabel}
        </Text>
      </View>
    </View>
  );
}

function LegendKey({ color, label }: { color: string; label: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 12, height: 2, borderRadius: 1, backgroundColor: color }} />
      <Text
        variant="caption"
        color={theme.colors.heroTextMuted}
        numberOfLines={1}
        style={{ fontSize: 11 }}
        maxFontSizeMultiplier={1.2}
      >
        {label}
      </Text>
    </View>
  );
}
