import { shadeBlack, sheenWhite, withAlpha } from './alpha';
import {
  accents,
  actionHues,
  amber,
  blue,
  categoryHueEnds,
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

/** sRGB relative luminance of a `#RRGGBB` colour, 0 (black) to 1 (white). */
function luminance(hex: string): number {
  const match = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match?.[1]) return 0;
  const value = parseInt(match[1], 16);
  const channel = (shift: number) => {
    const c = ((value >> shift) & 255) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
}

/** Ink for a glyph laid on a solid category fill. */
const TILE_INK_DARK = '#0E1013';
const TILE_INK_LIGHT = '#FFFFFF';

/**
 * The mark that sits on a solid fill: white on deep hues (blue, violet, magenta,
 * slate), graphite on bright ones (yellow, lime, teal, orange).
 *
 * Not strictly "whichever contrasts more". Mid-tone blues and magentas measure
 * a shade higher against black, but a black glyph on them reads muddy, and white
 * still clears the 3:1 that a graphic mark needs. The cut sits where both hold.
 */
export function inkOn(fill: string): string {
  return luminance(fill) < 0.26 ? TILE_INK_LIGHT : TILE_INK_DARK;
}

/**
 * A category's icon tile: a solid fill in its colour and the ink for the glyph.
 *
 * The fill is the vivid hue in both modes, because a tile carries its own ink and
 * does not need the deepened light-mode text colour. Income is the one exception.
 * It is a white tile with a green mark on dark (so money coming in stands apart
 * from every spending colour) and inverts to solid green on light, where white
 * would vanish into the surface.
 */
export function categoryTile(
  hue: CategoryHue | string | null | undefined,
  mode: ThemeMode = 'dark',
): { fill: string; ink: string } {
  if (hue === 'income') {
    return mode === 'light'
      ? { fill: lightMoney.in, ink: TILE_INK_LIGHT }
      : { fill: TILE_INK_LIGHT, ink: lightMoney.in };
  }
  const fill = categoryHues[(hue ?? 'other') as CategoryHue] ?? categoryHues.other;
  return { fill, ink: inkOn(fill) };
}

function toHsl(hex: string): [number, number, number] | null {
  const match = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match?.[1]) return null;
  const value = parseInt(match[1], 16);
  const r = ((value >> 16) & 255) / 255;
  const g = ((value >> 8) & 255) / 255;
  const b = (value & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function fromHsl(h: number, s: number, l: number): string {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const hex = (x: number) => Math.round(x * 255).toString(16).padStart(2, '0');
  return `#${hex(f(0))}${hex(f(8))}${hex(f(4))}`.toUpperCase();
}

/**
 * Where a ring slice's gradient runs to, given the slice's resolved colour.
 *
 * Charts are handed colours, not hue keys, so this looks the colour up in the
 * category table first and uses its tuned end. Anything else (a light-mode hue,
 * a colour from a newer server) steps a little round the wheel and a little
 * deeper, which is what the tuned ends do by hand.
 */
export function categoryGradientEnd(color: string): string {
  const needle = color.trim().toUpperCase();
  for (const key of Object.keys(categoryHues) as CategoryHue[]) {
    if (categoryHues[key].toUpperCase() === needle) return categoryHueEnds[key];
  }
  const hsl = toHsl(color);
  if (!hsl) return color;
  const [h, s, l] = hsl;
  return fromHsl((h + 348) % 360, s, Math.max(0, l - 0.08));
}

/**
 * Category colours for a chart's slices, kept apart.
 *
 * Hues belong to category *groups*, so Lunch and Dinner are both Food yellow. Two
 * neighbouring slices of one colour read as one slice. Each repeat of a colour
 * steps a little round the wheel and a little deeper, so it stays in its
 * family (still clearly "food") but has its own edge.
 */
export function distinctSliceColors(colors: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return colors.map((color) => {
    const key = color.trim().toUpperCase();
    const repeat = seen.get(key) ?? 0;
    seen.set(key, repeat + 1);
    if (repeat === 0) return color;
    const hsl = toHsl(color);
    if (!hsl) return color;
    const [h, sat, l] = hsl;
    return fromHsl((h + 360 - 9 * repeat) % 360, sat, Math.max(0.18, l - 0.09 * repeat));
  });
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
