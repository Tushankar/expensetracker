import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import Animated, {
  FadeIn,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type EasingFunction,
  type WithTimingConfig,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { G, Path, Rect } from 'react-native-svg';

import { LOGO_GLYPH } from '@/components/brand/LogoMark';
import { DonutChart, type DonutSegment } from '@/components/charts/DonutChart';
import { CategoryTile, decorativeSvgProps, type IconName } from '@/components/ui';
import type { RootStackParamList } from '@/navigation/types';
import { useOnboardingStore } from '@/store/onboardingStore';
import { categoryColor, easing, inkOn, useTheme, type Theme } from '@/theme';
import { tapFeedback } from '@/utils/haptics';

type Props = NativeStackScreenProps<RootStackParamList, 'Onboarding'>;

/**
 * The heroes are drawn on a fixed 390 × 440 board, the size they were designed
 * at, then scaled to whatever room the phone leaves. Every shape keeps its
 * proportions and the motion keeps its timing on a small phone and a large one.
 */
const BOARD_W = 390;
const BOARD_H = 440;

const PAGES = 3;
const linear: EasingFunction = (t) => {
  'worklet';
  return t;
};

/**
 * The intro: three screens, each one idea, each with a single bold shape that
 * moves to make its point.
 *
 * 1. Six tiles settle into a grid, the Paisa mark draws itself, and the shapes
 *    take turns rotating a quarter: the app in one picture.
 * 2. A slab of brand green where a spend types itself in, gets a category and
 *    is saved, then the next one starts: logging is that quick.
 * 3. The spending ring sweeps in and spotlights each category in turn: the
 *    month, read at a glance.
 *
 * Shown once per device before sign-in, and again from Settings.
 */
export function OnboardingScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const reduce = useReducedMotion();
  const markSeen = useOnboardingStore((state) => state.markSeen);
  const replay = route.params?.replay === true;

  const scroller = useRef<ScrollViewInstance>(null);
  const [width, setWidth] = useState(window.width);
  const [index, setIndex] = useState(0);
  const indexRef = useRef(0);

  const compact = window.height < 720;

  const finish = useCallback(() => {
    markSeen();
    // Signed out, marking it seen is enough: the navigator swaps in sign-in.
    if (replay && navigation.canGoBack()) navigation.goBack();
  }, [markSeen, navigation, replay]);

  const goTo = useCallback(
    (next: number) => {
      scroller.current?.scrollTo({ x: next * width, y: 0, animated: !reduce });
      indexRef.current = next;
      setIndex(next);
    },
    [reduce, width],
  );

  const onNext = useCallback(() => {
    tapFeedback();
    if (indexRef.current >= PAGES - 1) finish();
    else goTo(indexRef.current + 1);
  }, [finish, goTo]);

  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (width <= 0) return;
      const next = Math.round(event.nativeEvent.contentOffset.x / width);
      const clamped = Math.max(0, Math.min(PAGES - 1, next));
      if (clamped !== indexRef.current) {
        indexRef.current = clamped;
        setIndex(clamped);
      }
    },
    [width],
  );

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const next = Math.round(event.nativeEvent.layout.width);
    setWidth((previous) => {
      if (previous !== next) {
        // Keep the same page in view through a rotation or a resized window.
        requestAnimationFrame(() =>
          scroller.current?.scrollTo({ x: indexRef.current * next, y: 0, animated: false }),
        );
      }
      return next;
    });
  }, []);

  const last = index === PAGES - 1;
  const ctaLabel = last ? (replay ? 'Done' : 'Get started') : 'Continue';

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: theme.colors.background,
          paddingTop: insets.top,
          paddingBottom: Math.max(insets.bottom, 12) + (compact ? 8 : 16),
        },
      ]}
    >
      <View style={styles.topBar}>
        <View style={styles.steps} accessibilityRole="tablist">
          {Array.from({ length: PAGES }, (_, i) => (
            <StepBar
              key={i}
              active={i === index}
              label={`Step ${i + 1} of ${PAGES}`}
              onPress={() => goTo(i)}
            />
          ))}
        </View>
        {last && replay ? (
          <View style={styles.skipSpace} />
        ) : (
          <Pressable
            onPress={finish}
            accessibilityRole="button"
            hitSlop={12}
            style={({ pressed }) => [styles.skip, pressed && styles.pressed]}
          >
            <RNText
              style={[
                styles.skipText,
                { color: theme.colors.textSecondary, fontFamily: theme.fontFamily.medium },
              ]}
            >
              {last ? 'Sign in' : 'Skip'}
            </RNText>
          </Pressable>
        )}
      </View>

      <View style={styles.fill} onLayout={onLayout}>
        <ScrollView
          ref={scroller}
          horizontal
          pagingEnabled
          bounces={false}
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={onScroll}
          style={styles.fill}
        >
          <Page
            width={width}
            compact={compact}
            lines={['Every rupee,', 'finally in', 'your hands.']}
            body="Paisa turns spending into something you can see, plan and change."
            active={index === 0}
            hero={(active) => <TilesHero active={active} />}
            heroLabel="Six bold tiles: the Paisa mark among shapes for spending, saving and budgets"
          />
          <Page
            width={width}
            compact={compact}
            lines={['Log a spend', 'in two taps.']}
            body="Amount, category, done. Cash, card or UPI, it all lands in one ledger."
            active={index === 1}
            align="left"
            hero={(active) => <CaptureHero active={active} />}
            heroLabel="An expense amount types itself in, gets a category and is saved, then the next one starts"
          />
          <Page
            width={width}
            compact={compact}
            lines={['See where', 'every rupee', 'goes.']}
            body="One clear picture of your month, category by category."
            active={index === 2}
            hero={(active) => <RingHero active={active} />}
            heroLabel="A spending ring split by category, highlighting each category in turn with its amount"
          />
        </ScrollView>
      </View>

      <View style={styles.ctaWrap}>
        <CtaPill label={ctaLabel} onPress={onNext} />
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* Shared pieces                                                                               */
/* ------------------------------------------------------------------------------------------ */

