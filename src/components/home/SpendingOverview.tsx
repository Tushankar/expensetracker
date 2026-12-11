import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { DonutChart } from '@/components/charts';
import { toIconName } from '@/components/icons/registry';
import {
  CategoryTile,
  AmountDisplay,
  Card,
  EmptyState,
  Icon,
  MerchantAvatar,
  SectionHeader,
  Text,
  withAlpha,
} from '@/components/ui';
import { merchantDomain } from '@/data/merchants';
import { distinctSliceColors, layout, useTheme } from '@/theme';
import type { CategorySlice, Paise } from '@/types/models';
import { formatINR, percentChange } from '@/utils/currency';
import { tapFeedback } from '@/utils/haptics';

/** Widest a figure can be inside the ring's hole without touching the stroke. */
const HOLE_WIDTH = 116;

const RING_SIZE = 184;
const RING_THICKNESS = 24;

/**
 * Inner width at which the ring and the category list can sit side by side.
 *
 * Below it they stack: a 184dp ring beside a column narrow enough to truncate
 * "Entertainment" is worse than the same two things in sequence.
 */
const SIDE_BY_SIDE_MIN = 430;

/**
 * From ten thousand up the total in the hole is the short form — "₹45.2K", as the
 * design sets it. A five-figure total is too wide to trust to the hole (and
 * `fit` shrinks anything that still is), and the exact figure is on the spending card at the
 * top of Home and on every category card beside the ring.
 */
const COMPACT_FROM: Paise = 10_000_00;

export type SpendingOverviewProps = {
  spent: Paise;
  /** Largest first. Anything past the fifth is already folded into "Others". */
  breakdown: readonly CategorySlice[];
  /** The previous period's spend, for the change inside the ring. */
  previousSpent?: Paise;
  /** The period the split covers, e.g. "1–30 September". */
  periodLabel?: string;
  /** Opens the period picker from the header control. */
  onPeriodPress?: () => void;
  onSeeAll?: () => void;
  onCategoryPress?: (categoryKey: string, categoryLabel: string) => void;
};

/**
 * Where the period's money went.
 *
 * One chart and one list, both driven by the same server-side aggregation over
 * the whole period — not by whichever page of transactions happens to be loaded.
 * That is why changing the period re-queries instead of re-filtering: a "6
 * months" view that quietly summarised the most recent 25 rows would be worse
 * than no view at all.
 *
 * The block owns its own title and period control rather than sitting under a
 * section header, because both belong to the figures inside it. Each category is
 * a card rather than a list row: a name, its group, its share, its amount and a
 * proportion bar is more than a row's worth of content, and cramming it into one
 * line is what made the earlier version unreadable.
 *
 * Amounts sit beside the percentages because a share without a figure is not
 * actionable — "Food, 32%" does not tell you whether to worry.
 */
