import { Fragment } from 'react';
import { View } from 'react-native';

import type { BudgetProgress, BudgetSummary } from '@/api/types';
import { BudgetRow, stateColor } from '@/components/budgets/BudgetRow';
import {
  Badge,
  Button,
  Card,
  Divider,
  Icon,
  ProgressBar,
  SectionHeader,
  Text,
  type IconName,
} from '@/components/ui';
import { useTheme } from '@/theme';
import { formatINR } from '@/utils/currency';

export type BudgetSnapshotProps = {
  summary: BudgetSummary;
  monthLabel: string;
  onSeeAll: () => void;
  onCreate: () => void;
};

/** How many category budgets the dashboard shows before deferring to the tab. */
const PREVIEW_COUNT = 3;

/**
 * Budget progress, abridged for the dashboard.
 *
 * With no caps set this is the one block on Home that has to sell something, so
 * it gets the hero treatment. With caps set it gets out of the way: three rows,
 * worst first, and a link to the tab that owns the detail.
 */
export function BudgetSnapshot({
  summary,
  monthLabel,
  onSeeAll,
  onCreate,
}: BudgetSnapshotProps) {
  const theme = useTheme();

  const hasAny = summary.overall !== null || summary.categories.length > 0;
  const preview = summary.categories.slice(0, PREVIEW_COUNT);
  const remaining = summary.categories.length - preview.length;

  if (!hasAny) {
    return (
      <View>
        <SectionHeader title="Budgets" actionLabel="Create" onActionPress={onCreate} />

        {/* The same hero glass as the spending card at the top of Home: this is
            the one block here that has to offer something, so it gets the
            screen's most present surface — and the ambient light behind the
            glass does the work the slab's own gradient and bloom used to. */}
        <Card variant="hero" radius="xl" padding="xl">
          <View
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
          >
            <Badge label="Smart budgeting" tone="brand" />
            <Text variant="caption" color={theme.colors.heroTextMuted}>
              {monthLabel}
            </Text>
          </View>

          <Text
            variant="titleDisplay"
            color={theme.colors.heroText}
            style={{ marginTop: theme.spacing.lg, fontSize: 28, lineHeight: 34 }}
          >
            Decide where the month goes
          </Text>
          <Text
            variant="bodySm"
            color={theme.colors.heroTextMuted}
            style={{ marginTop: theme.spacing.xs, lineHeight: 20 }}
          >
            Set a cap and Paisa watches the pace: a nudge at 80%, a flag if you
            cross it, and a safe daily figure in between.
          </Text>

          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: theme.spacing.xs,
              marginTop: theme.spacing.lg,
            }}
          >
            <HeroChip icon="bellAlert" label="80% alerts" />
            <HeroChip icon="gauge" label="Daily pace" />
            <HeroChip icon="shieldCheck" label="Category caps" />
          </View>

          <Button
            label="Set your first cap"
            onPress={onCreate}
            variant="brand"
            size="lg"
            fullWidth
            leftIcon="plus"
            style={{ marginTop: theme.spacing.xl }}
          />
        </Card>
      </View>
    );
  }

  return (
    <View>
      <SectionHeader title="Budgets" actionLabel="See all" onActionPress={onSeeAll} />

      <Card padding={0} radius="xl">
        <View style={{ paddingHorizontal: theme.spacing.lg }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.spacing.sm,
              paddingTop: theme.spacing.md,
            }}
          >
            <Text variant="caption" tone="tertiary" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
              {monthLabel}
            </Text>
            {summary.totals.unbudgetedSpend > 0 ? (
              <Text variant="caption" tone="tertiary" numberOfLines={1}>
                {`${formatINR(summary.totals.unbudgetedSpend)} uncapped`}
              </Text>
            ) : null}
          </View>

          {summary.overall ? (
            <>
              <OverallLine budget={summary.overall} />
              {preview.length > 0 ? <Divider /> : null}
            </>
          ) : null}

          {preview.map((budget, index) => (
            <Fragment key={`budget-snap-${budget.id || index}-${index}`}>
              {index > 0 ? <Divider /> : null}
              <BudgetRow budget={budget} />
            </Fragment>
          ))}

          {remaining > 0 ? (
            <Text
              variant="caption"
              tone="tertiary"
              align="center"
              style={{ paddingBottom: theme.spacing.md }}
            >
              {`${remaining} more ${remaining === 1 ? 'budget' : 'budgets'}`}
            </Text>
          ) : (
            <View style={{ height: theme.spacing.xs }} />
          )}
        </View>
      </Card>
    </View>
  );
}

/**
 * The month's ceiling as a figure over a bar: spent, of what, and what is left,
 * read in one pass. Category caps follow as ordinary rows.
 */
function OverallLine({ budget }: { budget: BudgetProgress }) {
  const theme = useTheme();
  const color = stateColor(budget.state, theme);
  const over = budget.overBy > 0;
  return (
    <View
      accessible
      accessibilityLabel={`Monthly budget, ${formatINR(budget.spent)} of ${formatINR(budget.amount)}, ${
        over ? `${formatINR(budget.overBy)} over` : `${formatINR(budget.remaining)} left`
      }`}
      style={{ paddingTop: theme.spacing.sm, paddingBottom: theme.spacing.lg, gap: theme.spacing.sm }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, flexShrink: 1 }}>
          <Text variant="amountDisplay" numberOfLines={1} style={{ fontSize: 26, lineHeight: 32 }}>
            {formatINR(budget.spent)}
          </Text>
          <Text variant="caption" tone="tertiary" numberOfLines={1}>
            {`of ${formatINR(budget.amount)}`}
          </Text>
        </View>
        <Text
          variant="caption"
          color={over ? theme.colors.negative : theme.colors.textSecondary}
          numberOfLines={1}
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {`${budget.percent}% used`}
        </Text>
      </View>
      <ProgressBar
        value={budget.amount > 0 ? Math.min(1, budget.spent / budget.amount) : 0}
        color={color}
        height={6}
        trackColor={theme.colors.surfaceStrong}
      />
      <Text variant="caption" tone="tertiary" numberOfLines={1}>
        {over ? `${formatINR(budget.overBy)} over the monthly budget` : `${formatINR(budget.remaining)} left this month`}
      </Text>
    </View>
  );
}

function HeroChip({ icon, label }: { icon: IconName; label: string }) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 10,
        height: 28,
        borderRadius: theme.radius.pill,
        backgroundColor: theme.colors.heroTile,
        borderWidth: theme.layout.hairline,
        borderColor: theme.colors.heroTileBorder,
      }}
    >
      <Icon name={icon} size={13} color={theme.colors.brandText} strokeWidth={2} />
      <Text variant="caption" color={theme.colors.heroText}>
        {label}
      </Text>
    </View>
  );
}
