/**
 * Raw colour values. Nothing in the app should import these directly: they exist
 * only so that `colors.ts` can compose semantic tokens from a single source of
 * truth.
 *
 * The app is dark-only. Every accent sits on the same neutral graphite ramp, so
 * the ground never carries a hue of its own and the accent is the one colour on
 * screen that means "act here" or "this is selected". Nothing glows: surfaces are
 * separated by a step in lightness and a hairline, the way a ledger separates rows.
 *
 * Ledger green is the house look and the default.
 */

export type AccentId = 'gold' | 'violet' | 'green' | 'red';
export type ThemeMode = 'dark' | 'light';
export type ThemePreference = 'system' | ThemeMode;

/**
 * One soft bloom in the ambient field. The house look has none; the type stays so
 * the field component keeps compiling if an accent ever wants light again.
 */
export type AuroraBloom = {
  color: string;
  opacity: number;
  cx?: number;
  cy?: number;
  rx?: number;
  ry?: number;
};

/**
 * Chart and decoration hues, shared by every accent. Meaning still goes through
 * `brand`, `positive` and `negative`; these only tell categories apart.
 */
export const signature = {
  gold: '#E3BE74',
  mint: '#8FD6B4',
  /** Lavender, kept for chart slices only. */
  violet: '#B3ADF0',
  ivory: '#ECEEF0',
} as const;

export type AccentSpec = {
  id: AccentId;
  label: string;

  /** Canvas, card, nested card, muted fill, pressed, strong border. */
  ink: {
    canvas: string;
    surface: string;
    elevated: string;
    muted: string;
    strong: string;
    border: string;
  };

  /** Body text. */
  textPrimary?: string;
  textSecondary: string;
  /** The quietest text in the app. 5:1 or better on `ink.elevated`. */
  textTertiary: string;

  /** Solid brand fill. */
  brand: string;
  brandPressed: string;
  /** Brand as text or an icon on a dark surface: lighter than `brand`. */
  brandText: string;
  brandSurface: string;
  /** Kept for the type; no surface in the house look draws a glow. */
  brandGlow: string;
  /** Text that sits on a `brand` fill. */
  textOnAccent: string;

  /** The lead card on a screen: one step up from a card, no gradient. */
  heroSurface: string;
  heroSurfaceEnd: string;
  heroTile: string;
  heroBorder: string;
  heroTextMuted: string;
  aurora?: readonly AuroraBloom[];
};

/**
 * Graphite: a neutral ramp with a trace of blue so it reads cool and clean rather
 * than brown. Shared by every accent.
 */
const graphite = {
  canvas: '#0E1013',
  surface: '#15181C',
  elevated: '#1B1E23',
  muted: '#22262B',
  strong: '#2A2F35',
  border: '#363C43',
} as const;

const neutralText = {
  textPrimary: signature.ivory,
  textSecondary: '#B3B9C0',
  textTertiary: '#8F969E',
  heroSurface: '#181B20',
  heroSurfaceEnd: '#181B20',
  heroTile: '#20242A',
  heroBorder: 'rgba(255, 255, 255, 0.09)',
  heroTextMuted: '#B3B9C0',
  aurora: [] as readonly AuroraBloom[],
};

export const accents: Record<AccentId, AccentSpec> = {
  /**
   * Ledger. A deep, slightly blue green: money and trust, and far enough from the
   * lighter mint of `money.in` that a primary button is never read as income.
   * Too light for white text, so the mark on it is near-black (6.4:1).
   */
  green: {
    id: 'green',
    label: 'Ledger',
    ink: graphite,
    ...neutralText,
    brand: '#34A97D',
    brandPressed: '#2C946D',
    brandText: '#4FC496',
    brandSurface: '#14261F',
    brandGlow: 'rgba(52, 169, 125, 0)',
    textOnAccent: '#04130D',
  },

  /** Amber. The old champagne, flattened into a signal rather than a metal. */
  gold: {
    id: 'gold',
    label: 'Amber',
    ink: graphite,
    ...neutralText,
    brand: '#E6B04E',
    brandPressed: '#D09C3E',
    brandText: '#EDBE66',
    brandSurface: '#2A2416',
    brandGlow: 'rgba(230, 176, 78, 0)',
    textOnAccent: '#1A1305',
  },

  /**
   * Cobalt. The id stays `violet` because it is stored in the accent store; the
   * colour moved off purple, which read as a template default.
   */
  violet: {
    id: 'violet',
    label: 'Cobalt',
    ink: graphite,
    ...neutralText,
    brand: '#5B8DEF',
    brandPressed: '#4A7BDB',
    brandText: '#7FA6F4',
    brandSurface: '#17213A',
    brandGlow: 'rgba(91, 141, 239, 0)',
    textOnAccent: '#050B19',
  },

  red: {
    id: 'red',
    label: 'Crimson',
    ink: graphite,
    ...neutralText,
    brand: '#D9485A',
    brandPressed: '#C23A4C',
    brandText: '#F08593',
    brandSurface: '#2E161B',
    brandGlow: 'rgba(217, 72, 90, 0)',
    textOnAccent: '#FFFFFF',
  },
};

