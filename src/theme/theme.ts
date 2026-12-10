import { colorsByMode, type ColorTokens } from './colors';
import { glassByMode, type GlassTokens } from './glass';
import { duration, easing, pressScale, spring } from './motion';
import { accents, type AccentId, type ThemeMode } from './palette';
import { radius } from './radius';
import { shadows, type Shadows } from './shadows';
import { layout, spacing } from './spacing';
import { fontFamily, typeScale } from './typography';

/** The single object every component receives from `useTheme()`. */
export type Theme = {
  /** Which accent is active. Components should not branch on this — use tokens. */
  accent: AccentId;
  accentLabel: string;
  mode: ThemeMode;
  colors: ColorTokens;
  /** Liquid-glass materials. Read by `GlassSurface`, rarely by anything else. */
  glass: GlassTokens;
  shadows: Shadows;
  spacing: typeof spacing;
  layout: typeof layout;
  radius: typeof radius;
  type: typeof typeScale;
  fontFamily: typeof fontFamily;
  duration: typeof duration;
  easing: typeof easing;
  spring: typeof spring;
  pressScale: typeof pressScale;
};

const shared = {
  shadows,
  spacing,
  layout,
  radius,
  type: typeScale,
  fontFamily,
  duration,
  easing,
  spring,
  pressScale,
} as const;

function make(accent: AccentId, mode: ThemeMode): Theme {
  return {
    accent,
    accentLabel: accents[accent].label,
    mode,
    colors: colorsByMode[mode][accent],
    glass: glassByMode[mode][accent],
    ...shared,
  };
}

export const themesByMode: Record<ThemeMode, Record<AccentId, Theme>> = {
  dark: {
    gold: make('gold', 'dark'),
    violet: make('violet', 'dark'),
    green: make('green', 'dark'),
    red: make('red', 'dark'),
  },
  light: {
    gold: make('gold', 'light'),
    violet: make('violet', 'light'),
    green: make('green', 'light'),
    red: make('red', 'light'),
  },
};

export const themes: Record<AccentId, Theme> = themesByMode.dark;

/** Ledger green: the house look. The other accents stay one tap away in Settings. */
export const defaultTheme = themesByMode.dark.green;
