import { useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, G, LinearGradient, Stop } from 'react-native-svg';

import { GlassSurface, svgRotateProps } from '@/components/ui';
import { useTheme, type GlassTone } from '@/theme';

/** How far the ring turns as it settles, in degrees. */
const SWEEP_DEGREES = 50;
const SWEEP_DURATION = 700;

export type DonutSegment = {
  key: string;
  /** 0–1. Shares should sum to ~1; anything past a full turn is simply not drawn. */
  share: number;
  color: string;
  /** Used only for the screen-reader summary. */
  label?: string;
};

export type DonutChartProps = {
  segments: readonly DonutSegment[];
  size: number;
  thickness?: number;
  /**
   * Grades each arc from its own colour into a deeper tone of it. Flat arcs read
   * as a chart; graded ones read as a dial, which is what this is being used as.
   */
  gradient?: boolean;
  /** Rounds the ends of every arc. See the note on `capLoss` below. */
  rounded?: boolean;
  /** Rendered in the hole — usually a total and a caption. */
  children?: ReactNode;
  /**
   * Material for the disc behind that hole. `none` leaves it open.
   *
   * A ring drawn straight onto the ambient field has a window in the middle of it,
   * and a total sitting in that window has nothing to sit on. The disc gives the
   * figure a surface and makes the ring read as a dial cut into glass.
   */
  centerTone?: GlassTone | 'none';
  accessibilityLabel?: string;
  /** Unique within a screen — SVG gradient ids are document-global. */
  gradientId?: string;
  /**
   * Sweep the ring into place when it mounts and whenever its shares change, so
   * switching the period visibly redraws the split instead of snapping. Off under
   * Reduce Motion regardless.
   */
  animate?: boolean;
  /** The segment being inspected; the rest dim back so it stands out. */
  selectedKey?: string | null;
  /**
   * Makes the ring tappable. Called with the key of the segment under the tap,
   * or null for a tap in the hole, which clears the selection.
   */
  onSelect?: (key: string | null) => void;
};

/** Visual breathing room between segments, in degrees of arc. */
const GAP_DEGREES = 2;

/**
 * Ring chart for the spending split.
 *
 * Drawn as one stroked circle per segment using dash offsets rather than wedge
 * paths: no arc maths, no rounding seams between neighbours, and every segment
 * shares one radius so the ring stays perfectly circular.
 *
 * The ring itself is glass: a translucent track, a lit hairline along its outer
 * edge and a fainter one along the inner, and a disc of the same material filling
 * the hole. Those two hairlines are what turn a flat band of colour into a tube
 * with a thickness — the same trick every other surface in the app uses along its
 * top edge, bent into a circle.
 */