export function SpendingOverview({
  spent,
  breakdown,
  previousSpent,
  periodLabel,
  onPeriodPress,
  onSeeAll,
  onCategoryPress,
}: SpendingOverviewProps) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  // The category being inspected. Tapping a slice or a row picks it; tapping it
  // again, or the hole, goes back to the total.
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  // The width the card's contents actually get, not the window's: gutters and the
  // card's own padding are both taken out before the layout decision is made.
  const innerWidth =
    Math.min(width, layout.maxContentWidth) - layout.screenGutter * 2 - theme.spacing.xl * 2;
  const sideBySide = innerWidth >= SIDE_BY_SIDE_MIN;

  // Every slice in its category's own colour, the same fill as the category's
  // tile in the list below, so the ring and the rows key to each other without
  // a legend. Repeats of one group's colour are stepped apart.
  const sliceColors = distinctSliceColors(breakdown.map((slice) => slice.color));
  const segments = breakdown.map((slice, index) => ({
    key: slice.key,
    share: slice.share,
    color: sliceColors[index] ?? slice.color,
    label: slice.label,
    group: slice.group,
    icon: slice.icon,
    percent: Math.round(slice.share * 100),
    amount: slice.amount,
  }));

  const delta =
    previousSpent === undefined || previousSpent === 0 ? null : percentChange(spent, previousSpent);
  const spendingUp = (delta ?? 0) > 0;

  const selected = segments.find((segment) => segment.key === selectedKey) ?? null;
  const toggle = (key: string) => setSelectedKey((current) => (current === key ? null : key));

  const countLabel = `${segments.length} ${segments.length === 1 ? 'category' : 'categories'}`;

  if (spent === 0 || segments.length === 0) {
    return (
      <View>
        <SectionHeader
          title="Where it went"
          actionLabel={onSeeAll ? 'See all' : undefined}
          onActionPress={onSeeAll}
        />
        <Card radius="xl" padding="lg">
          <EmptyState
            icon="pieChart"
            title="Nothing spent yet"
            description="Once you record an expense, the split lands here."
          />
        </Card>
      </View>
    );
  }

  return (
    <View>
      {/* The same section heading as every other block on Home — title, and the
          way through to the full list — rather than a louder title of its own
          inside the card. */}
      <SectionHeader
        title="Where it went"
        actionLabel={onSeeAll ? 'See all' : undefined}
        onActionPress={onSeeAll}
      />
      <Card radius="xl" padding="xl" style={styles.clip}>
        <Header periodLabel={periodLabel} onPeriodPress={onPeriodPress} />

        <View
          style={{
            flexDirection: sideBySide ? 'row' : 'column',
            alignItems: 'center',
            gap: theme.spacing.xl,
          }}
        >
          <View style={{ width: RING_SIZE, height: RING_SIZE }}>
            <DonutChart
              segments={segments}
              size={RING_SIZE}
              thickness={RING_THICKNESS}
              gradientId="spendingSplit"
              selectedKey={selected?.key ?? null}
              onSelect={setSelectedKey}
              accessibilityLabel={`Spending split: ${segments
                .map((segment) => `${segment.label} ${segment.percent}%`)
                .join(', ')}`}
            >
              {selected ? (
                <View style={{ alignItems: 'center', gap: 2, maxWidth: HOLE_WIDTH }}>
                  <Text
                    variant="caption"
                    tone="secondary"
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.15}
                  >
                    {selected.label}
                  </Text>
                  <AmountDisplay
                    value={selected.amount}
                    size="display"
                    compact={selected.amount >= COMPACT_FROM}
                    showPaise={false}
                    align="center"
                    accessibilityLabel={`${selected.label} ${formatINR(selected.amount)}`}
                    fit={HOLE_WIDTH}
                    style={{ maxWidth: HOLE_WIDTH }}
                  />
                  <Text variant="caption" tone="tertiary" maxFontSizeMultiplier={1.15}>
                    {`${selected.percent}% of spending`}
                  </Text>
                </View>
              ) : (
                <>
                  <Text variant="overline" tone="tertiary" maxFontSizeMultiplier={1.15}>
                    Total spent
                  </Text>
                  <AmountDisplay
                    value={spent}
                    size="display"
                    compact={spent >= COMPACT_FROM}
                    showPaise={false}
                    align="center"
                    accessibilityLabel={`Total spent ${formatINR(spent)}`}
                    fit={HOLE_WIDTH}
                    style={{ maxWidth: HOLE_WIDTH }}
                  />

                  {delta !== null ? (
                    <View style={{ alignItems: 'center', gap: 2, marginTop: 6 }}>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 3,
                          paddingHorizontal: 7,
                          paddingVertical: 2,
                          borderRadius: theme.radius.pill,
                          backgroundColor: withAlpha(
                            spendingUp ? theme.colors.negative : theme.colors.positive,
                            0.16,
                          ),
                        }}
                      >
                        <Icon
                          name={spendingUp ? 'trendingUp' : 'trendingDown'}
                          size={11}
                          color={spendingUp ? theme.colors.negative : theme.colors.positive}
                          strokeWidth={2.4}
                        />
                        <Text
                          variant="caption"
                          color={spendingUp ? theme.colors.negative : theme.colors.positive}
                          maxFontSizeMultiplier={1.2}
                        >
                          {`${spendingUp ? '+' : '−'}${Math.abs(delta).toFixed(0)}%`}
                        </Text>
                      </View>
                      <Text variant="caption" tone="tertiary" maxFontSizeMultiplier={1.15}>
                        vs last period
                      </Text>
                    </View>
                  ) : null}
                </>
              )}
            </DonutChart>
          </View>

          <View
            style={{
              flex: sideBySide ? 1 : undefined,
              // Stacked, the cards take the full width; beside the ring they centre
              // on it rather than stretching to the row's height.
              alignSelf: sideBySide ? 'auto' : 'stretch',
            }}
          >
            {segments.map((segment, index) => (
              <CategoryCard
                key={`cat-card-${segment.key || segment.label || index}-${index}`}
                label={segment.label}
                group={segment.group}
                icon={segment.icon}
                amount={segment.amount}
                percent={segment.percent}
                share={segment.share}
                color={segment.color}
                first={index === 0}
                selected={segment.key === selected?.key}
                dimmed={selected !== null && segment.key !== selected.key}
                onPress={() => toggle(segment.key)}
                onOpen={
                  onCategoryPress ? () => onCategoryPress(segment.key, segment.label) : undefined
                }
              />
            ))}
          </View>
        </View>

        <FooterStrip
          countLabel={countLabel}
          detail={
            sideBySide
              ? `Your spending across ${countLabel}${periodLabel ? ` in ${periodLabel}` : ''}.`
              : periodLabel
                ? `Across ${periodLabel}`
                : 'This period'
          }
        />
      </Card>
    </View>
  );
}

