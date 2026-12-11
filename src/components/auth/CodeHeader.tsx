import { useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text as RNText, useWindowDimensions, View } from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';

import { FadeUp, RevealLine, useTravel } from '@/components/brand/motion';
import { Icon } from '@/components/ui';
import { decorativeSvgProps } from '@/components/ui/svgA11y';
import { easing, useTheme, withAlpha } from '@/theme';

export type CodeHeaderProps = {
  topInset: number;
  /** Two short lines: "Check your", "inbox." */
  lines: readonly [string, string];
  /** The sentence under the headline, with the address in bold. */
  lead: ReactNode;
  /** Read out in place of the headline and lead, which are drawn in pieces. */
  accessibilityLabel: string;
  onBack?: () => void;
  backLabel?: string;
  backDisabled?: boolean;
};

const ENV_W = 150;
const ENV_H = 104;
const FLAP_H = 50;

/**
 * The top of the emailed-code step: the same rounded green slab as sign-in,
 * with an envelope cut tone-on-tone into it. Its flap folds shut and a badge
 * pops onto the corner: the code is in the post.
 */
export function CodeHeader({
  topInset,
  lines,
  lead,
  accessibilityLabel,
  onBack,
  backLabel = 'Back',
  backDisabled = false,
}: CodeHeaderProps) {
  const theme = useTheme();
  const window = useWindowDimensions();
  const travel = useTravel();
  const compact = window.height < 720;

  const ink = theme.colors.textOnAccent;
  const inkText = theme.mode === 'dark' ? theme.colors.brandText : theme.colors.brand;
  const fontSize = compact ? 38 : 44;
  const lineHeight = fontSize + 2;

  // Envelope: drifts in, then the flap folds down over its top edge.
  const env = useSharedValue(0);
  const flap = useSharedValue(0);
  const badge = useSharedValue(0);
  useEffect(() => {
    env.value = withDelay(
      220,
      withTiming(1, { duration: 640, easing: easing.standard, reduceMotion: ReduceMotion.Never }),
      ReduceMotion.Never,
    );
    flap.value = withDelay(
      620,
      withTiming(1, { duration: 560, easing: easing.standard, reduceMotion: ReduceMotion.Never }),
      ReduceMotion.Never,
    );
    badge.value = withDelay(
      1250,
      withSequence(
        withTiming(1.18, {
          duration: 260,
          easing: easing.decelerate,
          reduceMotion: ReduceMotion.Never,
        }),
        withTiming(1, { duration: 160, easing: easing.standard, reduceMotion: ReduceMotion.Never }),
      ),
      ReduceMotion.Never,
    );
  }, [badge, env, flap]);

  const envStyle = useAnimatedStyle(() => ({
    opacity: env.value,
    transform: [
      { translateY: (1 - env.value) * 26 * travel },
      { rotate: `${(1 - env.value) * -8 * travel}deg` },
    ],
  }));
  // A fold over the top edge, written as a scale about the centre plus the
  // shift that pins the top edge. Under Reduce Motion it fades in closed.
  const flapStyle = useAnimatedStyle(() => {
    const s = travel ? -1 + 2 * flap.value : 1;
    return {
      opacity: travel ? 1 : flap.value,
      transform: [{ translateY: ((s - 1) * FLAP_H) / 2 }, { scaleY: s === 0 ? 0.001 : s }],
    };
  });
  const badgeStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, badge.value),
    transform: [{ scale: travel ? badge.value : 1 }],
  }));

  return (
    <View
      style={[
        styles.slab,
        {
          backgroundColor: theme.colors.brand,
          height: topInset + (compact ? 290 : 330),
        },
      ]}
    >
      {onBack ? (
        <Pressable
          onPress={onBack}
          disabled={backDisabled}
          accessibilityRole="button"
          accessibilityLabel={backLabel}
          hitSlop={6}
          style={({ pressed }) => [
            styles.back,
            {
              top: topInset + 12,
              backgroundColor: withAlpha(ink, pressed ? 0.26 : 0.16),
              opacity: backDisabled ? 0.5 : 1,
            },
          ]}
        >
          <Icon name="arrowLeft" size={20} color={ink} strokeWidth={2.2} />
        </Pressable>
      ) : null}

      <Animated.View
        style={[styles.envelope, { top: topInset + 18 }, envStyle]}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <Svg width={ENV_W} height={ENV_H} viewBox={`0 0 ${ENV_W} ${ENV_H}`} {...decorativeSvgProps}>
          <Rect width={ENV_W} height={ENV_H} rx={18} fill={withAlpha(ink, 0.16)} />
          <Path
            d={`M6 8 ${ENV_W / 2} 60l${ENV_W / 2 - 6}-52`}
            fill="none"
            stroke={withAlpha(ink, 0.28)}
            strokeWidth={6}
            strokeLinejoin="round"
          />
        </Svg>
        <Animated.View style={[styles.flap, flapStyle]}>
          <Svg
            width={ENV_W}
            height={FLAP_H}
            viewBox={`0 0 ${ENV_W} ${FLAP_H}`}
            {...decorativeSvgProps}
          >
            <Path
              d={`M10 0h${ENV_W - 20}L${ENV_W / 2} ${FLAP_H - 2}z`}
              fill={withAlpha(ink, 0.22)}
            />
          </Svg>
        </Animated.View>
        <Animated.View style={[styles.badge, { backgroundColor: ink }, badgeStyle]}>
          <RNText style={{ color: inkText, fontFamily: theme.fontFamily.semibold, fontSize: 16 }}>
            1
          </RNText>
        </Animated.View>
      </Animated.View>

      <View style={styles.copy}>
        <View accessible accessibilityRole="header" accessibilityLabel={accessibilityLabel}>
          {lines.map((line, i) => (
            <RevealLine
              key={line}
              text={line}
              delay={300 + i * 80}
              lineHeight={lineHeight}
              textStyle={{
                fontFamily: theme.fontFamily.regular,
                fontSize,
                lineHeight,
                letterSpacing: -fontSize * 0.039,
                color: ink,
              }}
            />
          ))}
          <FadeUp delay={520} style={styles.leadWrap}>
            {lead}
          </FadeUp>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  slab: {
    borderBottomLeftRadius: 40,
    borderBottomRightRadius: 40,
    overflow: 'hidden',
  },
  back: {
    position: 'absolute',
    left: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  envelope: { position: 'absolute', right: 22, width: ENV_W, height: ENV_H, marginTop: 22 },
  flap: { position: 'absolute', left: 0, top: 0 },
  badge: {
    position: 'absolute',
    right: -10,
    top: -14,
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { position: 'absolute', left: 24, right: 24, bottom: 30 },
  leadWrap: { marginTop: 10 },
});
