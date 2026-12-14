import { LinearGradient } from 'expo-linear-gradient';
import { View } from 'react-native';

import type { BudgetProgress } from '@/api/types';
import { stateColor } from '@/components/budgets/BudgetRow';
import { Badge, GlassFill, Icon, IconButton, Text, type IconName } from '@/components/ui';
import { useTheme } from '@/theme';
import { formatINR } from '@/utils/currency';

export type OverallBudgetHeroProps = {
  budget: BudgetProgress;
  monthLabel: string;
  /** Days left in the month. Zero for a month that has already closed. */
  daysRemaining: number;
  /** Day the month has reached — the whole month once it is in the past. */
  dayOfMonth: number;
  totalDays: number;
  isCurrentMonth: boolean;
  onEdit: () => void;
};

/**
 * The monthly budget, answered in the order people ask about it: how much is
 * left, how much was spent of how much, and how much can I spend a day from here.
 *
 * Plain words only. Earlier versions said "ceiling", "cap", "pace" and "drift";
 * every one of those needed explaining, and a budget that needs explaining is a
 * budget people stop opening.
 */
export function OverallBudgetHero({
  budget,
  monthLabel,
  daysRemaining,
  dayOfMonth,
  totalDays,
  isCurrentMonth,
  onEdit,
}: OverallBudgetHeroProps) {
  const theme = useTheme();
  const accent = stateColor(budget.state, theme);
  const over = budget.state === 'exceeded';

  const filled = Math.min(1, budget.amount > 0 ? budget.spent / budget.amount : 0);

  // What can still be spent per day if the month is to end on budget.
  const perDay =
    isCurrentMonth && daysRemaining > 0 && budget.remaining > 0
      ? Math.floor(budget.remaining / daysRemaining)
      : null;

  // Where spending would be today if the budget were spread evenly. Used only to
  // say "faster" or "slower than planned" — 60% is fine on the 20th and not on
  // the 5th, and only the date can tell those apart.
  const expected = totalDays > 0 ? (budget.amount * dayOfMonth) / totalDays : 0;
  const drift = Math.round(budget.spent - expected);
  const onPlan = Math.abs(drift) < budget.amount * 0.03;

  const tip = !isCurrentMonth
    ? `${monthLabel} is over. This is the final total.`
    : over
      ? 'You have spent more than this month’s budget.'
      : onPlan
        ? 'You are right on plan for this point in the month.'
        : drift > 0
          ? `You are spending faster than planned. Try to stay under ${formatINR(perDay ?? 0)} a day.`
          : `Good going. You have spent ${formatINR(Math.abs(drift))} less than planned so far.`;

  const tipTone = !isCurrentMonth
    ? theme.colors.heroTextMuted
    : over
      ? theme.colors.negative
      : !onPlan && drift > 0
        ? theme.colors.warning
        : theme.colors.positive;

  const statusLabel = over ? 'Over budget' : budget.state === 'warning' ? 'Almost used' : 'On track';
  const statusTone = over ? 'negative' : budget.state === 'warning' ? 'warning' : 'positive';

  return (
    <LinearGradient
      colors={[theme.colors.heroSurface, theme.colors.heroSurfaceEnd]}
      start={{ x: 0, y: 0 }}
      end={{ x: 0.9, y: 1 }}
      style={[
        theme.shadows.md,
        { borderRadius: theme.radius.xl, overflow: 'hidden', padding: theme.spacing.xl },
      ]}
    >
      <GlassFill tone="hero" radius="xl" rimColor={theme.colors.heroBorder} />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
        <Text
          variant="overline"
          color={theme.colors.heroTextMuted}
          style={{ flex: 1, minWidth: 0 }}
          numberOfLines={1}
        >
          {`${monthLabel} budget`}
        </Text>
        <Badge label={statusLabel} tone={statusTone} />
        <IconButton
          name="pencil"
          accessibilityLabel="Edit the monthly budget"
          size="sm"
          color={theme.colors.heroText}
          onPress={onEdit}
          style={{ backgroundColor: theme.colors.heroTile, borderRadius: 18 }}
        />
      </View>

      {/* The answer first: what is left, or by how much it is over. */}
      <View style={{ marginTop: theme.spacing.lg, gap: 2 }}>
        <Text
          variant="h1"
          color={over ? accent : theme.colors.heroText}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          style={{ fontSize: 34, lineHeight: 40 }}
        >
          {over ? formatINR(budget.overBy) : formatINR(budget.remaining)}
        </Text>
        <Text variant="labelSm" color={theme.colors.heroTextMuted}>
          {over ? 'over budget' : 'left to spend'}
        </Text>
      </View>

      <View
        accessible
        accessibilityLabel={`${formatINR(budget.spent)} spent of ${formatINR(budget.amount)}, ${budget.percent} percent`}
        style={{ marginTop: theme.spacing.lg, gap: theme.spacing.sm }}
      >
        <View
          style={{
            height: 10,
            borderRadius: 5,
            overflow: 'hidden',
            backgroundColor: 'rgba(255, 255, 255, 0.10)',
          }}
        >
          <View
            style={{
              width: `${filled * 100}%`,
              height: '100%',
              borderRadius: 5,
              backgroundColor: accent,
            }}
          />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: theme.spacing.md }}>
          <Text variant="caption" color={theme.colors.heroTextMuted} numberOfLines={1}>
            {`${formatINR(budget.spent)} spent of ${formatINR(budget.amount)}`}
          </Text>
          <Text variant="caption" color={theme.colors.heroText} numberOfLines={1}>
            {`${budget.percent}%`}
          </Text>
        </View>
      </View>

      {isCurrentMonth ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'stretch',
            backgroundColor: theme.colors.heroTile,
            borderRadius: theme.radius.lg,
            borderWidth: theme.layout.hairline,
            borderColor: theme.colors.heroTileBorder,
            paddingVertical: theme.spacing.md,
            marginTop: theme.spacing.lg,
          }}
        >
          <Pillar
            icon="wallet"
            label="You can spend"
            value={perDay !== null ? `${formatINR(perDay)} / day` : '₹0 / day'}
          />
          <View
            style={{
              width: theme.layout.hairline,
              alignSelf: 'center',
              height: 28,
              backgroundColor: theme.colors.heroTileBorder,
            }}
          />
          <Pillar
            icon="calendar"
            label="Days left"
            value={`${daysRemaining} ${daysRemaining === 1 ? 'day' : 'days'}`}
          />
        </View>
      ) : null}

      <View
        style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: theme.spacing.md }}
      >
        <View style={{ marginTop: 2 }}>
          <Icon
            name={over ? 'alertCircle' : !isCurrentMonth ? 'calendar' : 'shieldCheck'}
            size={14}
            color={tipTone}
            strokeWidth={2.1}
          />
        </View>
        <Text variant="caption" color={tipTone} style={{ flex: 1, minWidth: 0 }}>
          {tip}
        </Text>
      </View>

      {/* When the alert fires, in rupees, so "80%" never has to be worked out. */}
      {isCurrentMonth && !over ? (
        <View
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: theme.spacing.sm }}
        >
          <Icon name="bellAlert" size={14} color={theme.colors.heroTextMuted} strokeWidth={2} />
          <Text variant="caption" color={theme.colors.heroTextMuted} style={{ flex: 1, minWidth: 0 }}>
            {budget.state === 'warning'
              ? `Alert sent at ${budget.warnAtPercent}%. One more if you go over.`
              : `Alert at ${formatINR(Math.round((budget.amount * budget.warnAtPercent) / 100))} (${budget.warnAtPercent}%). Tap the pencil to change.`}
          </Text>
        </View>
      ) : null}
    </LinearGradient>
  );
}

function Pillar({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label}, ${value}`}
      style={{ flex: 1, alignItems: 'center', gap: 3, paddingHorizontal: 4 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Icon name={icon} size={12} color={theme.colors.heroTextMuted} strokeWidth={2} />
        <Text variant="caption" color={theme.colors.heroTextMuted} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Text
        variant="amountSm"
        color={theme.colors.heroText}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
      >
        {value}
      </Text>
    </View>
  );
}