/**
 * The line under the section heading: what the card shows, and the period it
 * covers — which is also the control that changes it.
 */
function Header({
  periodLabel,
  onPeriodPress,
}: {
  periodLabel?: string;
  onPeriodPress?: () => void;
}) {
  const theme = useTheme();

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        marginBottom: theme.spacing.xl,
      }}
    >
      <Text variant="bodySm" tone="secondary" numberOfLines={2} style={{ flex: 1, minWidth: 0 }}>
        A breakdown of your spending
      </Text>
      {periodLabel ? <PeriodControl label={periodLabel} onPress={onPeriodPress} compact /> : null}
    </View>
  );
}

/** The period button in the header. Matches the pill on the balance card. */
function PeriodControl({
  label,
  onPress,
  compact = false,
}: {
  label: string;
  onPress?: () => void;
  /** Tightens the control so the heading beside it keeps its line on a phone. */
  compact?: boolean;
}) {
  const theme = useTheme();

  const body = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: compact ? 5 : 6,
        height: compact ? 34 : 40,
        paddingHorizontal: compact ? theme.spacing.sm + 2 : theme.spacing.md,
        borderRadius: theme.radius.sm,
        backgroundColor: theme.colors.surfaceMuted,
        borderWidth: theme.layout.hairline,
        borderColor: theme.colors.border,
      }}
    >
      {/* The glyph gets its own tinted tile, which is what stops the control
          reading as a plain bordered box with text in it. */}
      <View
        style={{
          width: compact ? 22 : 26,
          height: compact ? 22 : 26,
          borderRadius: theme.radius.xs,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.colors.surfaceMuted,
        }}
      >
        <Icon
          name="calendar"
          size={compact ? 12 : 14}
          color={theme.colors.textSecondary}
          strokeWidth={2}
        />
      </View>
      <Text variant="caption" numberOfLines={1}>
        {label}
      </Text>
      {onPress ? (
        <Icon
          name="chevronDown"
          size={compact ? 13 : 14}
          color={theme.colors.textTertiary}
          strokeWidth={2}
        />
      ) : null}
    </View>
  );

  if (!onPress) return body;

  return (
    <Pressable
      onPress={() => {
        tapFeedback();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`Period, ${label}`}
      accessibilityHint="Changes the period this breakdown covers"
      hitSlop={6}
      style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1, flexShrink: 1 })}
    >
      {body}
    </Pressable>
  );
}

/**
 * One category, as a ledger row: graphite glyph, name and group, the amount
 * with its share beneath, and a thin bar. The bar is the only place the
 * category's colour appears, because it is the key back to its arc in the ring;
 * the glyph and the numbers stay neutral so the list does not turn into a row of
 * sweets.
 */