/**
 * A shared value that eases to `target` whenever it changes.
 *
 * Reduce Motion is handled where the value is used, not here: the app keeps
 * fades under it and drops only travel (slides, zooms, turns), so the same
 * tween can still drive an opacity while its distance is multiplied by zero.
 */
function useTween(
  target: number,
  duration: number,
  ease: WithTimingConfig['easing'] = easing.standard,
) {
  const value = useSharedValue(target);
  useEffect(() => {
    value.value = withTiming(target, { duration, easing: ease });
  }, [duration, ease, target, value]);
  return value;
}

/** 1 normally, 0 under Reduce Motion: multiply every distance, scale step and turn by it. */
function useTravel() {
  return useReducedMotion() ? 0 : 1;
}

/**
 * True from the first time `active` goes true, for good. Entrances play once,
 * as a page first arrives; swiping back to it shows it settled rather than
 * snapping it blank and replaying.
 */
function useArrived(active: boolean) {
  const [arrived, setArrived] = useState(active);
  // Adjusting state while rendering, React's pattern for state derived from a prop.
  if (active && !arrived) setArrived(true);
  return arrived || active;
}

/** Runs callbacks on a schedule and drops every pending one at once. */
function useTimers() {
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const clear = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);
  const later = useCallback((ms: number, fn: () => void) => {
    timers.current.push(setTimeout(fn, ms));
  }, []);
  useEffect(() => clear, [clear]);
  return { later, clear };
}

function StepBar({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) {
  const theme = useTheme();
  const width = useTween(active ? 28 : 6, 480);
  const style = useAnimatedStyle(() => ({ width: width.value }));
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      hitSlop={{ top: 16, bottom: 16, left: 4, right: 4 }}
      style={styles.stepHit}
    >
      <Animated.View
        style={[
          styles.stepBar,
          { backgroundColor: active ? theme.colors.brand : theme.colors.border },
          style,
        ]}
      />
    </Pressable>
  );
}

type PageProps = {
  width: number;
  compact: boolean;
  lines: readonly string[];
  body: string;
  active: boolean;
  align?: 'left' | 'center';
  hero: (active: boolean) => ReactNode;
  heroLabel: string;
};