export function DonutChart({
  segments,
  size,
  thickness = 14,
  gradient = false,
  rounded = false,
  children,
  centerTone = 'thin',
  accessibilityLabel,
  gradientId = 'donut',
  animate = true,
  selectedKey = null,
  onSelect,
}: DonutChartProps) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const still = !animate || reduceMotion;

  /**
   * The sweep: the ring turns the last few degrees into place while it resolves.
   *
   * Applied to the SVG only, never to the glass disc in the hole — fading a native
   * glass view stops it rendering as glass, and the disc has no need to move.
   * Re-run when the split itself changes, keyed on the shares, so a refetch that
   * returns the same numbers does not redraw anything.
   */
  const sweep = useSharedValue(still ? 1 : 0);
  const shape = segments.map((segment) => segment.share.toFixed(4)).join('|');

  useEffect(() => {
    if (still) {
      sweep.value = 1;
      return;
    }
    sweep.value = 0;
    sweep.value = withTiming(1, { duration: SWEEP_DURATION, easing: theme.easing.decelerate });
  }, [shape, still, sweep, theme.easing.decelerate]);

  const sweepStyle = useAnimatedStyle(() => ({
    opacity: sweep.value,
    transform: [
      { rotate: `${(sweep.value - 1) * SWEEP_DEGREES}deg` },
      { scale: 0.92 + sweep.value * 0.08 },
    ],
  }));

  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const gap = (GAP_DEGREES / 360) * circumference;

  // Half a point inside each face of the band, so the hairline sits on the edge
  // rather than straddling it and going soft.
  const outerEdge = radius + thickness / 2 - 0.5;
  const innerEdge = radius - thickness / 2 + 0.5;
  const holeSize = Math.max(0, (radius - thickness / 2) * 2);

  const summary =
    accessibilityLabel ??
    segments
      .map((segment) => `${segment.label ?? segment.key} ${Math.round(segment.share * 100)}%`)
      .join(', ');

  /**
   * Which segment a tap landed on, from its angle around the centre. Measured
   * clockwise from twelve o'clock, the same origin the arcs are drawn from, so
   * the hit areas are exactly the arcs. A tap inside the hole returns null.
   */
  const handlePress = (event: GestureResponderEvent) => {
    if (!onSelect) return;
    // Native gives the point inside the view as locationX/Y; the web build hands
    // over the DOM event, where the same point is offsetX/Y.
    const point = event.nativeEvent as { locationX?: number; locationY?: number } & {
      offsetX?: number;
      offsetY?: number;
    };
    const localX = point.locationX ?? point.offsetX;
    const localY = point.locationY ?? point.offsetY;
    if (localX === undefined || localY === undefined) return;
    const x = localX - size / 2;
    const y = localY - size / 2;
    const distance = Math.hypot(x, y);
    if (distance < radius - thickness / 2 - 6) {
      onSelect(null);
      return;
    }
    const turn = (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1;
    let edge = 0;
    for (const segment of segments) {
      edge += Math.max(0, segment.share);
      if (turn <= edge) {
        onSelect(segment.key === selectedKey ? null : segment.key);
        return;
      }
    }
  };

  let consumed = 0;

  return (
    <View
      // Tappable rings hand focus to the press layer, which carries its own label.
      accessible={!onSelect}
      accessibilityRole={onSelect ? undefined : 'image'}
      accessibilityLabel={summary}
      style={{ width: size, height: size }}
    >
      {centerTone === 'none' || holeSize <= 0 ? null : (
        <View style={[StyleSheet.absoluteFill, styles.center, styles.noTouch]}>
          <GlassSurface
            tone={centerTone}
            radius={holeSize / 2}
            sheen={false}
            // The ring already draws a hairline along its inner edge, which is
            // exactly where this disc ends. A second one would double it.
            rim={false}
            style={{ width: holeSize, height: holeSize }}
          />
        </View>
      )}

      <Animated.View style={[StyleSheet.absoluteFill, styles.noTouch, sweepStyle]}>
        <Svg width={size} height={size}>
          {gradient ? (
            <Defs>
              {segments.map((segment, index) => (
                <LinearGradient
                  key={`donut-grad-${segment.key || segment.label || index}-${index}`}
                  id={`${gradientId}-${segment.key}`}
                  x1="0"
                  y1="0"
                  x2="1"
                  y2="1"
                >
                  <Stop offset="0" stopColor={segment.color} stopOpacity={1} />
                  {/* Dimmed rather than darkened: there is no colour-mixing helper
                      here, and over a near-black card a lowered alpha of the same
                      hue is the deeper tone of it. */}
                  <Stop offset="1" stopColor={segment.color} stopOpacity={0.55} />
                </LinearGradient>
              ))}
            </Defs>
          ) : null}

          {/* -90° puts the first segment at twelve o'clock. */}
          <G {...svgRotateProps(-90, size / 2, size / 2)}>
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              stroke={theme.glass.thin.fill}
              strokeWidth={thickness}
              fill="none"
            />

            {segments.map((segment, index) => {
              const length = Math.max(0, segment.share) * circumference;
              const start = consumed;
              consumed += length;

              if (length <= 0) return null;

              /**
               * The arc this segment may occupy: its own share, less the separator.
               * Everything below has to fit inside it exactly, because a segment that
               * draws past its slot runs over its neighbour — and the last one wraps
               * around to overlap the first, which is precisely the seam this used to
               * show at twelve o'clock.
               */
              const available = Math.max(0, length - gap);

              /**
               * A round cap is a half-disc of the stroke's own width hanging off each
               * end of the dash, so a rounded arc always draws one full stroke width
               * longer than its dash. A segment narrower than the stroke therefore
               * cannot carry full-width caps at all — so it keeps the round shape and
               * gives up width instead, becoming a smaller dot centred on the same
               * radius. Thinner than the ring, but never longer than its share.
               */
              const width = rounded ? Math.min(thickness, available) : thickness;
              const dash = rounded
                ? Math.max(available - width, 0.01)
                : // A butt-capped sliver still needs a hair of length to render.
                  Math.max(available, 0.5);
              // Round caps grow from the dash's ends, so the dash starts half a
              // width in for the arc to still begin where the share does.
              const offset = -start - (rounded ? width / 2 : 0);

              return (
                <Circle
                  key={`donut-arc-${segment.key || segment.label || index}-${index}`}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  stroke={gradient ? `url(#${gradientId}-${segment.key})` : segment.color}
                  strokeWidth={width}
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={offset}
                  strokeLinecap={rounded ? 'round' : 'butt'}
                  strokeOpacity={selectedKey && selectedKey !== segment.key ? 0.28 : 1}
                  fill="none"
                />
              );
            })}

            {/* The two edges of the tube. Drawn last so they read on top of every
                segment, and outside the rotated group would land in the same place
                anyway — they are concentric. */}
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={outerEdge}
              stroke={theme.glass.regular.highlight}
              strokeWidth={1}
              fill="none"
            />
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={innerEdge}
              stroke={theme.glass.thin.border}
              strokeWidth={1}
              fill="none"
            />
          </G>
        </Svg>
      </Animated.View>

      {children ? (
        <View style={[StyleSheet.absoluteFill, styles.center, styles.noTouch]}>{children}</View>
      ) : null}

      {onSelect ? (
        <Pressable
          onPress={handlePress}
          accessibilityRole="button"
          accessibilityLabel="Spending split chart"
          accessibilityHint="Tap a segment to see that category"
          style={StyleSheet.absoluteFill}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  noTouch: { pointerEvents: 'none' },
  center: { alignItems: 'center', justifyContent: 'center' },
});
