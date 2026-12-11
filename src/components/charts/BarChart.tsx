import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { GlassFill, Gloss, Text } from '@/components/ui';
import { useTheme } from '@/theme';

/** Wide enough for "May", "30" or "7 Sep" at caption size. */
const LABEL_WIDTH = 36;

export type Bar = {
  label: string;
  value: number;
  sublabel?: string;
  isPeak?: boolean;
};

export type BarChartProps = {
  data: readonly Bar[];
  color: string;
  /**
   * The selected bar's own fill. Lets a chart draw every bar as quiet glass and
   * only the one being read in the accent. Defaults to `color`.
   */
  selectedColor?: string;
  /**
   * Fill for the period's peak bar. `null` draws the peak like any other bar —
   * for a chart that already highlights something else, where two emphases
   * would compete. Defaults to the warning colour.
   */
  peakColor?: string | null;
  height?: number;
  /** Space between bars. Drop it to 3–4 for the thumbnail charts on stat tiles. */
  gap?: number;
  barRadius?: number;
  /** Maximum width of a single bar so few bars don't stretch into massive blocks. */
  maxBarWidth?: number;
  /** Show subtle background track pills behind each bar. */
  showTrack?: boolean;
  /**
   * Frame the selected bar's channel in accent glass. Off when the selected bar
   * is already in the accent itself, where a gold frame round a gold bar is the
   * same statement made twice.
   */
  selectedTrack?: boolean;
  /** Show the label row under the bars. */
  showLabels?: boolean;
  /**
   * Show every Nth label (plus the last and the selected one). For bars whose
   * labels are wider than the bars — "7 Sep" under a quarter of weekly bars.
   */
  labelEvery?: number;
  /** Currently selected/highlighted bar index. */
  selectedIndex?: number | null;
  /** Callback when a bar is pressed. */
  onSelectIndex?: (index: number) => void;
  /** Screen-reader summary; the bars themselves carry no labels. */
  accessibilityLabel?: string;
  /** Formats each bar's value for the accessibility summary. */
  formatValue?: (value: number) => string;
};

/**
 * Vertical bars in glass tracks, with interactive selection.
 *
 * Each bar sits inside a recessed pill of the same material as everything else on
 * the card, so a quiet day is an empty channel rather than a void — you can see
 * the slot the bar would have filled. Selecting one swaps its channel for accent
 * glass, which is the only colour change in the whole chart and therefore
 * unmissable.
 *
 * The bars themselves keep their category hue and take the light over the top of
 * it: lit along the cap, shaded at the foot. A chart of forty backdrop filters
 * would cost far more than it showed, so none of these blur.
 */