function Page({ width, compact, lines, body, active, align = 'center', hero, heroLabel }: PageProps) {
  const theme = useTheme();
  const arrived = useArrived(active);
  const fontSize = compact ? 38 : 46;
  const lineHeight = fontSize + 2;

  return (
    <View style={[styles.page, { width }]}>
      <View style={styles.fill} accessible accessibilityRole="image" accessibilityLabel={heroLabel}>
        <Stage align={align}>{arrived ? hero(active) : null}</Stage>
      </View>
      <View style={styles.copy}>
        <View accessible accessibilityRole="header" accessibilityLabel={lines.join(' ')}>
          {lines.map((line, i) => (
            <RevealLine
              key={line}
              text={line}
              delay={380 + i * 80}
              play={arrived}
              lineHeight={lineHeight}
              textStyle={{
                fontFamily: theme.fontFamily.regular,
                fontSize,
                lineHeight,
                letterSpacing: -fontSize * 0.039,
                color: theme.colors.textPrimary,
              }}
            />
          ))}
        </View>
        <FadeUp play={arrived} delay={620} style={{ marginTop: compact ? 12 : 16 }}>
          <RNText
            style={{
              fontFamily: theme.fontFamily.regular,
              fontSize: 16,
              lineHeight: 24,
              color: theme.colors.textSecondary,
              maxWidth: 320,
            }}
          >
            {body}
          </RNText>
        </FadeUp>
      </View>
    </View>
  );
}

/**
 * Scales a `BOARD_W × BOARD_H` drawing into the space it is given. `left`
 * pins the board to the left edge, for a shape meant to run off the screen.
 */
function Stage({ align, children }: { align: 'left' | 'center'; children: ReactNode }) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setBox({ w: width, h: height });
  }, []);

  const scale = box ? Math.min(box.w / BOARD_W, box.h / BOARD_H, 1.1) : 1;
  const left = box
    ? align === 'left'
      ? -(BOARD_W * (1 - scale)) / 2
      : (box.w - BOARD_W) / 2
    : 0;
  const top = box ? (box.h - BOARD_H) / 2 : 0;

  return (
    <View style={styles.fill} onLayout={onLayout}>
      {box ? (
        <View
          style={{
            position: 'absolute',
            width: BOARD_W,
            height: BOARD_H,
            left,
            top,
            transform: [{ scale }],
          }}
        >
          {children}
        </View>
      ) : null}
    </View>
  );
}

