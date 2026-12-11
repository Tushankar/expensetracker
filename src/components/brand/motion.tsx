import { useEffect, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Animated, {
  FadeIn,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type EasingFunction,
  type WithTimingConfig,
} from 'react-native-reanimated';
import Svg, { G, Path, Rect } from 'react-native-svg';

import { decorativeSvgProps } from '@/components/ui/svgA11y';
import { easing, useTheme } from '@/theme';

/**
 * The house motion pieces shared by the intro, sign-in and Home: a headline
 * that rises line by line, copy that fades up, the green arrow pill, and the
 * flat shapes that turn a quarter at a time.
 *
 * Reduce Motion is handled the way the rest of the app does it: fades stay,
 * travel goes (slides, zooms, turns). `useTravel()` is 0 under it, and every
 * distance, scale step and rotation is multiplied by it.
 */

/**
 * Reanimated skips any animation under the system's Reduce Motion unless told
 * otherwise. These helpers already drop the travel there (see `useTravel`), so
 * what is left is a fade, and a fade is what Reduce Motion should keep.
 */
const KEEP = ReduceMotion.Never;

export const linear: EasingFunction = (t) => {
  'worklet';
  return t;
};

/** 1 normally, 0 under Reduce Motion: multiply every distance, scale step and turn by it. */
export function useTravel() {
  return useReducedMotion() ? 0 : 1;
}

/** A shared value that eases to `target` whenever it changes. */
export function useTween(
  target: number,
  duration: number,
  ease: WithTimingConfig['easing'] = easing.standard,
) {
  const value = useSharedValue(target);
  useEffect(() => {
    value.value = withTiming(target, { duration, easing: ease, reduceMotion: KEEP });
  }, [duration, ease, target, value]);
  return value;
}

/** One headline line rising out of its own clip, the way a printed line is set. */
export function RevealLine({
  text,
  delay,
  play = true,
  lineHeight,
  textStyle,
}: {
  text: string;
  delay: number;
  play?: boolean;
  lineHeight: number;
  textStyle: StyleProp<TextStyle>;
}) {
  const travel = useTravel();
  const p = useSharedValue(0);
  useEffect(() => {
    if (!play) return;
    p.value = withDelay(
      delay,
      withTiming(1, { duration: 720, easing: easing.decelerate, reduceMotion: KEEP }),
      KEEP,
    );
  }, [delay, play, p]);
  // Under Reduce Motion the line fades in where it stands instead of rising.
  const style = useAnimatedStyle(() =>
    travel
      ? { transform: [{ translateY: (1 - p.value) * lineHeight * 1.1 }] }
      : { opacity: p.value },
  );
  return (
    <View style={{ overflow: 'hidden', height: lineHeight + 2 }}>
      <Animated.Text style={[textStyle, style]} accessible={false}>
        {text}
      </Animated.Text>
    </View>
  );
}

export function FadeUp({
  play = true,
  delay,
  distance = 16,
  children,
  style,
}: {
  play?: boolean;
  delay: number;
  distance?: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const travel = useTravel();
  const p = useSharedValue(0);
  useEffect(() => {
    if (!play) return;
    p.value = withDelay(
      delay,
      withTiming(1, { duration: 480, easing: easing.decelerate, reduceMotion: KEEP }),
      KEEP,
    );
  }, [delay, play, p]);
  const animated = useAnimatedStyle(() => ({
    opacity: p.value,
    transform: [{ translateY: (1 - p.value) * distance * travel }],
  }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

export type ArrowPillProps = {
  label: string;
  onPress: () => void;
  /** Swaps the arrow for a spinner and ignores presses. */
  loading?: boolean;
  disabled?: boolean;
  /** When the knob swings in, in ms after mount. */
  knobDelay?: number;
  height?: number;
  /** The knob's glyph: the arrow, or a check once the step is done. */
  glyph?: 'arrow' | 'check';
  accessibilityLabel?: string;
};

/**
 * The brand pill with a dark knob carrying the arrow: the one forward action
 * on the intro and sign-in. The label cross-fades when it changes.
 */
export function ArrowPill({
  label,
  onPress,
  loading = false,
  disabled = false,
  knobDelay = 900,
  height = 64,
  glyph = 'arrow',
  accessibilityLabel,
}: ArrowPillProps) {
  const theme = useTheme();
  const travel = useTravel();
  const knob = useSharedValue(0);
  const press = useSharedValue(1);
  const inset = Math.round(height * 0.094);
  const knobSize = height - inset * 2;
  const inactive = loading || disabled;

  useEffect(() => {
    knob.value = withDelay(
      knobDelay,
      withTiming(1, { duration: 520, easing: easing.standard, reduceMotion: KEEP }),
      KEEP,
    );
  }, [knob, knobDelay]);

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ scale: press.value }],
  }));
  const knobStyle = useAnimatedStyle(() => ({
    opacity: knob.value,
    transform: [
      { translateX: (1 - knob.value) * -24 * travel },
      { rotate: `${(1 - knob.value) * -90 * travel}deg` },
    ],
  }));

  return (
    <Pressable
      onPress={inactive ? undefined : onPress}
      onPressIn={() => {
        press.value = withTiming(0.97, { duration: theme.duration.instant });
      }}
      onPressOut={() => {
        press.value = withTiming(1, { duration: theme.duration.fast });
      }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ busy: loading, disabled }}
    >
      <Animated.View
        style={[
          styles.pill,
          {
            height,
            borderRadius: height / 2,
            paddingLeft: Math.round(height * 0.43),
            paddingRight: inset,
            backgroundColor: theme.colors.brand,
            opacity: disabled ? 0.5 : 1,
          },
          pillStyle,
        ]}
      >
        <Animated.Text
          key={label}
          entering={FadeIn.duration(220).reduceMotion(KEEP)}
          style={[
            styles.label,
            {
              color: theme.colors.textOnAccent,
              fontFamily: theme.fontFamily.semibold,
            },
          ]}
        >
          {label}
        </Animated.Text>
        <Animated.View
          style={[
            styles.knob,
            {
              width: knobSize,
              height: knobSize,
              borderRadius: knobSize / 2,
              backgroundColor: theme.colors.textOnAccent,
            },
            knobStyle,
          ]}
        >
          {loading ? (
            <ActivityIndicator size="small" color={theme.colors.brandText} />
          ) : (
            <Svg width={20} height={20} viewBox="0 0 20 20" {...decorativeSvgProps}>
              <Path
                d={
                  glyph === 'check'
                    ? 'M4.5 10.5 8.5 14.5 15.5 6'
                    : 'M4 10h11M10.5 5.5 15 10l-4.5 4.5'
                }
                fill="none"
                stroke={theme.mode === 'dark' ? theme.colors.brandText : theme.colors.brand}
                strokeWidth={2}
                strokeLinecap="square"
              />
            </Svg>
          )}
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* Shapes                                                                                      */
/* ------------------------------------------------------------------------------------------ */

/** The flat shapes of the brand, each on a 100 grid. */
export type ShapeName = 'quarter' | 'arch' | 'pie' | 'bars' | 'dee';

export function BrandShape({
  name,
  size,
  color,
}: {
  name: ShapeName;
  size: number;
  color: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" {...decorativeSvgProps}>
      {name === 'quarter' ? <Path d="M0 100V0a100 100 0 0 1 100 100z" fill={color} /> : null}
      {name === 'arch' ? <Path d="M0 0H100V50A50 50 0 0 1 0 50Z" fill={color} /> : null}
      {name === 'pie' ? <Path d="M50 50V0A50 50 0 1 1 0 50Z" fill={color} /> : null}
      {name === 'dee' ? <Path d="M0 0H50A50 50 0 0 1 50 100H0Z" fill={color} /> : null}
      {name === 'bars' ? (
        <G fill={color}>
          <Rect x={0} y={60} width={28} height={40} rx={4} />
          <Rect x={36} y={30} width={28} height={70} rx={4} />
          <Rect x={72} y={0} width={28} height={100} rx={4} />
        </G>
      ) : null}
    </Svg>
  );
}

/** One full cycle of quarter turns: four turns, each after a 3.2 s hold. */
const TURN_CYCLE = 16000;

/**
 * A shape settling in (scale and a quarter turn back) and then, if given a
 * `turnDelay`, rotating a quarter every four seconds while `active`.
 */
export function TurningTile({
  delay,
  turnDelay = null,
  active = true,
  size,
  children,
}: {
  delay: number;
  turnDelay?: number | null;
  active?: boolean;
  size: number;
  children: ReactNode;
}) {
  const travel = useTravel();
  const enter = useSharedValue(0);
  const turn = useSharedValue(0);

  useEffect(() => {
    enter.value = withDelay(
      delay,
      withTiming(1, { duration: 640, easing: easing.standard, reduceMotion: KEEP }),
      KEEP,
    );
  }, [enter, delay]);

  useEffect(() => {
    if (!travel || turnDelay === null || !active) return;
    turn.value = withDelay(
      turnDelay,
      withRepeat(withTiming(1, { duration: TURN_CYCLE, easing: linear }), -1, false),
    );
  }, [active, turnDelay, travel, turn]);

  const style = useAnimatedStyle(() => {
    // Four holds and four quarter turns per cycle: each quarter of the cycle
    // rests for 80% and turns (ease in-out) for the last 20%.
    const phase = turn.value * 4;
    const k = Math.floor(phase);
    const f = phase - k;
    const p = f < 0.8 ? 0 : (f - 0.8) / 0.2;
    const eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    const rotation = (k + eased) * 90 + (1 - enter.value) * -90 * travel;
    return {
      opacity: Math.min(1, enter.value * 1.6),
      transform: [{ scale: 1 - 0.55 * (1 - enter.value) * travel }, { rotate: `${rotation}deg` }],
    };
  });

  return <Animated.View style={[{ width: size, height: size }, style]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: { fontSize: 17 },
  knob: { alignItems: 'center', justifyContent: 'center' },
});
