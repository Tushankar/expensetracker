import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme, withAlpha } from '@/theme';

import { GlassFill } from './GlassSurface';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { tabBarFloatGap } from '@/navigation/tabBarMetrics';

export type ToastTone = 'success' | 'error' | 'neutral';

export type ToastProps = {
  message: string;
  /** A second line, e.g. the amount and category that were saved. */
  detail?: string;
  tone?: ToastTone;
  /** Milliseconds on screen before it leaves by itself. */
  duration?: number;
  onDismiss: () => void;
};

const TONE_ICON: Record<ToastTone, IconName> = {
  success: 'checkCircle',
  error: 'alertCircle',
  neutral: 'info',
};

/**
 * Confirmation, without a dialog.
 *
 * The sheet closing already says "something happened"; this says *what*. Saving a
 * ₹40 chai and saving ₹4,000 of petrol look identical from the outside otherwise,
 * and the difference is worth one second of a line of text — particularly for the
 * quick-entry and receipt paths, where the amount came from a parser rather than
 * from someone's thumb.
 *
 * It sits at the bottom because that is where the hand is, and it never blocks:
 * anything behind it stays tappable.
 */
export function Toast({
  message,
  detail,
  tone = 'success',
  duration = 2600,
  onDismiss,
}: ToastProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();

  const progress = useSharedValue(0);

  useEffect(() => {
    // One sequence. Two separate assignments would cancel each other: the
    // second replaced the entrance before it ran, so the toast held at zero
    // opacity for its whole life and was never seen.
    progress.value = withSequence(
      reduceMotion
        ? withTiming(1, { duration: theme.duration.fast })
        : withSpring(1, theme.spring.gentle),
      withDelay(
        duration,
        withTiming(0, { duration: theme.duration.base }, (finished) => {
          if (finished) runOnJS(onDismiss)();
        }),
      ),
    );
  }, [
    duration,
    onDismiss,
    progress,
    reduceMotion,
    theme.duration.base,
    theme.duration.fast,
    theme.spring.gentle,
  ]);

  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, progress.value * 1.4),
    transform: [{ translateY: (1 - progress.value) * 24 }, { scale: 0.96 + progress.value * 0.04 }],
  }));

  const accent =
    tone === 'success'
      ? theme.colors.positive
      : tone === 'error'
        ? theme.colors.negative
        : theme.colors.info;

  // Clears the floating tab bar. A confirmation that lands on the add button
  // blocks the very next entry for as long as it is on screen — and "saved,
  // now the next one" is exactly when someone reaches for it.
  const clearance = tabBarFloatGap(insets.bottom) + theme.layout.tabBarHeight + theme.spacing.lg;

  return (
    <View style={[styles.wrap, { paddingBottom: clearance }]}>
      <Animated.View
        accessibilityLiveRegion="polite"
        accessible
        accessibilityLabel={detail ? `${message}. ${detail}` : message}
        style={[
          style,
          {
            flexDirection: 'row',
            alignItems: 'center',
            gap: theme.spacing.md,
            maxWidth: theme.layout.maxContentWidth - theme.spacing.xxl,
            paddingLeft: theme.spacing.md,
            paddingRight: theme.spacing.xl,
            paddingVertical: theme.spacing.md,
            borderRadius: theme.radius.xl,
            overflow: 'hidden',
          },
          theme.shadows.lg,
        ]}
      >
        {/* Thick rather than chrome: it floats free of any edge, and it has to stay
            readable over whatever it happens to land on. */}
        <GlassFill tone="thick" radius="xl" />
        {/* The tone sits in a disc of its own colour, so "saved" registers from
            the corner of an eye before the words are read. */}
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 16,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: withAlpha(accent, 0.16),
            borderWidth: theme.layout.hairline,
            borderColor: withAlpha(accent, 0.3),
          }}
        >
          <Icon name={TONE_ICON[tone]} size={17} color={accent} strokeWidth={2.2} />
        </View>
        <View style={{ flexShrink: 1, gap: 2 }}>
          <Text variant="labelSm" numberOfLines={1}>
            {message}
          </Text>
          {detail ? (
            <Text variant="caption" tone="tertiary" numberOfLines={1}>
              {detail}
            </Text>
          ) : null}
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: 16,
    // The scrim is full-screen; only the toast itself takes touches.
    pointerEvents: 'box-none',
  },
});