/** One headline line rising out of its own clip, the way a printed line is set. */
function RevealLine({
  text,
  delay,
  play,
  lineHeight,
  textStyle,
}: {
  text: string;
  delay: number;
  play: boolean;
  lineHeight: number;
  textStyle: object;
}) {
  const travel = useTravel();
  const p = useSharedValue(0);
  useEffect(() => {
    if (!play) return;
    p.value = withDelay(delay, withTiming(1, { duration: 720, easing: easing.decelerate }));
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

function FadeUp({
  play,
  delay,
  children,
  style,
}: {
  play: boolean;
  delay: number;
  children: ReactNode;
  style?: object;
}) {
  const travel = useTravel();
  const p = useSharedValue(0);
  useEffect(() => {
    if (!play) return;
    p.value = withDelay(delay, withTiming(1, { duration: 480, easing: easing.decelerate }));
  }, [delay, play, p]);
  const animated = useAnimatedStyle(() => ({
    opacity: p.value,
    transform: [{ translateY: (1 - p.value) * 16 * travel }],
  }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/** The brand pill with a dark knob: the one action on every screen. */
function CtaPill({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  const travel = useTravel();
  const knob = useSharedValue(0);
  const press = useSharedValue(1);

  useEffect(() => {
    knob.value = withDelay(900, withTiming(1, { duration: 520, easing: easing.standard }));
  }, [knob]);

  const pillStyle = useAnimatedStyle(() => ({ transform: [{ scale: press.value }] }));
  const knobStyle = useAnimatedStyle(() => ({
    opacity: knob.value,
    transform: [
      { translateX: (1 - knob.value) * -24 * travel },
      { rotate: `${(1 - knob.value) * -90 * travel}deg` },
    ],
  }));

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => {
        press.value = withTiming(0.97, { duration: theme.duration.instant });
      }}
      onPressOut={() => {
        press.value = withTiming(1, { duration: theme.duration.fast });
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Animated.View style={[styles.cta, { backgroundColor: theme.colors.brand }, pillStyle]}>
        <Animated.Text
          key={label}
          entering={FadeIn.duration(220)}
          style={[styles.ctaText, { color: theme.colors.textOnAccent, fontFamily: theme.fontFamily.semibold }]}
        >
          {label}
        </Animated.Text>
        <Animated.View style={[styles.knob, { backgroundColor: theme.colors.textOnAccent }, knobStyle]}>
          <Svg width={20} height={20} viewBox="0 0 20 20" {...decorativeSvgProps}>
            <Path
              d="M4 10h11M10.5 5.5 15 10l-4.5 4.5"
              fill="none"
              stroke={theme.colors.brandText}
              strokeWidth={2}
              strokeLinecap="square"
            />
          </Svg>
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* 1 · Tiles                                                                                   */
/* ------------------------------------------------------------------------------------------ */

const TILE = 104;
const TILE_GAP = 12;
/** One full cycle of quarter turns: four turns, each after a 3.2 s hold. */
const TURN_CYCLE = 16000;

type TileSpec = { key: string; delay: number; turnDelay: number | null; draw: (theme: Theme) => ReactNode };

const TILES: readonly TileSpec[] = [
  {
    key: 'quarter',
    delay: 100,
    turnDelay: 1200,
    draw: () => <Path d="M0 100V0a100 100 0 0 1 100 100z" fill="#FFC42E" />,
  },
  { key: 'logo', delay: 180, turnDelay: null, draw: () => null },
  {
    key: 'arch',
    delay: 260,
    turnDelay: 2000,
    draw: () => <Path d="M0 0H100V50A50 50 0 0 1 0 50Z" fill="#3B82F6" />,
  },
  {
    key: 'pie',
    delay: 180,
    turnDelay: 2800,
    draw: () => <Path d="M50 50V0A50 50 0 1 1 0 50Z" fill="#EC4899" />,
  },
  {
    key: 'bars',
    delay: 260,
    turnDelay: 3600,
    draw: () => (
      <G fill="#14C8A0">
        <Rect x={0} y={60} width={28} height={40} rx={4} />
        <Rect x={36} y={30} width={28} height={70} rx={4} />
        <Rect x={72} y={0} width={28} height={100} rx={4} />
      </G>
    ),
  },
  {
    key: 'dee',
    delay: 340,
    turnDelay: 4400,
    draw: () => <Path d="M0 0H50A50 50 0 0 1 50 100H0Z" fill="#FF8A3D" />,
  },
];

function TilesHero({ active }: { active: boolean }) {
  const theme = useTheme();
  return (
    <View style={styles.center}>
      <View style={styles.grid}>
        {TILES.map((tile) => (
          <Tile key={tile.key} spec={tile} active={active}>
            {tile.key === 'logo' ? (
              <LogoTile />
            ) : (
              <Svg width={TILE} height={TILE} viewBox="0 0 100 100" {...decorativeSvgProps}>
                {tile.draw(theme)}
              </Svg>
            )}
          </Tile>
        ))}
      </View>
    </View>
  );
}

function Tile({ spec, active, children }: { spec: TileSpec; active: boolean; children: ReactNode }) {
  const travel = useTravel();
  const enter = useSharedValue(0);
  const turn = useSharedValue(0);

  useEffect(() => {
    enter.value = withDelay(spec.delay, withTiming(1, { duration: 640, easing: easing.standard }));
  }, [enter, spec.delay]);

  useEffect(() => {
    if (!travel || spec.turnDelay === null || !active) return;
    turn.value = withDelay(
      spec.turnDelay,
      withRepeat(withTiming(1, { duration: TURN_CYCLE, easing: linear }), -1, false),
    );
  }, [active, spec.turnDelay, travel, turn]);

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
      transform: [
        { scale: 1 - 0.55 * (1 - enter.value) * travel },
        { rotate: `${rotation}deg` },
      ],
    };
  });

  return <Animated.View style={[styles.tile, style]}>{children}</Animated.View>;
}

const AnimatedPath = Animated.createAnimatedComponent(Path);
const LOGO_LENGTHS = [56, 28, 10] as const;
const LOGO_TIMING = [
  { delay: 620, duration: 520 },
  { delay: 860, duration: 320 },
  { delay: 1020, duration: 220 },
] as const;

/** The Paisa mark on its brand tile, its three strokes drawing in order. */
function LogoTile() {
  const theme = useTheme();
  return (
    <Svg width={TILE} height={TILE} viewBox="0 0 64 64" {...decorativeSvgProps}>
      <Rect width={64} height={64} rx={15.36} fill={theme.colors.brand} />
      <G fill="none" stroke={theme.colors.textOnAccent} strokeWidth={6} strokeLinejoin="miter">
        {LOGO_GLYPH.map((d, i) => (
          <DrawnStroke key={d} d={d} length={LOGO_LENGTHS[i] ?? 0} {...LOGO_TIMING[i]!} />
        ))}
      </G>
    </Svg>
  );
}

function DrawnStroke({ d, length, delay, duration }: { d: string; length: number; delay: number; duration: number }) {
  const offset = useSharedValue(length);
  useEffect(() => {
    offset.value = withDelay(delay, withTiming(0, { duration, easing: easing.standard }));
  }, [delay, duration, offset]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: offset.value }));
  return <AnimatedPath d={d} strokeDasharray={[length, length]} animatedProps={props} />;
}

/* ------------------------------------------------------------------------------------------ */
/* 2 · Capture                                                                                 */
/* ------------------------------------------------------------------------------------------ */

type Entry = { amount: string; name: string; hue: string; icon: IconName; meta: string };

const ENTRIES: readonly Entry[] = [
  { amount: '249', name: 'Food', hue: 'food', icon: 'food', meta: 'Today · UPI' },
  { amount: '1,180', name: 'Groceries', hue: 'grocery', icon: 'grocery', meta: 'Today · Card' },
  { amount: '500', name: 'Transport', hue: 'transport', icon: 'transport', meta: 'Today · UPI' },
];

type CaptureState = {
  i: number;
  typed: number;
  chip: boolean;
  press: boolean;
  out: boolean;
  saved: number;
};

const SHAPE_W = 390;
const SHAPE_H = 320;
const SHAPE_TOP = 24;

function CaptureHero({ active }: { active: boolean }) {
  const theme = useTheme();
  const travel = useTravel();
  const { later, clear } = useTimers();
  const [s, setS] = useState<CaptureState>({
    i: 0,
    typed: 0,
    chip: false,
    press: false,
    out: false,
    saved: -1,
  });
  const next = useRef(0);

  // The loop: type the amount a character at a time, show the category, press
  // save, lift the amount away and post it to the saved row, then go again.
  const run = useCallback(
    (i: number, start: number) => {
      const entry = ENTRIES[i]!;
      let t = start;
      later(t, () => setS((p) => ({ ...p, i, typed: 0, chip: false, press: false, out: false })));
      for (let k = 1; k <= entry.amount.length; k++) {
        t += 150;
        later(t, () => setS((p) => ({ ...p, typed: k })));
      }
      t += 260;
      later(t, () => setS((p) => ({ ...p, chip: true })));
      t += 760;
      later(t, () => setS((p) => ({ ...p, press: true })));
      t += 150;
      later(t, () => setS((p) => ({ ...p, press: false, out: true, saved: i })));
      t += 420;
      later(t, () => {
        clear();
        next.current = (i + 1) % ENTRIES.length;
        run(next.current, 0);
      });
    },
    [clear, later],
  );

  // Typing is content, not travel, so it runs under Reduce Motion too.
  useEffect(() => {
    if (!active) return;
    run(next.current, next.current === 0 && s.saved < 0 ? 1000 : 300);
    return clear;
    // Starting and stopping only; the loop owns its own state from here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const entry = ENTRIES[s.i]!;
  const saved = s.saved >= 0 ? ENTRIES[s.saved]! : null;
  const ink = theme.colors.textOnAccent;
  const chipInk = inkOn(ink);

  const sweep = useSharedValue(0);
  const labels = useSharedValue(0);
  useEffect(() => {
    sweep.value = withDelay(80, withTiming(1, { duration: 760, easing: easing.decelerate }));
    labels.value = withDelay(700, withTiming(1, { duration: 320, easing: linear }));
  }, [labels, sweep]);

  // scaleX from the left edge, written as a centred scale plus the shift that
  // pins the left edge, so it does not depend on transform-origin support.
  // Under Reduce Motion the slab fades in at full size instead.
  const shapeStyle = useAnimatedStyle(() =>
    travel
      ? {
          transform: [
            { translateX: -(1 - sweep.value) * (SHAPE_W / 2) },
            { scaleX: Math.max(sweep.value, 0.001) },
          ],
        }
      : { opacity: sweep.value },
  );
  const labelsStyle = useAnimatedStyle(() => ({ opacity: labels.value }));

  const amountOpacity = useTween(s.out ? 0 : 1, 260, easing.accelerate);
  const amountY = useTween(s.out ? -18 : 0, 260, easing.accelerate);
  const amountStyle = useAnimatedStyle(() => ({
    opacity: amountOpacity.value,
    transform: [{ translateY: amountY.value * travel }],
  }));

  const chipOn = s.chip && !s.out;
  const chipP = useTween(chipOn ? 1 : 0, 320);
  const chipStyle = useAnimatedStyle(() => ({
    opacity: chipP.value,
    transform: [{ translateY: (1 - chipP.value) * 8 * travel }],
  }));

  const checkScale = useTween(s.press ? 0.86 : 1, 140);
  const checkStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - (1 - checkScale.value) * travel }],
  }));

  const savedP = useTween(saved ? 1 : 0, 320, easing.decelerate);
  const savedStyle = useAnimatedStyle(() => ({
    opacity: savedP.value,
    transform: [{ translateY: (1 - savedP.value) * 10 * travel }],
  }));

  return (
    <View style={styles.fill}>
      <Animated.View style={[styles.shape, shapeStyle]}>
        <Svg width={SHAPE_W} height={SHAPE_H} viewBox={`0 0 ${SHAPE_W} ${SHAPE_H}`} {...decorativeSvgProps}>
          <Path d="M0 0H230A160 160 0 0 1 230 320H0Z" fill={theme.colors.brand} />
        </Svg>
      </Animated.View>

      <Animated.View style={[styles.abs, { left: 24, top: 64 }, labelsStyle]}>
        <RNText style={{ fontFamily: theme.fontFamily.semibold, fontSize: 14, letterSpacing: 0.2, color: ink }}>
          New expense
        </RNText>
      </Animated.View>

      <Animated.View style={[styles.abs, styles.amountRow, labelsStyle]}>
        <Animated.View style={[styles.amountRow, styles.amountInner, amountStyle]}>
          <RNText
            style={{
              fontFamily: theme.fontFamily.regular,
              fontSize: 76,
              lineHeight: 84,
              letterSpacing: -3,
              color: ink,
            }}
          >
            {`₹${entry.amount.slice(0, s.typed)}`}
          </RNText>
          {!s.chip && !s.out ? <Caret color={ink} /> : null}
        </Animated.View>
      </Animated.View>

      <Animated.View style={[styles.abs, styles.chipRow, chipStyle]}>
        <View style={[styles.chip, { backgroundColor: ink }]}>
          <CategoryTile icon={entry.icon} hue={entry.hue} color={categoryColor(entry.hue)} size={32} round />
          <RNText style={{ fontFamily: theme.fontFamily.medium, fontSize: 15, color: chipInk }}>
            {entry.name}
          </RNText>
        </View>
        <RNText style={{ fontFamily: theme.fontFamily.medium, fontSize: 14, color: ink }}>{entry.meta}</RNText>
      </Animated.View>

      <Animated.View style={[styles.abs, styles.check, { backgroundColor: ink }, labelsStyle]}>
        <Animated.View style={checkStyle}>
          <Svg width={26} height={26} viewBox="0 0 26 26" {...decorativeSvgProps}>
            <Path
              d="M5 13.5 10.5 19 21 7.5"
              fill="none"
              stroke={theme.colors.brand}
              strokeWidth={2.6}
              strokeLinecap="square"
            />
          </Svg>
        </Animated.View>
      </Animated.View>

      <Animated.View
        style={[styles.abs, styles.savedRow, { borderTopColor: theme.colors.surfaceMuted }, savedStyle]}
      >
        <View style={styles.savedLeft}>
          <Svg width={16} height={16} viewBox="0 0 16 16" {...decorativeSvgProps}>
            <Path
              d="M3 8.5 6.5 12 13 4.5"
              fill="none"
              stroke={theme.colors.positive}
              strokeWidth={2}
              strokeLinecap="square"
            />
          </Svg>
          <RNText style={{ fontFamily: theme.fontFamily.regular, fontSize: 15, color: theme.colors.textSecondary }}>
            {`Saved to ${(saved ?? ENTRIES[0]!).name}`}
          </RNText>
        </View>
        <RNText style={{ fontFamily: theme.fontFamily.semibold, fontSize: 15, color: theme.colors.textPrimary }}>
          {`−₹${(saved ?? ENTRIES[0]!).amount}`}
        </RNText>
      </Animated.View>
    </View>
  );
}

function Caret({ color }: { color: string }) {
  const on = useSharedValue(1);
  useEffect(() => {
    on.value = withRepeat(
      withSequence(withDelay(500, withTiming(0, { duration: 0 })), withDelay(500, withTiming(1, { duration: 0 }))),
      -1,
      false,
    );
  }, [on]);
  const style = useAnimatedStyle(() => ({ opacity: on.value }));
  return <Animated.View style={[styles.caret, { backgroundColor: color }, style]} />;
}

/* ------------------------------------------------------------------------------------------ */
/* 3 · Ring                                                                                    */
/* ------------------------------------------------------------------------------------------ */

type Slice = { key: string; label: string; hue: string; pct: number; amount: number };

const SLICES: readonly Slice[] = [
  { key: 'food', label: 'Food', hue: 'food', pct: 28, amount: 11860 },
  { key: 'rent', label: 'Rent', hue: 'rent', pct: 22, amount: 9320 },
  { key: 'shopping', label: 'Shopping', hue: 'shopping', pct: 12, amount: 5090 },
  { key: 'transport', label: 'Transport', hue: 'transport', pct: 14, amount: 5940 },
  { key: 'health', label: 'Health', hue: 'health', pct: 14, amount: 5930 },
  { key: 'other', label: 'Other', hue: 'other', pct: 10, amount: 4240 },
];
const TOTAL = 42380;
const RING = 272;

const inr = (n: number) => Math.round(n).toLocaleString('en-IN');

function RingHero({ active }: { active: boolean }) {
  const theme = useTheme();
  const travel = useTravel();
  const { later, clear } = useTimers();

  /** -1 is the month's total; 0… are slices. */
  const [spot, setSpot] = useState(-1);
  const [shown, setShown] = useState(-1);
  const fade = useSharedValue(1);
  const spotRef = useRef(-1);

  const segments: DonutSegment[] = SLICES.map((slice) => ({
    key: slice.key,
    share: slice.pct / 100,
    color: categoryColor(slice.hue, theme.mode),
    label: slice.label,
  }));

  // The total counts up while the ring sweeps in.
  const [count, setCount] = useState(0);
  useEffect(() => {
    let frame = 0;
    const start = Date.now() + 300;
    const tick = () => {
      const p = Math.max(0, Math.min(1, (Date.now() - start) / 1100));
      setCount(TOTAL * (1 - Math.pow(1 - p, 3)));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  // Spotlight: every 2.2 s the next slice lifts out and the centre swaps to it.
  // The old label fades out first, then the new one fades up, so two never overlap.
  useEffect(() => {
    if (!active) return;
    const step = (first: boolean) => {
      later(first ? 2400 : 2200, () => {
        const nextSpot = spotRef.current + 1 >= SLICES.length ? -1 : spotRef.current + 1;
        spotRef.current = nextSpot;
        setSpot(nextSpot);
        fade.value = withTiming(0, { duration: 190, easing: easing.standard });
        later(190, () => {
          setShown(nextSpot);
          fade.value = withTiming(1, { duration: 240, easing: easing.decelerate });
        });
        step(false);
      });
    };
    step(true);
    return clear;
  }, [active, clear, fade, later]);

  const labelStyle = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ translateY: (1 - fade.value) * 6 * travel }],
  }));

  const legend = useSharedValue(0);
  useEffect(() => {
    legend.value = withDelay(1000, withTiming(1, { duration: 420, easing: easing.decelerate }));
  }, [legend]);
  const legendStyle = useAnimatedStyle(() => ({
    opacity: legend.value,
    transform: [{ translateY: (1 - legend.value) * 16 * travel }],
  }));

  const current = shown >= 0 ? SLICES[shown]! : null;
  const title = current ? current.label.toUpperCase() : 'THIS MONTH';
  const titleColor = current ? categoryColor(current.hue, theme.mode) : theme.colors.textTertiary;
  const figure = current ? current.amount : count;
  const sub = current ? `${current.pct}% of spending` : 'Spent so far';

  return (
    <View style={[styles.center, styles.ringHero]}>
      <DonutChart
        segments={segments}
        size={RING}
        thickness={40}
        animate
        gradientId="onboarding-ring"
        selectedKey={spot >= 0 ? SLICES[spot]!.key : null}
      >
        <Animated.View style={[styles.ringCenter, labelStyle]}>
          <RNText style={{ fontFamily: theme.fontFamily.semibold, fontSize: 12, letterSpacing: 1, color: titleColor }}>
            {title}
          </RNText>
          <RNText
            style={{
              fontFamily: theme.fontFamily.display,
              fontSize: 32,
              lineHeight: 38,
              letterSpacing: -1,
              color: theme.colors.textPrimary,
              fontVariant: ['tabular-nums'],
            }}
          >
            {`₹${inr(figure)}`}
          </RNText>
          <RNText style={{ fontFamily: theme.fontFamily.regular, fontSize: 13, color: theme.colors.textTertiary }}>
            {sub}
          </RNText>
        </Animated.View>
      </DonutChart>

      <Animated.View style={[styles.legend, legendStyle]}>
        {SLICES.map((slice, i) => (
          <View key={slice.key} style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: categoryColor(slice.hue, theme.mode) }]} />
            <RNText
              style={{
                fontFamily: theme.fontFamily.regular,
                fontSize: 13,
                color: spot === -1 || spot === i ? theme.colors.textSecondary : theme.colors.textTertiary,
              }}
            >
              {slice.label}
            </RNText>
          </View>
        ))}
      </Animated.View>
    </View>
  );
}

