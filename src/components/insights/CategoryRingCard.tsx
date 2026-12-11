import { useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

import type { MetricChange } from '@/api/types';
import { DonutChart } from '@/components/charts';
import { AmountDisplay, Card, EmptyState, Icon, Text } from '@/components/ui';
import { distinctSliceColors, layout, useTheme, withAlpha } from '@/theme';
import type { CategorySlice, Paise } from '@/types/models';
import { formatINR } from '@/utils/currency';
import { tapFeedback } from '@/utils/haptics';

export type CategoryRingCardProps = {
  /** The period's spending — the server's personal expense total. */
  spent: Paise;
  /** Largest first, already folded to the headline count plus "Others". */
  breakdown: readonly CategorySlice[];
  /** The server's own comparison with the previous period. */
  change?: MetricChange;
  /** "1–30 September", "14 Sep – 20 Sep". */
  periodLabel: string;
  onCategoryPress?: (key: string) => void;
};

const RING = 152;
const RING_COMPACT = 132;
const THICKNESS = 22;
/** Inner width at which the ring and the legend sit side by side. */
const SIDE_BY_SIDE_MIN = 300;
/**
 * Ten thousand and up is shown short in the ring's hole — "₹48.2K", as the design
 * has it. Five figures is as wide as the hole takes; `fit` shrinks anything
 * longer. The exact figure is in the legend and the trend card's total.
 */
const COMPACT_FROM: Paise = 10_000_00;

/**
 * Where the period's money went, as a ring and a legend.
 *
 * The shares are the server's aggregation over the whole period — not whatever
 * page of transactions is loaded — folded to five named categories and an
 * "Others" band by the same `toBreakdown` the dashboard uses, so a slice here is
 * the same size as the slice on Home.
 *
 * Each legend row carries the amount beside the share: "Food, 32%" does not tell
 * anyone whether to worry, "₹15,440 · 32%" does.
 */
export function CategoryRingCard({
  spent,
  breakdown,
  change,
  periodLabel,
  onCategoryPress,
}: CategoryRingCardProps) {
  const theme = useTheme();
  const { width } = useWindowDimensions();

  const innerWidth =
    Math.min(width, layout.maxContentWidth) - layout.screenGutter * 2 - theme.spacing.xl * 2;
  const sideBySide = innerWidth >= SIDE_BY_SIDE_MIN;
  const ring = innerWidth >= 330 ? RING : RING_COMPACT;
  const hole = ring - THICKNESS * 2 - 16;
  // The compact ring's hole (~78dp across) holds two lines, not three: a label,
  // figure and share stacked 76dp tall reach the curve at top and bottom and
  // print over the ring. The highlighted legend row carries the share there.
  const roomForShare = ring >= RING;
  // The label sits near the top of the hole, where the circle is narrower.
  const labelWidth = roomForShare ? hole : hole - 12;

  const direction = change?.direction ?? 'flat';
  const percent = change?.percent ?? null;
  const up = direction === 'up';
  const deltaColor = up ? theme.colors.negative : theme.colors.positive;

  // Each slice in its category's own colour, matching the ring on Home and the
  // category tiles everywhere else. Repeats of one group's colour are stepped apart.
  const sliceColors = distinctSliceColors(breakdown.map((slice) => slice.color));
  const slices = breakdown.map((slice, index) => ({
    ...slice,
    color: sliceColors[index] ?? slice.color,
  }));
  // Tapping a slice puts that category in the hole; tapping it again, or the
  // hole itself, goes back to the total.
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const selected = slices.find((slice) => slice.key === selectedKey) ?? null;

  const segments = slices.map((slice) => ({
    key: slice.key,
    share: slice.share,
    color: slice.color,
    label: slice.label,
  }));

  return (
    <Card radius="xxl" padding="xl">
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.spacing.md,
          marginBottom: theme.spacing.lg,
        }}
      >
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text variant="h3" numberOfLines={2}>
            Spending by category
          </Text>
          <Text variant="caption" tone="tertiary" numberOfLines={1}>
            {periodLabel}
          </Text>
        </View>

        {percent !== null && direction !== 'flat' ? (
          <View
            accessible
            accessibilityLabel={`Spending ${up ? 'up' : 'down'} ${Math.round(
              Math.abs(percent),
            )} percent on the previous period`}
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
            }}
          >
            <Icon
              name={up ? 'trendingUp' : 'trendingDown'}
              size={12}
              color={deltaColor}
              strokeWidth={2.2}
            />
            <Text variant="caption" color={deltaColor} maxFontSizeMultiplier={1.2}>
              {`${Math.round(Math.abs(percent))}% vs last`}
            </Text>
          </View>
        ) : null}
      </View>

      {spent === 0 || segments.length === 0 ? (
        <EmptyState
          icon="pieChart"
          title="Nothing spent yet"
          description="Once you record an expense in this period, the split lands here."
        />
      ) : (
        <View
          style={{
            flexDirection: sideBySide ? 'row' : 'column',
            alignItems: 'center',
            gap: theme.spacing.xl,
          }}
        >
          <DonutChart
            segments={segments}
            size={ring}
            thickness={THICKNESS}
            gradientId="insightsRing"
            selectedKey={selected?.key ?? null}
            onSelect={setSelectedKey}
            accessibilityLabel={`Spending by category: ${segments
              .map((segment) => `${segment.label} ${Math.round(segment.share * 100)}%`)
              .join(', ')}`}
          >
            <Text
              variant="caption"
              tone={selected ? 'secondary' : 'tertiary'}
              numberOfLines={1}
              maxFontSizeMultiplier={1.1}
              style={{ maxWidth: labelWidth }}
            >
              {selected ? selected.label : 'Total'}
            </Text>
            <AmountDisplay
              value={selected ? selected.amount : spent}
              size="display"
              compact={(selected ? selected.amount : spent) >= COMPACT_FROM}
              showPaise={false}
              align="center"
              // Held inside the hole; the figure shrinks to fit rather than
              // running into the ring.
              fit={hole}
              style={{ maxWidth: hole }}
            />
            {selected && roomForShare ? (
              <Text variant="caption" tone="tertiary" maxFontSizeMultiplier={1.1}>
                {`${Math.round(selected.share * 100)}%`}
              </Text>
            ) : null}
          </DonutChart>

          <View
            style={{
              flex: sideBySide ? 1 : undefined,
              alignSelf: sideBySide ? 'center' : 'stretch',
              minWidth: 0,
              gap: 2,
            }}
          >
            {slices.map((slice, index) => (
              <LegendRow
                key={`ring-legend-${slice.key || index}-${index}`}
                slice={slice}
                dimmed={selected !== null && slice.key !== selected.key}
                onPress={onCategoryPress ? () => onCategoryPress(slice.key) : undefined}
              />
            ))}
          </View>
        </View>
      )}
    </Card>
  );
}

function LegendRow({
  slice,
  dimmed = false,
  onPress,
}: {
  slice: CategorySlice;
  dimmed?: boolean;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const percent = Math.round(slice.share * 100);
  const label = `${slice.label}, ${formatINR(slice.amount)}, ${percent} percent`;

  const body = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        minHeight: 36,
        opacity: dimmed ? 0.45 : 1,
      }}
    >
      <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: slice.color }} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="labelSm" numberOfLines={1}>
          {slice.label}
        </Text>
        <Text variant="caption" tone="tertiary" numberOfLines={1}>
          {formatINR(slice.amount)}
        </Text>
      </View>
      <Text variant="labelSm" tone="secondary" style={{ fontVariant: ['tabular-nums'] }}>
        {`${percent}%`}
      </Text>
    </View>
  );

  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label}>
        {body}
      </View>
    );
  }

  return (
    <Pressable
      onPress={() => {
        tapFeedback();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Opens your transactions"
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      {body}
    </Pressable>
  );
}
