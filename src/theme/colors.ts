import { shadeBlack, sheenWhite, withAlpha } from './alpha';
import {
  accents,
  actionHues,
  amber,
  blue,
  categoryHues,
  lightAccents,
  lightAmber,
  lightBlue,
  lightCategoryHues,
  lightMoney,
  merchantTints,
  money,
  signature,
  type AccentId,
  type AccentSpec,
  type ActionHue,
  type CategoryHue,
  type ThemeMode,
} from './palette';

/**
 * Semantic colour tokens. Every component reads from this shape, never from the
 * raw palette, so swapping the accent recolours the whole app at once.
 *
 * Every surface and every edge in here is translucent. That is the single change
 * that made the glass go all the way down: a component that writes
 * `backgroundColor: colors.surfaceMuted` is now painting a pane of tinted glass
 * over the ambient colour field, without knowing anything about it. Anything that
 * wants the full material — a real backdrop blur, a sheen, a lit rim — reaches for
 * `GlassSurface` instead, and the two agree because the alphas were chosen
 * together.
 *
 * The one token that stays opaque is `background`. It is the bottom of the stack,
 * and something has to be.
 */
export type ColorTokens = {
  background: string;
  /** Raised surfaces: cards, sheets, the tab bar. */
  surface: string;
  /** A card nested inside a card. */
  surfaceElevated: string;
  /** Quiet fills: icon tiles, inert chips, input backgrounds. */
  surfaceMuted: string;
  /** Pressed states and progress tracks. */
  surfaceStrong: string;

  border: string;
  borderStrong: string;
  divider: string;

  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  /** Text that sits on a `brand` fill. */
  textOnAccent: string;

  brand: string;
  brandPressed: string;
  brandSurface: string;
  /** Brand as text or an icon on a dark surface. */
  brandText: string;
  brandGlow: string;

  /** High-contrast neutral fill for primary actions. */
  inverse: string;
  inversePressed: string;
  textOnInverse: string;

  /** Success: money in, on track, saved. */
  positive: string;
  positiveSurface: string;
  /** Danger: money out of budget, errors, destructive actions. */
  negative: string;
  negativeSurface: string;
  warning: string;
  warningSurface: string;
  info: string;
  infoSurface: string;

  /**
   * The house hues, the same under every accent. Chart and decoration hues
   * only. For decoration and charts —
   * meaning still goes through `brand`, `positive` and `negative`.
   */
  gold: string;
  goldSurface: string;
  mint: string;
  mintSurface: string;
  violet: string;
  violetSurface: string;

  /** The balance card. Anything inside it reads from these, not from `surface`. */
  heroSurface: string;
  heroSurfaceEnd: string;
  heroBorder: string;
  heroText: string;
  heroTextMuted: string;
  heroTile: string;
  heroTileBorder: string;
  heroPositive: string;
  heroNegative: string;

  overlay: string;
  skeleton: string;
  skeletonHighlight: string;
  ripple: string;
  focusRing: string;
};

function build(accent: AccentSpec, mode: ThemeMode = 'dark'): ColorTokens {
  const isLight = mode === 'light';
  const edge = isLight ? shadeBlack : sheenWhite;
  const flow = isLight ? lightMoney : money;
  const warn = isLight ? lightAmber : amber;
  const infoTone = isLight ? lightBlue : blue;

  return {
    background: accent.ink.canvas,

    surface: withAlpha(accent.ink.surface, isLight ? 0.88 : 0.94),
    surfaceElevated: withAlpha(accent.ink.elevated, isLight ? 0.92 : 0.96),
    surfaceMuted: withAlpha(accent.ink.muted, 0.72),
    surfaceStrong: withAlpha(accent.ink.strong, 0.86),

    border: edge(isLight ? 0.08 : 0.09),
    borderStrong: edge(isLight ? 0.15 : 0.16),
    divider: edge(isLight ? 0.07 : 0.06),

    textPrimary: accent.textPrimary ?? '#FFFFFF',
    textSecondary: accent.textSecondary,
    textTertiary: accent.textTertiary,
    textOnAccent: accent.textOnAccent,

    brand: accent.brand,
    brandPressed: accent.brandPressed,
    brandSurface: isLight ? accent.brandSurface : withAlpha(accent.brandText, 0.16),
    brandText: accent.brandText,
    brandGlow: accent.brandGlow,

    inverse: isLight ? '#15181C' : (accent.textPrimary ?? '#FFFFFF'),
    inversePressed: isLight ? '#262B32' : '#D3D7DC',
    textOnInverse: isLight ? '#FFFFFF' : '#0E1013',

    positive: flow.in,
    positiveSurface: flow.inSurface,
    negative: flow.out,
    negativeSurface: flow.outSurface,
    warning: warn.base,
    warningSurface: warn.surface,
    info: infoTone.base,
    infoSurface: infoTone.surface,

    gold: signature.gold,
    goldSurface: withAlpha(signature.gold, 0.14),
    mint: signature.mint,
    mintSurface: withAlpha(signature.mint, 0.14),
    violet: signature.violet,
    violetSurface: withAlpha(signature.violet, 0.14),

    heroSurface: accent.heroSurface,
    heroSurfaceEnd: accent.heroSurfaceEnd,
    heroBorder: accent.heroBorder,
    heroText: accent.textPrimary ?? '#FFFFFF',
    heroTextMuted: accent.heroTextMuted,
    heroTile: isLight ? shadeBlack(0.05) : shadeBlack(0.18),
    heroTileBorder: edge(isLight ? 0.09 : 0.1),
    heroPositive: flow.in,
    heroNegative: flow.out,

    overlay: withAlpha(accent.ink.canvas, isLight ? 0.36 : 0.72),
    skeleton: withAlpha(accent.ink.muted, 0.6),
    skeletonHighlight: edge(isLight ? 0.05 : 0.08),
    ripple: edge(0.06),
    focusRing: accent.brandText,
  };
}

export const colorsByMode: Record<ThemeMode, Record<AccentId, ColorTokens>> = {
  dark: {
    gold: build(accents.gold, 'dark'),
    violet: build(accents.violet, 'dark'),
    green: build(accents.green, 'dark'),
    red: build(accents.red, 'dark'),
  },
  light: {
    gold: build(lightAccents.gold, 'light'),
    violet: build(lightAccents.violet, 'light'),
    green: build(lightAccents.green, 'light'),
    red: build(lightAccents.red, 'light'),
  },
};

export const colorsByAccent: Record<AccentId, ColorTokens> = colorsByMode.dark;

/**
 * Resolve a spending category's accent. Shared across every theme.
 *
 * Takes a plain string as well as a known hue, because category colours are stored
 * on the server: a category created by a newer client can name a hue this build
 * has never heard of, and a chart band with no colour is worse than a grey one.
 */
export function categoryColor(hue: CategoryHue | string, mode: ThemeMode = 'dark'): string {
  const table = mode === 'light' ? lightCategoryHues : categoryHues;
  return table[hue as CategoryHue] ?? table.other;
}

/** Resolve a quick-action tile's fill and the mark that sits on it. */
export function actionStyle(hue: ActionHue): { fill: string; glyph: 'dark' | 'light' } {
  return actionHues[hue] ?? { fill: categoryHues.other, glyph: 'light' };
}

/**
 * Deterministic monogram tint for a merchant, so the same shop is always the same
 * colour in a list without shipping anyone's logo.
 */
export function merchantTint(name: string): { fill: string; text: string } {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return merchantTints[hash % merchantTints.length] ?? { fill: '#6E6690', text: '#FFFFFF' };
}

export type { ActionHue, CategoryHue };
