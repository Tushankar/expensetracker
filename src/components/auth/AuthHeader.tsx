import { useState } from 'react';
import { StyleSheet, Text as RNText, useWindowDimensions, View } from 'react-native';
import Animated, {
  FadeOut,
  FadeOutUp,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
} from 'react-native-reanimated';
import Svg, { G, Path, Rect } from 'react-native-svg';

import { LOGO_GLYPH } from '@/components/brand/LogoMark';
import {
  BrandShape,
  FadeUp,
  RevealLine,
  TurningTile,
  useTween,
  type ShapeName,
} from '@/components/brand/motion';
import { decorativeSvgProps } from '@/components/ui/svgA11y';
import { useTheme, withAlpha } from '@/theme';

export type AuthHeaderProps = {
  mode: 'signIn' | 'signUp';
  /** The status bar's height; the slab runs up behind it. */
  topInset: number;
};

const COPY = {
  signIn: { lines: ['Welcome', 'back.'], sub: 'Pick up where you left off.' },
  signUp: {
    lines: ['Start your', 'ledger.'],
    sub: 'Track every rupee, from Swiggy to SIPs.',
  },
} as const;

const SHAPES: readonly {
  name: ShapeName;
  delay: number;
  turnDelay: number | null;
}[] = [
  { name: 'quarter', delay: 260, turnDelay: 1400 },
  { name: 'dee', delay: 340, turnDelay: null },
  { name: 'pie', delay: 340, turnDelay: 2600 },
  { name: 'arch', delay: 420, turnDelay: null },
];
const SHAPE = 84;
const SHAPE_GAP = 10;

/**
 * The top of the sign-in screen: a slab of brand green with rounded lower
 * corners, carrying the mark, a two-line greeting and four of the brand's
 * shapes cut tone-on-tone into the green.
 *
 * It shortens when switching to Create account, which makes room for the name
 * field, and the greeting re-sets itself line by line.
 */
export function AuthHeader({ mode, topInset }: AuthHeaderProps) {
  const theme = useTheme();
  const window = useWindowDimensions();
  const compact = window.height < 720;

  const ink = theme.colors.textOnAccent;
  const tone = withAlpha(ink, 0.16);
  const base = compact ? 276 : 316;
  const height = useTween(topInset + (mode === 'signIn' ? base : base - 56), 420);
  const heightStyle = useAnimatedStyle(() => ({ height: height.value }));

  const fontSize = compact ? 40 : 46;
  const lineHeight = fontSize + 2;
  const copy = COPY[mode];

  // The first greeting waits for the slab to arrive; after a switch the new one
  // starts at once while the old one leaves, so the header never sits empty.
  const [shownMode, setShownMode] = useState(mode);
  const [switched, setSwitched] = useState(false);
  if (mode !== shownMode) {
    setShownMode(mode);
    setSwitched(true);
  }
  const start = switched ? 90 : 300;
  // Reduce Motion keeps the fade and drops the lift.
  const reduce = useReducedMotion();
  const leave = (reduce ? FadeOut.duration(160) : FadeOutUp.duration(240)).reduceMotion(
    ReduceMotion.Never,
  );

  return (
    <Animated.View
      style={[styles.slab, { backgroundColor: theme.colors.brand }, heightStyle]}
      accessibilityRole="header"
    >
      <View
        style={[styles.shapes, { top: topInset + (compact ? 36 : 48) }]}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        {SHAPES.map((shape) => (
          <TurningTile
            key={shape.name}
            delay={shape.delay}
            turnDelay={shape.turnDelay}
            size={SHAPE}
          >
            <BrandShape name={shape.name} size={SHAPE} color={tone} />
          </TurningTile>
        ))}
      </View>

      <FadeUp delay={200} distance={0} style={[styles.brandRow, { top: topInset + 16 }]}>
        <Svg width={44} height={44} viewBox="0 0 64 64" {...decorativeSvgProps}>
          <Rect width={64} height={64} rx={15} fill={ink} />
          <G
            fill="none"
            stroke={theme.mode === 'dark' ? theme.colors.brandText : theme.colors.brand}
            strokeWidth={6}
            strokeLinecap="butt"
            strokeLinejoin="miter"
          >
            {LOGO_GLYPH.map((d) => (
              <Path key={d} d={d} />
            ))}
          </G>
        </Svg>
        <RNText style={[styles.wordmark, { color: ink, fontFamily: theme.fontFamily.semibold }]}>
          Paisa
        </RNText>
      </FadeUp>

      <Animated.View style={styles.copy} key={mode} exiting={leave}>
        <View accessible accessibilityLabel={`${copy.lines.join(' ')} ${copy.sub}`}>
          {copy.lines.map((line, i) => (
            <RevealLine
              key={line}
              text={line}
              delay={start + i * 80}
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
        </View>
        <FadeUp delay={start + 220} style={styles.subWrap}>
          <RNText
            style={[
              styles.sub,
              {
                color: withAlpha(ink, 0.78),
                fontFamily: theme.fontFamily.regular,
              },
            ]}
            accessible={false}
          >
            {copy.sub}
          </RNText>
        </FadeUp>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  slab: {
    borderBottomLeftRadius: 40,
    borderBottomRightRadius: 40,
    overflow: 'hidden',
  },
  shapes: {
    position: 'absolute',
    right: -30,
    width: SHAPE * 2 + SHAPE_GAP,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SHAPE_GAP,
  },
  brandRow: {
    position: 'absolute',
    left: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  wordmark: { fontSize: 21, letterSpacing: -0.4 },
  copy: { position: 'absolute', left: 24, right: 24, bottom: 30 },
  subWrap: { marginTop: 8 },
  sub: { fontSize: 16, lineHeight: 24 },
});