export function BarChart({
  data,
  color,
  selectedColor,
  peakColor,
  height = 96,
  gap,
  barRadius = 5,
  maxBarWidth = 32,
  showTrack = true,
  selectedTrack = true,
  showLabels = true,
  labelEvery,
  selectedIndex,
  onSelectIndex,
  accessibilityLabel,
  formatValue,
}: BarChartProps) {
  const theme = useTheme();
  const max = Math.max(...data.map((bar) => bar.value), 1);
  const barGap = gap ?? (data.length > 20 ? 3 : data.length > 10 ? 5 : theme.spacing.sm);

  const summary =
    accessibilityLabel ??
    data
      .map((bar) => `${bar.label}: ${formatValue ? formatValue(bar.value) : bar.value}`)
      .join(', ');

  const fewBars = data.length <= 4;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={summary}>
      {/* Chart Bars Area */}
      <View
        style={{
          height,
          flexDirection: 'row',
          alignItems: 'flex-end',
          justifyContent: fewBars ? 'center' : 'space-between',
          gap: barGap,
        }}
      >
        {data.map((bar, index) => {
          const isSelected = selectedIndex === index;
          const hasValue = bar.value > 0;
          const barHeight = hasValue ? Math.max(8, (bar.value / max) * height) : 3;
          const barOpacity = isSelected
            ? 1
            : hasValue
              ? 0.7 + (bar.value / max) * 0.3
              : 0.25;
          const peakFill = peakColor === undefined ? theme.colors.warning : peakColor;
          const fill = isSelected
            ? (selectedColor ?? color)
            : bar.isPeak && peakFill
              ? peakFill
              : color;

          return (
            <Pressable
              key={`${bar.label}-${index}`}
              onPress={() => onSelectIndex?.(index)}
              accessibilityRole="button"
              accessibilityLabel={`${bar.label}, ${formatValue ? formatValue(bar.value) : bar.value}`}
              style={{
                flex: fewBars ? undefined : 1,
                width: fewBars ? maxBarWidth : undefined,
                maxWidth: maxBarWidth,
                height: '100%',
                justifyContent: 'flex-end',
                alignItems: 'center',
              }}
            >
              {/* The channel the bar grows in. */}
              <View
                style={{
                  width: '100%',
                  height: '100%',
                  borderRadius: barRadius,
                  justifyContent: 'flex-end',
                  overflow: 'hidden',
                }}
              >
                {isSelected && selectedTrack ? (
                  <GlassFill
                    tone="brand"
                    radius={barRadius}
                    rimColor={theme.colors.brand}
                    sheen={false}
                  />
                ) : showTrack ? (
                  <GlassFill tone="ultraThin" radius={barRadius} sheen={false} />
                ) : null}

                <GrowingBar
                  height={barHeight}
                  opacity={barOpacity}
                  color={fill}
                  radius={barRadius}
                  index={index}
                />
              </View>
            </Pressable>
          );
        })}
      </View>

      {/* Label Row */}
      {showLabels && data.length > 0 ? (
        <View
          style={{
            flexDirection: 'row',
            justifyContent: fewBars ? 'center' : 'space-between',
            gap: barGap,
            marginTop: theme.spacing.sm,
          }}
        >
          {data.map((bar, index) => {
            const isSelected = selectedIndex === index;
            // For dense charts (>14 bars), only show sparse labels (start, end, intervals of 5 or 7, or selected)
            const last = index === data.length - 1;
            // A regular tick this close to the last label would print on top of
            // it ("30" and "31" read as "3031"), so it gives way to the end.
            const crowdsLast = !last && data.length - 1 - index < 3;
            // The same goes for the selected bar's label, which always shows:
            // a tick beside it ("10" next to a selected "11") reads as "1011".
            // Only on a sparse axis; when every label shows, each has room.
            const crowdsSelected =
              (labelEvery !== undefined || data.length > 14) &&
              !isSelected &&
              selectedIndex !== null &&
              selectedIndex !== undefined &&
              Math.abs(index - selectedIndex) < 3;
            const shouldShow =
              isSelected ||
              (!crowdsSelected &&
                (last ||
                  (labelEvery
                    ? index % labelEvery === 0 && !crowdsLast
                    : data.length <= 14 ||
                      index === 0 ||
                      (data.length <= 31 && (index + 1) % 5 === 0 && !crowdsLast))));

            return (
              <View
                key={`${bar.label}-${index}`}
                style={{
                  flex: fewBars ? undefined : 1,
                  width: fewBars ? maxBarWidth : undefined,
                  maxWidth: maxBarWidth,
                  height: 16,
                }}
              >
                {/* Anchored at the bar's centre, a fixed width wider than the bar:
                    thirty bars leave each one about 8dp, and a label held to that
                    reads "1…" for "15" and "M…" for "May". Absolutely placed, so
                    the web — which caps a one-line label at its parent's width —
                    lays it out the same as the phone. Only every fifth label shows
                    on a dense chart, so neighbours never meet. */}
                <View style={{ position: 'absolute', top: 0, left: '50%', width: LABEL_WIDTH, marginLeft: -LABEL_WIDTH / 2 }}>
                  <Text
                    variant="caption"
                    tone={isSelected ? 'primary' : 'tertiary'}
                    align="center"
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.1}
                    style={{
                      fontSize: data.length > 15 ? 10 : 11,
                      lineHeight: 16,
                      // A heavier family rather than `fontWeight`: each Host Grotesk weight
                      // is its own face, and Android swaps a custom font for the
                      // system one when asked for a weight it was not loaded as.
                      fontFamily: isSelected ? theme.fontFamily.semibold : theme.fontFamily.medium,
                      color: isSelected ? theme.colors.brandText : undefined,
                      opacity: shouldShow ? 1 : 0,
                    }}
                  >
                    {bar.label}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

/**
 * One bar, growing from the axis with a smooth entrance animation.
 */
function GrowingBar({
  height,
  opacity,
  color,
  radius,
  index,
}: {
  height: number;
  opacity: number;
  color: string;
  radius: number;
  index: number;
}) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();

  const grown = useSharedValue(reduceMotion ? height : 0);

  useEffect(() => {
    grown.value = reduceMotion
      ? height
      : withDelay(
          Math.min(index, 12) * 25,
          withTiming(height, { duration: 380, easing: theme.easing.decelerate }),
        );
  }, [grown, height, index, reduceMotion, theme.easing.decelerate]);

  const style = useAnimatedStyle(() => ({ height: grown.value }));

  return (
    <Animated.View
      style={[
        style,
        {
          width: '100%',
          borderRadius: radius,
          backgroundColor: color,
          opacity,
          overflow: 'hidden',
        },
      ]}
    >
      <Gloss radius={radius} />
    </Animated.View>
  );
}