function CategoryCard({
  label,
  group,
  icon,
  amount,
  percent,
  share,
  color,
  first = false,
  selected = false,
  dimmed = false,
  onPress,
  onOpen,
}: {
  label: string;
  group?: string;
  icon?: string;
  amount: Paise;
  percent: number;
  share: number;
  color: string;
  first?: boolean;
  /** This row is the one picked on the ring: it shows the way into its transactions. */
  selected?: boolean;
  /** Another row is picked, so this one steps back. */
  dimmed?: boolean;
  /** Picks this category on the ring. */
  onPress: () => void;
  /** Opens Activity filtered to this category. */
  onOpen?: () => void;
}) {
  const theme = useTheme();
  const domain = merchantDomain(label);

  const accessibilityLabel = [label, group, formatINR(amount), `${percent} percent of this period`]
    .filter(Boolean)
    .join(', ');

  return (
    <View
      style={{
        borderTopWidth: first ? 0 : theme.layout.hairline,
        borderTopColor: theme.colors.divider,
        opacity: dimmed ? 0.5 : 1,
      }}
    >
      <Pressable
        onPress={() => {
          tapFeedback();
          onPress();
        }}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ selected }}
        accessibilityHint={selected ? 'Shows the total again' : 'Shows this category on the chart'}
        style={({ pressed }) => ({
          gap: theme.spacing.sm,
          paddingVertical: theme.spacing.md,
          opacity: pressed ? 0.75 : 1,
        })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
          {/* A real brand mark when the label names one, the same lookup the
              transaction rows use; otherwise the category's own glyph. */}
          {domain ? (
            <MerchantAvatar name={label} domain={domain} size={36} />
          ) : (
            <CategoryTile icon={toIconName(icon)} color={color} size="sm" />
          )}

          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {/* The key back to this category's slice of the ring. A category
                  tile already is that key; a brand mark is not, so it gets one. */}
              {domain ? (
                <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: color }} />
              ) : null}
              <Text variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>
                {label}
              </Text>
            </View>
            {group ? (
              <Text variant="caption" tone="tertiary" numberOfLines={1}>
                {group}
              </Text>
            ) : null}
          </View>

          <View style={{ alignItems: 'flex-end', gap: 2 }}>
            <Text variant="amountSm" numberOfLines={1}>
              {formatINR(amount)}
            </Text>
            <Text
              variant="caption"
              tone="tertiary"
              numberOfLines={1}
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {`${percent}%`}
            </Text>
          </View>
        </View>

        <View
          style={{
            height: 4,
            borderRadius: 2,
            backgroundColor: theme.colors.surfaceStrong,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              // Floored so a tiny slice is still a bar, but never rounded up.
              width: `${Math.min(100, Math.max(2, share * 100))}%`,
              height: '100%',
              borderRadius: 2,
              backgroundColor: color,
            }}
          />
        </View>
      </Pressable>

      {selected && onOpen ? (
        <Pressable
          onPress={() => {
            tapFeedback();
            onOpen();
          }}
          accessibilityRole="link"
          accessibilityLabel={`See ${label} transactions`}
          hitSlop={6}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: theme.spacing.md,
            paddingHorizontal: theme.spacing.md,
            minHeight: 40,
            borderRadius: theme.radius.md,
            backgroundColor: pressed ? theme.colors.surfaceStrong : theme.colors.surfaceMuted,
            borderWidth: theme.layout.hairline,
            borderColor: theme.colors.border,
          })}
        >
          <Text variant="labelSm" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
            {`See ${label} transactions`}
          </Text>
          <Icon name="chevronRight" size={16} color={theme.colors.textSecondary} strokeWidth={2} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Closing strip: what the split covers, and the way through to the full list. */
function FooterStrip({
  countLabel,
  detail,
  onSeeAll,
}: {
  countLabel: string;
  detail: string;
  onSeeAll?: () => void;
}) {
  const theme = useTheme();

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        marginTop: theme.spacing.xl,
        padding: theme.spacing.md,
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.surfaceMuted,
      }}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          width: 40,
          height: 40,
          borderRadius: theme.radius.sm,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.colors.surfaceMuted,
          borderWidth: theme.layout.hairline,
          borderColor: theme.colors.border,
        }}
      >
        <Icon name="barChart" size={19} color={theme.colors.textSecondary} strokeWidth={2} />
      </View>

      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text variant="label" numberOfLines={1}>
          {countLabel}
        </Text>
        <Text variant="caption" tone="tertiary" numberOfLines={2}>
          {detail}
        </Text>
      </View>

      {onSeeAll ? (
        <Pressable
          onPress={() => {
            tapFeedback();
            onSeeAll();
          }}
          accessibilityRole="button"
          accessibilityLabel="See all transactions"
          hitSlop={8}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            height: 34,
            paddingHorizontal: theme.spacing.md,
            borderRadius: theme.radius.pill,
            backgroundColor: theme.colors.surface,
            borderWidth: theme.layout.hairline,
            borderColor: theme.colors.border,
            opacity: pressed ? 0.75 : 1,
          })}
        >
          <Text variant="caption" numberOfLines={1}>
            See all
          </Text>
          <Icon name="chevronRight" size={13} color={theme.colors.textTertiary} strokeWidth={2.2} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
});
