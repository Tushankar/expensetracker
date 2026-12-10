import { useMemo, useState } from 'react';
import { View } from 'react-native';

import type { AnalyticsOverview } from '@/api/types';
import { BarChart, type Bar } from '@/components/charts';
import { Card, Text } from '@/components/ui';
import { useTheme, withAlpha } from '@/theme';
import { formatCompactINR, formatINR } from '@/utils/currency';
import { tapFeedback } from '@/utils/haptics';
import { buildSpendTrend, type TrendGranularity } from '@/utils/trend';

export type SpendingTrendCardProps = {
  overview: AnalyticsOverview;
};

const TITLE: Record<TrendGranularity, string> = {
  day: 'Daily spending',
  week: 'Weekly spending',
  month: 'Monthly spending',
};

/**
 * How the period's spending fell across it: a bar per day for a week or a month,
 * per week for a quarter, per month for a year.
 *
 * The bars are quiet glass and only one is gold — today's, or whichever one has
 * been tapped — so the eye goes to "now" first and to the rest second. Tapping a
 * bar reads it out above the chart.
 *
 * Every figure is the server's. The bars are its daily totals laid out on an axis
 * (see `buildSpendTrend`), the average is its own days-elapsed figure, and the
 * total is the period's personal spending.
 */
export function SpendingTrendCard({ overview }: SpendingTrendCardProps) {
  const theme = useTheme();

  const trend = useMemo(
    () =>
      buildSpendTrend({
        from: overview.period.from,
        to: overview.period.to,
        daily: overview.daily ?? [],
      }),
    [overview.period.from, overview.period.to, overview.daily],
  );

  const total = overview.personalExpense ?? overview.totalExpenses;

  // Today's bar by default, then the peak, then the last one.
  const currentIndex = trend.bars.findIndex((bar) => bar.current);
  const defaultIndex =
    currentIndex >= 0 ? currentIndex : (trend.peakIndex ?? Math.max(0, trend.bars.length - 1));

  const [picked, setPicked] = useState<{ key: string; index: number } | null>(null);
  // A pick only holds while it still points at the same bar — switching the
  // period rebuilds the axis, and an index from the old one means nothing.
  const activeIndex =
    picked && trend.bars[picked.index]?.key === picked.key ? picked.index : defaultIndex;
  const active = trend.bars[activeIndex];
  const peak = trend.peakIndex !== null ? trend.bars[trend.peakIndex] : undefined;
  // A day is named by its date ("1 Sep"): a lone "1" or "M" under the peak
  // figure could be any month's first or any Monday.
  const peakName = peak
    ? trend.granularity === 'day'
      ? peak.title.split(' ').slice(1).join(' ')
      : peak.label
    : null;

  const bars: Bar[] = trend.bars.map((bar) => ({ label: bar.label, value: bar.value }));
  const count = bars.length;

  return (
    <Card radius="xxl" padding="xl">
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: theme.spacing.md,
        }}
      >
        <Text variant="h3" numberOfLines={1} style={{ flexShrink: 1 }}>
          {TITLE[trend.granularity]}
        </Text>
        <Text variant="caption" tone="tertiary" numberOfLines={1}>
          {`Avg ${formatINR(overview.averageDailySpend)} / day`}
        </Text>
      </View>

      {/* The bar being read. Held at one line's height so tapping around the
          chart never nudges it up and down. */}
      <View
        accessibilityLiveRegion="polite"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.spacing.sm,
          minHeight: 22,
          marginTop: theme.spacing.md,
        }}
      >
        {active ? (
          <>
            <View
              style={{
                width: 7,
                height: 7,
                borderRadius: 4,
                backgroundColor: active.value > 0 ? theme.colors.brand : theme.colors.textTertiary,
              }}
            />
            <Text variant="caption" tone="secondary" numberOfLines={1} style={{ flexShrink: 1 }}>
              {active.title}
            </Text>
            <Text
              variant="labelSm"
              tone={active.value > 0 ? 'primary' : 'tertiary'}
              numberOfLines={1}
            >
              {active.value > 0 ? formatINR(active.value) : 'No spending'}
            </Text>
            {active.count > 0 ? (
              <Text variant="caption" tone="tertiary" numberOfLines={1}>
                {`· ${active.count} ${active.count === 1 ? 'entry' : 'entries'}`}
              </Text>
            ) : null}
          </>
        ) : null}
      </View>

      {count > 0 ? (
        <View style={{ marginTop: theme.spacing.md }}>
          <BarChart
            data={bars}
            color={withAlpha(theme.colors.textPrimary, 0.22)}
            selectedColor={theme.colors.brand}
            peakColor={null}
            showTrack={false}
            selectedTrack={false}
            height={120}
            barRadius={count <= 12 ? 8 : 4}
            maxBarWidth={count <= 7 ? 34 : count <= 12 ? 22 : count <= 16 ? 16 : 10}
            // Weekly labels are dates ("7 Sep"), wider than a quarter's bars.
            labelEvery={trend.granularity === 'week' && count > 7 ? 2 : undefined}
            selectedIndex={activeIndex}
            onSelectIndex={(index) => {
              tapFeedback();
              const bar = trend.bars[index];
              if (bar) setPicked({ key: bar.key, index });
            }}
            formatValue={formatCompactINR}
            accessibilityLabel={`${TITLE[trend.granularity]}: ${trend.bars
              .map((bar) => `${bar.title} ${formatINR(bar.value)}`)
              .join(', ')}`}
          />
        </View>
      ) : null}

      {/* The period in three figures. Divided by hairlines rather than boxed:
          three tiles of their own made the card read as a form. */}
      <View
        style={{
          flexDirection: 'row',
          marginTop: theme.spacing.lg,
          paddingTop: theme.spacing.md,
          borderTopWidth: theme.layout.hairline,
          borderTopColor: theme.colors.divider,
        }}
      >
        <Stat label="Total spent" value={formatINR(total)} />
        <Stat label="Daily average" value={formatINR(overview.averageDailySpend)} divided />
        <Stat
          label={peakName ? `Peak · ${peakName}` : 'Peak'}
          value={peak ? formatINR(peak.value) : '—'}
          divided
        />
      </View>
    </Card>
  );
}

function Stat({ label, value, divided = false }: { label: string; value: string; divided?: boolean }) {
  const theme = useTheme();

  return (
    <View
      accessible
      accessibilityLabel={`${label}, ${value}`}
      style={{
        flex: 1,
        minWidth: 0,
        gap: 2,
        paddingLeft: divided ? theme.spacing.md : 0,
        borderLeftWidth: divided ? theme.layout.hairline : 0,
        borderLeftColor: theme.colors.divider,
      }}
    >
      <Text variant="caption" tone="tertiary" numberOfLines={1}>
        {label}
      </Text>
      <Text
        variant="labelSm"
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {value}
      </Text>
    </View>
  );
}