/**
 * Cool neutral studio light ramp matching `graphite`.
 * Off-pure-white canvas (`#F2F4F7`) lets luminous `#FFFFFF` Liquid Glass slabs
 * catch light along their top rim and float cleanly above the ground.
 */
const lightGraphite = {
  canvas: '#F2F4F7',
  surface: '#FFFFFF',
  elevated: '#FAFBFD',
  muted: '#EAECEF',
  strong: '#DFE3E8',
  border: '#D1D6DD',
} as const;

const lightText = {
  textPrimary: '#111418',
  textSecondary: '#4A525D',
  textTertiary: '#66707D',
  heroSurface: '#FFFFFF',
  heroSurfaceEnd: '#F6F8FA',
  heroTile: '#ECEFF3',
  heroBorder: 'rgba(17, 20, 24, 0.08)',
  heroTextMuted: '#505863',
  aurora: [] as readonly AuroraBloom[],
};

export const lightAccents: Record<AccentId, AccentSpec> = {
  green: {
    id: 'green',
    label: 'Ledger',
    ink: lightGraphite,
    ...lightText,
    brand: '#24946B',
    brandPressed: '#1E7D5A',
    brandText: '#1A7A56',
    brandSurface: '#E4F4ED',
    brandGlow: 'rgba(36, 148, 107, 0)',
    textOnAccent: '#FFFFFF',
  },

  gold: {
    id: 'gold',
    label: 'Amber',
    ink: lightGraphite,
    ...lightText,
    brand: '#C98A22',
    brandPressed: '#B0771A',
    brandText: '#9B650D',
    brandSurface: '#FBF2DF',
    brandGlow: 'rgba(201, 138, 34, 0)',
    textOnAccent: '#FFFFFF',
  },

  violet: {
    id: 'violet',
    label: 'Cobalt',
    ink: lightGraphite,
    ...lightText,
    brand: '#3E6FE0',
    brandPressed: '#2F5EC9',
    brandText: '#2D59C4',
    brandSurface: '#E7EEFC',
    brandGlow: 'rgba(62, 111, 224, 0)',
    textOnAccent: '#FFFFFF',
  },

  red: {
    id: 'red',
    label: 'Crimson',
    ink: lightGraphite,
    ...lightText,
    brand: '#CC3347',
    brandPressed: '#B32639',
    brandText: '#B8283B',
    brandSurface: '#FCE8EB',
    brandGlow: 'rgba(204, 51, 71, 0)',
    textOnAccent: '#FFFFFF',
  },
};

export const accentList: readonly AccentSpec[] = [
  accents.green,
  accents.gold,
  accents.violet,
  accents.red,
];

/**
 * Direction of money. Shared by every accent and never used decoratively — a green
 * chip that does not mean income is a bug.
 *
 * `in` is the success colour and `out` the danger colour, app-wide. Both are held
 * a step softer than a traffic light: on a dark premium surface a saturated
 * #00FF-anything reads as neon, and the meaning survives the softening.
 */
export const money = {
  in: '#7CD3A2',
  inSurface: 'rgba(124, 211, 162, 0.13)',
  out: '#F2777F',
  outSurface: 'rgba(242, 119, 127, 0.13)',
} as const;

export const lightMoney = {
  in: '#1C8552',
  inSurface: 'rgba(28, 133, 82, 0.12)',
  out: '#C93643',
  outSurface: 'rgba(201, 54, 67, 0.12)',
} as const;

/**
 * Warning is orange rather than amber so it can never be mistaken for the
 * amber accent: a budget at 85% and a selected chip must not share a hue.
 */
export const amber = { base: '#F0A35A', surface: 'rgba(240, 163, 90, 0.13)' } as const;
export const blue = { base: '#8DB3F5', surface: 'rgba(141, 179, 245, 0.13)' } as const;
export const lightAmber = { base: '#C26A1B', surface: 'rgba(194, 106, 27, 0.12)' } as const;
export const lightBlue = { base: '#2D62C8', surface: 'rgba(45, 98, 200, 0.12)' } as const;