/* ------------------------------------------------------------------------------------------ */

const styles = StyleSheet.create({
  root: { flex: 1 },
  fill: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  topBar: {
    height: 56,
    paddingHorizontal: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  steps: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepHit: { paddingVertical: 12 },
  stepBar: { height: 4, borderRadius: 2 },
  skip: { paddingVertical: 10, paddingHorizontal: 4 },
  skipSpace: { height: 40 },
  skipText: { fontSize: 15 },
  page: { flex: 1 },
  copy: { paddingHorizontal: 24, paddingTop: 8 },
  ctaWrap: { paddingHorizontal: 24, paddingTop: 28 },
  cta: {
    height: 64,
    borderRadius: 32,
    paddingLeft: 28,
    paddingRight: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ctaText: { fontSize: 17 },
  knob: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  grid: {
    width: TILE * 3 + TILE_GAP * 2,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: TILE_GAP,
  },
  tile: { width: TILE, height: TILE },
  abs: { position: 'absolute' },
  shape: { position: 'absolute', left: 0, top: SHAPE_TOP, width: SHAPE_W, height: SHAPE_H },
  amountRow: { left: 20, top: 92, height: 84, flexDirection: 'row', alignItems: 'center' },
  amountInner: { left: 0, top: 0, gap: 4 },
  caret: { width: 3, height: 60 },
  chipRow: { left: 24, top: 200, flexDirection: 'row', alignItems: 'center', gap: 12 },
  chip: {
    height: 44,
    borderRadius: 22,
    paddingLeft: 6,
    paddingRight: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  check: {
    left: 284,
    top: 246,
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savedRow: {
    left: 24,
    right: 24,
    top: 372,
    height: 48,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  savedLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ringHero: { gap: 24 },
  ringCenter: { alignItems: 'center', gap: 2 },
  legend: {
    width: 318,
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 10,
  },
  legendItem: { width: 106, flexDirection: 'row', alignItems: 'center', gap: 8 },
  swatch: { width: 12, height: 12, borderRadius: 4 },
});
