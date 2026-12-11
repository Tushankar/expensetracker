import { useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { GlassSurface } from '@/components/ui';
import { categoryGradientEnd, useTheme, type GlassTone } from '@/theme';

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
   * Runs each slice from its own colour a step round the wheel into the next,
   * so the ring reads as one continuous colour wheel. On by default; off draws
   * flat slices.
   */
  gradient?: boolean;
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
  /** The segment being inspected. It eases outward; the rest keep their colour. */
  selectedKey?: string | null;
  /**
   * Makes the ring tappable. Called with the key of the segment under the tap,
   * or null for a tap in the hole, which clears the selection.
   */
  onSelect?: (key: string | null) => void;
};

/** Width of the cut between slices, in dp. Parallel-sided, the same inside and out. */
const GAP = 4;
/** How far an inspected slice moves out from the centre, in dp. */
const LIFT = 5;
/** Softening on every slice corner: a round-joined stroke of this width. */
const CORNER = 5;
const LIFT_DURATION = 280;

const AnimatedPath = Animated.createAnimatedComponent(Path);

type WedgeGeometry = {
  cx: number;
  /** Outer and inner radius of the drawn path, already inset for the corner stroke. */
  ro: number;
  ri: number;
  /** Start and end angle, radians clockwise from twelve o'clock. */
  t1: number;
  t2: number;
  /** Half the cut, plus half the corner stroke: the offset from each slice edge. */
  half: number;
};

/**
 * One slice as an annular sector whose straight sides run parallel to the radius
 * through the slice boundary, offset by half the cut. Offsetting by a distance
 * rather than an angle is what keeps every cut the same width from the hole to
 * the rim, the way a ring cut from one sheet looks.
 *
 * `lift` slides the whole slice out along its centre line.
 */
function wedgePath(g: WedgeGeometry, lift: number): string {
  'worklet';
  const span = g.t2 - g.t1;
  const ao = Math.min(Math.asin(Math.min(1, g.half / g.ro)), span / 2 - 0.0005);
  const ai = Math.min(Math.asin(Math.min(1, g.half / g.ri)), span / 2 - 0.0005);
  const mid = (g.t1 + g.t2) / 2;
  const ox = g.cx + lift * Math.sin(mid);
  const oy = g.cx - lift * Math.cos(mid);
  const at = (r: number, a: number) =>
    `${(ox + r * Math.sin(a)).toFixed(2)} ${(oy - r * Math.cos(a)).toFixed(2)}`;
  const large = span - 2 * ao > Math.PI ? 1 : 0;
  return (
    `M${at(g.ro, g.t1 + ao)}` +
    `A${g.ro} ${g.ro} 0 ${large} 1 ${at(g.ro, g.t2 - ao)}` +
    `L${at(g.ri, g.t2 - ai)}` +
    `A${g.ri} ${g.ri} 0 ${large} 0 ${at(g.ri, g.t1 + ai)}Z`
  );
}

function Wedge({
  geometry,
  fill,
  selected,
  still,
}: {
  geometry: WedgeGeometry;
  fill: string;
  selected: boolean;
  still: boolean;
}) {
  const theme = useTheme();
  const lift = useSharedValue(selected ? 1 : 0);

  useEffect(() => {
    const target = selected ? 1 : 0;
    lift.value = still
      ? target
      : withTiming(target, { duration: LIFT_DURATION, easing: theme.easing.standard });
  }, [selected, still, lift, theme.easing.standard]);

  const animatedProps = useAnimatedProps(() => ({ d: wedgePath(geometry, lift.value * LIFT) }));

  return (
    <AnimatedPath
      animatedProps={animatedProps}
      d={wedgePath(geometry, selected ? LIFT : 0)}
      fill={fill}
      stroke={fill}
      strokeWidth={CORNER}
      strokeLinejoin="round"
    />
  );
}

/**
 * Ring chart for the spending split.
 *
 * Thick slices cut apart by clean, even gaps, each with softened corners and a
 * gradient that runs from its own colour into the next hue round the wheel,
 * so the whole ring reads as one colour wheel rather than a stack of flat bands.
 * Tapping a slice eases it outward; the others keep their full colour, because
 * a dimmed saturated hue over graphite turns to mud.
 */
export function DonutChart({
  segments,
  size,
  thickness = 22,
  gradient = true,
  children,
  centerTone = 'none',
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

  const cx = size / 2;
  // The rim leaves room for an inspected slice to lift without clipping.
  const outer = size / 2 - LIFT;
  const inner = Math.max(4, outer - thickness);
  const holeSize = Math.max(0, inner * 2 - 8);

  const summary =
    accessibilityLabel ??
    segments
      .map((segment) => `${segment.label ?? segment.key} ${Math.round(segment.share * 100)}%`)
      .join(', ');

  /**
   * Which segment a tap landed on, from its angle around the centre. Measured
   * clockwise from twelve o'clock, the same origin the slices are drawn from, so
   * the hit areas are exactly the slices. A tap inside the hole returns null.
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
    const x = localX - cx;
    const y = localY - cx;
    if (Math.hypot(x, y) < inner - 6) {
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

  const TAU = Math.PI * 2;
  const mid = (outer + inner) / 2;
  let consumed = 0;
  const slices = segments.flatMap((segment, index) => {
    const share = Math.max(0, segment.share);
    const t1 = Math.min(consumed, 1) * TAU;
    consumed += share;
    const t2 = Math.min(consumed, 1) * TAU;
    if (t2 - t1 <= 0.001) return [];
    const id = `${gradientId}-${index}`;
    return [
      {
        segment,
        id,
        t1,
        t2,
        geometry: {
          cx,
          ro: outer - CORNER / 2,
          ri: inner + CORNER / 2,
          t1,
          t2,
          half: GAP / 2 + CORNER / 2,
        },
        // The gradient runs along the chord of the slice, start to end, at the
        // middle of the band: on a ring this reads as the colour flowing round.
        from: [cx + mid * Math.sin(t1), cx - mid * Math.cos(t1)],
        to: [cx + mid * Math.sin(t2), cx - mid * Math.cos(t2)],
      },
    ];
  });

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
            style={{ width: holeSize, height: holeSize }}
          />
        </View>
      )}

      <Animated.View style={[StyleSheet.absoluteFill, styles.noTouch, sweepStyle]}>
        <Svg width={size} height={size}>
          {gradient ? (
            <Defs>
              {slices.map((slice) => (
                <LinearGradient
                  key={`grad-${slice.id}`}
                  id={slice.id}
                  gradientUnits="userSpaceOnUse"
                  x1={slice.from[0]}
                  y1={slice.from[1]}
                  x2={slice.to[0]}
                  y2={slice.to[1]}
                >
                  <Stop offset="0" stopColor={slice.segment.color} />
                  <Stop offset="1" stopColor={categoryGradientEnd(slice.segment.color)} />
                </LinearGradient>
              ))}
            </Defs>
          ) : null}

          {slices.map((slice) => (
            <Wedge
              key={`wedge-${slice.id}-${slice.segment.key}`}
              geometry={slice.geometry}
              fill={gradient ? `url(#${slice.id})` : slice.segment.color}
              selected={selectedKey === slice.segment.key}
              still={still}
            />
          ))}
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
