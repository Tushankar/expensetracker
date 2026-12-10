import { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { Text, decorativeSvgProps } from '@/components/ui';
import { useTheme, withAlpha } from '@/theme';
import { formatCompactINR } from '@/utils/currency';

export type CumulativeSpendChartProps = {
  /** Running total for this period, one point per day up to today. Paise. */
  current: readonly number[];
  /** Running total for the period before, one point per day. Paise. */
  previous: readonly number[];
  /** How many days the period has, so today sits where it belongs on the axis. */
  totalDays: number;
  /** The month's budget, drawn as a dashed cap. Omit when the period is not a month. */
  cap?: number | null;
  height?: number;
  /** Text equivalent, read in place of the drawing. */
  accessibilityLabel: string;
};

const PAD_TOP = 14;
const PAD_BOTTOM = 4;

/**
 * Spending as it accumulated: this period in the accent, the one before as a thin
 * grey line beneath it, and the budget as a dashed cap.
 *
 * The comparison chip above says "2% under last month"; this is that sentence as
 * a picture, day by day, so you can see when the gap opened. Every point is the
 * server's own daily total, summed; nothing is projected forward from today.
 */
export function CumulativeSpendChart({
  current,
  previous,
  totalDays,
  cap,
  height = 92,
  accessibilityLabel,
}: CumulativeSpendChartProps) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);

  const onLayout = (event: LayoutChangeEvent) => {
    const next = Math.round(event.nativeEvent.layout.width);
    if (next !== width) setWidth(next);
  };

  const days = Math.max(2, totalDays);
  const top = Math.max(cap ?? 0, current[current.length - 1] ?? 0, previous[previous.length - 1] ?? 0);
  const max = top > 0 ? top * 1.06 : 1;
  const plot = height - PAD_TOP - PAD_BOTTOM;

  const x = (i: number) => (i / (days - 1)) * width;
  const y = (v: number) => PAD_TOP + plot - (v / max) * plot;

  const line = (series: readonly number[]) =>
    series
      .slice(0, days)
      .map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`)
      .join(' ');

  const currentPath = line(current);
  const lastIndex = Math.min(current.length, days) - 1;
  const area =
    lastIndex >= 0
      ? `${currentPath} L${x(lastIndex).toFixed(1)} ${height} L0 ${height} Z`
      : '';
  const capY = cap && cap > 0 ? y(cap) : null;

  return (
    <View
      onLayout={onLayout}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={{ height }}
    >
      {width > 0 ? (
        <Svg width={width} height={height} {...decorativeSvgProps}>
          {capY !== null ? (
            <Line
              x1={0}
              x2={width}
              y1={capY}
              y2={capY}
              stroke={theme.colors.heroTextMuted}
              strokeOpacity={0.45}
              strokeWidth={1}
              strokeDasharray="3 4"
            />
          ) : null}

          {previous.length > 1 ? (
            <Path
              d={line(previous)}
              fill="none"
              stroke={theme.colors.heroTextMuted}
              strokeOpacity={0.5}
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
          ) : null}

          {area ? <Path d={area} fill={withAlpha(theme.colors.brand, 0.1)} /> : null}
          {current.length > 1 ? (
            <Path
              d={currentPath}
              fill="none"
              stroke={theme.colors.brand}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ) : null}

          {lastIndex >= 0 ? (
            <Circle
              cx={x(lastIndex)}
              cy={y(current[lastIndex] ?? 0)}
              r={4}
              fill={theme.colors.brand}
              stroke={theme.colors.heroSurface}
              strokeWidth={2}
            />
          ) : null}
        </Svg>
      ) : null}

      {capY !== null && cap ? (
        <Text
          variant="caption"
          color={theme.colors.heroTextMuted}
          style={{ position: 'absolute', right: 0, top: Math.max(0, capY - 18), fontSize: 11, lineHeight: 14 }}
          maxFontSizeMultiplier={1.1}
        >
          {`Budget ${formatCompactINR(cap)}`}
        </Text>
      ) : null}
    </View>
  );
}
