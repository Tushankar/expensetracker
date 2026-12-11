import { useMemo } from 'react';
import { Platform } from 'react-native';
import {
  Easing,
  useReducedMotion,
  withDelay,
  withTiming,
  type LayoutAnimation,
} from 'react-native-reanimated';

/** How far a block rises as it settles, in dp. Enough to register, no more. */
const RISE = 14;
const DURATION = 440;
/** The web entrance's length, as set on `[data-paisa-rise]` in `web.css`. */
export const ENTRANCE_DURATION = 460;
/** Stagger between neighbouring blocks, capped so a long screen never waits. */
const STAGGER = 55;
const MAX_STEPS = 6;

/** Stagger delay for the block at `order`, in ms. Shared with the web entrance. */
export function entranceDelay(order: number): number {
  return Math.min(Math.max(order, 0), MAX_STEPS) * STAGGER;
}

// Created once at module scope: easing functions are worklets, and building one
// per mount would hand the UI thread a new closure every time a card appears.
const settle = Easing.out(Easing.cubic);

/** A custom entering animation, in the shape Reanimated's `entering` prop takes. */
type Entrance = () => LayoutAnimation;

/**
 * A block settling into place the first time a screen fills.
 *
 *   <Animated.View entering={useEntrance(2)}>…</Animated.View>
 *
 * Transform-only, on purpose. Fading a view that holds native Liquid Glass — or an
 * iOS blur, or Android's blur target — stops it rendering as glass while its alpha
 * is below one, so an opacity entrance makes every card flash flat for a moment.
 * Rising and scaling costs the glass nothing: it is glass from the first frame.
 *
 * `order` staggers neighbours top to bottom. It only runs on mount, so data
 * arriving later, a refetch, or a pull-to-refresh never replays it — motion here
 * confirms the screen has arrived, it does not perform on every update.
 *
 * Returns `undefined` under Reduce Motion, which Reanimated reads as "no
 * entrance at all" — and on the web, where Reanimated only runs its predefined
 * entrances and warns about a custom one instead of playing it. `Rise` covers
 * the web with a CSS entrance instead.
 */
export function useEntrance(order = 0): Entrance | undefined {
  const reduceMotion = useReducedMotion();

  return useMemo(() => {
    if (reduceMotion || Platform.OS === 'web') return undefined;

    const delay = entranceDelay(order);

    const entrance: Entrance = () => {
      'worklet';
      return {
        initialValues: {
          transform: [{ translateY: RISE }, { scale: 0.985 }],
        },
        animations: {
          transform: [
            { translateY: withDelay(delay, withTiming(0, { duration: DURATION, easing: settle })) },
            { scale: withDelay(delay, withTiming(1, { duration: DURATION, easing: settle })) },
          ],
        },
      };
    };

    return entrance;
  }, [order, reduceMotion]);
}
