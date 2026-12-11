import { useEffect, useRef, useState } from 'react';
import { Platform, TextInput, type TextInputProps, type TextStyle } from 'react-native';
import Animated, {
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { useTheme, type TypeVariant } from '@/theme';
import { formatINR, RUPEE } from '@/utils/currency';

import { Text } from './Text';

const AnimatedInput = Animated.createAnimatedComponent(TextInput);

export type AnimatedAmountProps = {
  /** Integer paise, as everywhere else in the app. */
  value: number;
  variant?: TypeVariant;
  color?: string;
  /** Replaces the figure entirely, for the hidden-balance state. */
  placeholder?: string;
  /** Announced to screen readers, which never see the animation. */
  accessibilityLabel?: string;
  /**
   * Draw the rupee sign. Off when the caller sets the sign itself, at a
   * different size from the figure.
   */
  symbol?: boolean;
  style?: TextStyle;
};

/**
 * A rupee figure that counts to its new value instead of jumping to it.
 *
 * Used for the balance, which is the one number on screen that changes *because
 * of something the person just did*. Watching it move from ₹42,300 to ₹42,260
 * after recording a ₹40 chai is the app confirming the entry landed — and it says
 * it faster and more precisely than any toast.
 *
 * Rendered into a read-only `TextInput` rather than a `Text`, which is the only
 * way to drive changing text from the UI thread in Reanimated: `Text` has no
 * animatable text prop, so a `Text` version would have to re-render on the JS
 * thread sixty times a second and would stutter on exactly the mid-range phones
 * this is meant to feel good on.
 *
 * Honours reduce-motion by snapping, and the accessible label always carries the
 * final value rather than whatever frame the animation is on.
 */
export function AnimatedAmount({
  value,
  variant = 'amountLg',
  color,
  placeholder,
  accessibilityLabel,
  symbol = true,
  style,
}: AnimatedAmountProps) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();

  const animated = useSharedValue(value);
  // A changing number is not movement, so the web count runs under Reduce
  // Motion too; it is the confirmation that an entry landed.
  const webValue = useWebCount(value, Platform.OS !== 'web');

  useEffect(() => {
    animated.value = reduceMotion
      ? value
      : withTiming(value, { duration: 520, easing: theme.easing.decelerate });
  }, [animated, reduceMotion, theme.easing.decelerate, value]);

  /**
   * `text` is a real prop on the native TextInput but not on the public
   * `TextInputProps`, which is why this is spelled out rather than inferred.
   */
  const props = useAnimatedProps<TextInputProps & { text: string }>(() => {
    'worklet';

    if (placeholder) return { text: placeholder };

    // Indian grouping, inside a worklet. The shared `groupIndian` cannot be
    // called here — a worklet only sees what it captures, and a regex-based
    // helper from another module is not it.
    const rupees = Math.round(animated.value / 100);
    const negative = rupees < 0;
    const digits = String(Math.abs(rupees));

    let grouped = digits;
    if (digits.length > 3) {
      const last3 = digits.slice(-3);
      const rest = digits.slice(0, -3);
      let paired = '';
      for (let i = rest.length; i > 0; i -= 2) {
        const start = Math.max(0, i - 2);
        paired = rest.slice(start, i) + (paired ? `,${paired}` : '');
      }
      grouped = `${paired},${last3}`;
    }

    return { text: `${negative ? '−' : ''}${symbol ? RUPEE : ''}${grouped}` };
  });

  /**
   * The web build takes a plain `Text`.
   *
   * Driving the figure through the native `text` prop is what keeps the count off
   * the JS thread, and React Native Web's `TextInput` has no such prop to drive —
   * it renders an `<input>` whose value stays at the empty string it was given,
   * so the balance comes out as a blank gap the height of one line. The count is
   * driven from `requestAnimationFrame` instead (see `useWebCount`): on the web
   * there is no separate UI thread to keep it off anyway.
   */
  if (Platform.OS === 'web') {
    return (
      <Text
        variant={variant}
        color={color}
        accessibilityLabel={accessibilityLabel ?? formatINR(value, { symbol })}
        maxFontSizeMultiplier={1.2}
        style={style}
      >
        {placeholder ?? formatINR(webValue, { symbol })}
      </Text>
    );
  }

  return (
    <AnimatedInput
      // A display element that happens to be an input. Everything that makes it
      // behave like one is turned off.
      editable={false}
      underlineColorAndroid="transparent"
      /**
       * iOS refuses to render a TextInput's value without one on first paint, and
       * this is the figure the whole screen is built around — so it seeds the real
       * number rather than an empty string. `defaultValue` keeps the field
       * uncontrolled, which is what leaves the native `text` prop free to drive
       * the count; a `value` would fight it.
       */
      defaultValue={placeholder ?? formatINR(value, { symbol })}
      animatedProps={props}
      accessible
      accessibilityLabel={accessibilityLabel}
      maxFontSizeMultiplier={1.2}
      style={[
        theme.type[variant],
        {
          color: color ?? theme.colors.textPrimary,
          // A TextInput carries platform padding a Text does not.
          padding: 0,
          margin: 0,
          // A display element that happens to be an input: nothing here takes a
          // touch, and the caret must never appear.
          pointerEvents: 'none',
        },
        style,
      ]}
    />
  );
}

const WEB_COUNT_MS = 520;

/**
 * The web build's count: the displayed paise, stepping toward `value` each
 * frame with the same ease-out as native. Snaps when `instant`, which is also
 * how native callers opt out (they never read it).
 */
function useWebCount(value: number, instant: boolean): number {
  const [shown, setShown] = useState(value);
  const shownRef = useRef(value);

  useEffect(() => {
    if (instant || typeof requestAnimationFrame === 'undefined') {
      // Rendered straight from `value` below; only the starting point for a
      // later count needs keeping.
      shownRef.current = value;
      return;
    }

    const from = shownRef.current;
    if (from === value) return;
    const start = performance.now();
    let frame = 0;

    const step = (time: number) => {
      const t = Math.min(1, (time - start) / WEB_COUNT_MS);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(from + (value - from) * eased);
      shownRef.current = next;
      setShown(next);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [instant, value]);

  return instant ? value : shown;
}