/**
 * Category hues, shared by every accent so a chart reads the same way whichever
 * brand colour is active.
 *
 * Vivid and fully saturated: each category owns one colour, and that colour is
 * its icon tile, its slice of the ring and its legend swatch. On the graphite
 * canvas a saturated fill reads as a confident, printed colour. The old pastels
 * at one lightness turned to mud the moment a chart dimmed them.
 *
 * Spaced around the wheel so neighbouring slices stay apart. Food takes the
 * yellow, the category people log most. Meaning still goes through `brand`,
 * `positive` and `negative`: these only tell categories apart.
 *
 * Some keys are deliberate aliases. Home *is* the bills group, Financial *is*
 * investments, Personal leads with education, and Alcohol shares rent's orange.
 * Giving each its own near-duplicate colour would make a chart harder to read.
 */
export const categoryHues = {
  food: '#FFC42E',
  rent: '#FF8A3D',
  transport: '#3B82F6',
  shopping: '#EC4899',
  bills: '#FF5A5F',
  health: '#14C8A0',
  entertainment: '#A855F7',
  education: '#6366F1',
  investment: '#34A97D',
  income: '#7CD3A2',
  transfer: '#8A94A6',
  other: '#6B7489',
  grocery: '#A3D93B',
  travel: '#06B6D4',
  home: '#FF5A5F',
  alcohol: '#FF8A3D',
  financial: '#34A97D',
  personal: '#6366F1',
} as const;

/**
 * Where each hue runs to along its slice of a ring: a step round the wheel and a
 * little deeper, so neighbouring slices flow into one another the way a colour
 * wheel does. Charts only. Surfaces and tiles stay flat.
 */
export const categoryHueEnds: Record<keyof typeof categoryHues, string> = {
  food: '#FF9A1F',
  rent: '#FF5A3C',
  transport: '#4F46E5',
  shopping: '#C13BD3',
  bills: '#E2366B',
  health: '#0EA5A5',
  entertainment: '#7C3AED',
  education: '#4338CA',
  investment: '#1F8F6A',
  income: '#34A97D',
  transfer: '#6B7489',
  other: '#535C70',
  grocery: '#5CBF4A',
  travel: '#0E8FC7',
  home: '#E2366B',
  alcohol: '#FF5A3C',
  financial: '#1F8F6A',
  personal: '#4338CA',
};

/**
 * Deepened category hues for light surfaces, where the vivid fills would fail AA
 * as text and hairline marks. Same families as the dark table, one step darker.
 * Icon tiles keep the vivid fill in both modes: they carry their own ink.
 */
export const lightCategoryHues: Record<keyof typeof categoryHues, string> = {
  food: '#B7791F',
  rent: '#C2410C',
  transport: '#1D4ED8',
  shopping: '#BE185D',
  bills: '#C8283A',
  health: '#0F7F6B',
  entertainment: '#7E22CE',
  education: '#4338CA',
  investment: '#1E7A58',
  income: '#1C8552',
  transfer: '#565A69',
  other: '#545B6E',
  grocery: '#4D7C0F',
  travel: '#0E7490',
  home: '#C8283A',
  alcohol: '#C2410C',
  financial: '#1E7A58',
  personal: '#4338CA',
};

export type CategoryHue = keyof typeof categoryHues;

/**
 * Quick-action tiles on Home. `glyph` says whether the fill needs a dark mark.
 *
 * `expense` is the primary action, so it follows the active accent rather than a
 * fixed hue — see `QuickActions`. Its entry here is only the fallback.
 */
export const actionHues: Record<string, { fill: string; glyph: 'dark' | 'light' }> = {
  expense: { fill: signature.gold, glyph: 'dark' },
  income: { fill: signature.mint, glyph: 'dark' },
  transfer: { fill: '#FFB38A', glyph: 'dark' },
  accounts: { fill: '#92B4FF', glyph: 'dark' },
};

export type ActionHue = keyof typeof actionHues;

/**
 * Merchant monogram tints. Picked deterministically from the merchant name so a
 * given brand always gets the same colour without shipping anyone's trademark.
 *
 * `fill` is the hue itself; the avatar lays it down as a translucent wash with
 * the letter in the full colour, so a list of monograms reads as glass rather
 * than as a row of sweets. `text` is the mark for a solid fill of the same hue.
 */
export const merchantTints: readonly { fill: string; text: string }[] = [
  { fill: signature.mint, text: '#0B1A14' },
  { fill: signature.gold, text: '#1A1508' },
  { fill: '#F2A7B8', text: '#2A0F17' },
  { fill: '#92B4FF', text: '#0B1326' },
  { fill: '#E0A6F2', text: '#1F0F26' },
  { fill: '#FFB38A', text: '#2A150A' },
  { fill: '#8FD3F7', text: '#0A1A24' },
  { fill: '#FF8F8F', text: '#2A0D0D' },
];
