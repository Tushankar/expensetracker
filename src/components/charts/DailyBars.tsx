import { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';

import { decorativeSvgProps } from '@/components/ui';
import { useTheme } from '@/theme';

export type DailyBarsProps = {
  /** One value per day of the period, in paise. */
  values: readonly number[];
  /** Today's bar, drawn in the accent. -1 for none. */
  highlight: number;
  /** A reference value drawn as a dashed line: the daily average so far. */
  average?: number;
  height?: number;
  accessibilityLabel: string;
};

/**
 * A day-per-bar strip of the period's spending. Quiet bars, today in the accent,
 * the average as a dashed rule, and a stub for days nothing went out so the
 * rhythm of the month stays readable. Days after today are not drawn at all:
 * an empty future is not the same as a day that cost nothing.
 */
export function DailyBars({ values, highlight, average, height = 56, accessibilityLabel }: DailyBarsProps) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);

  const onLayout = (event: LayoutChangeEvent) => {
    const next = Math.round(event.nativeEvent.layout.width);
    if (next !== width) setWidth(next);
  };

  const count = Math.max(1, values.length);
  const gap = count > 45 ? 1 : 2;
  const barWidth = Math.max(1, (width - gap * (count - 1)) / count);
  const max = Math.max(1, ...values, average ?? 0);
  const lastDrawn = highlight >= 0 ? highlight : values.length - 1;
  const avgY = average && average > 0 ? height - (average / max) * height : null;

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
          {values.map((value, index) => {
            if (index > lastDrawn) return null;
            const h = value > 0 ? Math.max(3, (value / max) * height) : 2;
            const isToday = index === highlight;
            return (
              <Rect
                key={index}
                x={index * (barWidth + gap)}
                y={height - h}
                width={barWidth}
                height={h}
                rx={Math.min(2, barWidth / 2)}
                fill={isToday ? theme.colors.brand : theme.colors.heroTextMuted}
                fillOpacity={isToday ? 1 : value > 0 ? 0.42 : 0.16}
              />
            );
          })}
          {avgY !== null ? (
            <Line
              x1={0}
              x2={width}
              y1={avgY}
              y2={avgY}
              stroke={theme.colors.heroTextMuted}
              strokeOpacity={0.55}
              strokeWidth={1}
              strokeDasharray="3 4"
            />
          ) : null}
        </Svg>
      ) : null}
    </View>
  );
}
