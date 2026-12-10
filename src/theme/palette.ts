/**
 * Raw colour values. Nothing in the app should import these directly — they exist
 * only so that `colors.ts` can compose semantic tokens from a single source of
 * truth.
 *
 * The app is dark-only and ships four accents. An accent is not just a brand
 * colour: it tints the whole neutral ramp, so a violet build has violet-cast
 * greys and a green build has green-cast greys. That tint is most of what makes
 * each one feel deliberate rather than recoloured.
 *
 * Champagne is the house look and the default: a cool ink canvas, warm ivory
 * text, a gold accent, and a violet and mint glow behind the glass.
 */

export type AccentId = 'gold' | 'violet' | 'green' | 'red';

/**
 * One soft bloom in the ambient field behind the glass.
 *
 * Geometry is optional and given as a fraction of the screen. Without it the
 * bloom takes the slot its index has in the default arrangement — see
 * `AmbientBackground`.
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
 * The house hues, shared by every accent.
 *
 * Gold is the champagne accent itself; mint and violet are the two glows it sits
 * between. They are exposed as tokens so a component that wants "the violet
 * glow" names it rather than re-typing a hex.
 */
export const signature = {
  gold: '#E8C987',
  mint: '#8FE3C4',
  /** Lavender: violet that still reads as text or a line on the dark canvas. */
  violet: '#B8AEFF',
  /** The saturated violet of the glow. Too dark for text; used for light only. */
  violetGlow: '#5B4BFF',
  /** The saturated mint of the glow. */
  mintGlow: '#2FB38A',
  ivory: '#F4F1EA',
} as const;

export type AccentSpec = {
  id: AccentId;
  label: string;

  /** Canvas → card → nested card → muted fill → pressed → strong border. */
  ink: {
    canvas: string;
    surface: string;
    elevated: string;
    muted: string;
    strong: string;
    border: string;
  };

  /** Body text. White unless the accent warms it. */
  textPrimary?: string;
  textSecondary: string;
  /**
   * The quietest text in the app, and the one the glass constrains.
   *
   * These are set from a measurement rather than by eye: the brightest surface the
   * material ladder can produce, over the brightest point of the ambient field, on
   * the platform whose fallback lightens instead of darkening. Lowering any of
   * them takes a caption under WCAG AA on that surface.
   */
  textTertiary: string;

  /** Solid brand fill. */
  brand: string;
  brandPressed: string;
  /** Brand as text or an icon on a dark surface — lighter than `brand`. */
  brandText: string;
  brandSurface: string;
  brandGlow: string;
  /**
   * Text that sits on a `brand` fill. Green is too light to carry white text, so
   * it takes near-black; the other two take white.
   */
  textOnAccent: string;

  /** The balance card: a deeper slab the rest of the screen sits under. */
  heroSurface: string;
  heroSurfaceEnd: string;
  heroTile: string;
  heroBorder: string;
  /**
   * Quiet text on the hero slab.
   *
   * Lifted a step in every accent: the slab carries a corner glow, and at that
   * glow's peak the old values measured 3.9-4.2:1. Behind glass the glow is
   * attenuated and these clear AA with room to spare, while still reading as
   * clearly quieter than the white beside them.
   */
  heroTextMuted: string;
  /**
   * The ambient field, when the accent wants its own light rather than the
   * default blooms derived from its brand colour.
   */
  aurora?: readonly AuroraBloom[];
};

export const accents: Record<AccentId, AccentSpec> = {
  /**
   * Champagne. The greys are warm rather than tinted by the accent — gold-cast
   * greys read as beige — and sit on a cool ink canvas, which is what keeps the
   * gold looking like metal instead of mustard.
   *
   * `textTertiary` was set from the same worst case as the others: the thickest
   * glass rung, at its brightest sheen, over the peak of the violet bloom, with a
   * lightening fallback on top. It measures 4.6:1 there.
   */
  gold: {
    id: 'gold',
    label: 'Champagne',
    ink: {
      canvas: '#0B0D12',
      surface: '#15171E',
      elevated: '#1B1E26',
      muted: '#22252F',
      strong: '#2A2E39',
      border: '#363A47',
    },
    textPrimary: signature.ivory,
    textSecondary: '#BFBCB4',
    textTertiary: '#ADAAA2',
    brand: signature.gold,
    brandPressed: '#D6B470',
    brandText: signature.gold,
    brandSurface: '#2A2518',
    brandGlow: 'rgba(232, 201, 135, 0.16)',
    // Near-black with a warm cast, 11:1 on the gold.
    textOnAccent: '#1A1508',
    heroSurface: '#1C1B25',
    heroSurfaceEnd: '#111218',
    heroTile: '#1A1B23',
    heroBorder: 'rgba(232, 201, 135, 0.2)',
    heroTextMuted: '#CFCBC2',
    // Violet high on the left, gold low on the right, mint along the bottom —
    // the three lights the glass sits between. Held at the strengths the
    // caption measurement above allows.
    aurora: [
      { color: signature.violetGlow, opacity: 0.28, cx: 0.1, cy: 0.07, rx: 0.82, ry: 0.3 },
      { color: signature.gold, opacity: 0.14, cx: 0.96, cy: 0.36, rx: 0.62, ry: 0.24 },
      { color: signature.mintGlow, opacity: 0.12, cx: 0.4, cy: 1, rx: 0.8, ry: 0.26 },
      { color: '#3B2FA8', opacity: 0.2, cx: 0.92, cy: 0.02, rx: 0.5, ry: 0.18 },
    ],
  },

  violet: {
    id: 'violet',
    label: 'Violet',
    ink: {
      canvas: '#07060F',
      surface: '#110F1D',
      elevated: '#171426',
      muted: '#1E1A30',
      strong: '#262138',
      border: '#332C48',
    },
    textSecondary: '#A29CBD',
    textTertiary: '#9690AE',
    brand: '#7856F0',
    brandPressed: '#6A46E0',
    // Lifted a step from #9B84FF: on accent glass the fill is this same hue, and
    // the old value cleared only 4.1:1 against it.
    brandText: '#A590FF',
    brandSurface: '#1C1638',
    brandGlow: 'rgba(165, 144, 255, 0.16)',
    textOnAccent: '#FFFFFF',
    heroSurface: '#221A4A',
    heroSurfaceEnd: '#150F2E',
    heroTile: '#291F55',
    heroBorder: 'rgba(155, 132, 255, 0.18)',
    heroTextMuted: '#C0BADA',
  },

  green: {
    id: 'green',
    label: 'Emerald',
    ink: {
      canvas: '#040C09',
      surface: '#0A1712',
      elevated: '#0E1F18',
      muted: '#122922',
      strong: '#173028',
      border: '#1E3C32',
    },
    textSecondary: '#8FA69C',
    textTertiary: '#8DA099',
    brand: '#00E28C',
    brandPressed: '#00C97C',
    brandText: '#00E28C',
    brandSurface: '#0C2B20',
    brandGlow: 'rgba(0, 226, 140, 0.16)',
    // Mint is far too light for white text; near-black on it reads at 11:1.
    textOnAccent: '#04120C',
    heroSurface: '#0B2119',
    heroSurfaceEnd: '#071510',
    heroTile: '#0E241B',
    heroBorder: 'rgba(0, 226, 140, 0.16)',
    heroTextMuted: '#ABBDB5',
  },

  red: {
    id: 'red',
    label: 'Crimson',
    ink: {
      canvas: '#0E0608',
      surface: '#1A1013',
      elevated: '#22161A',
      muted: '#2B1D22',
      strong: '#35252A',
      border: '#453137',
    },
    textSecondary: '#C6A8AE',
    textTertiary: '#AE8C92',
    brand: '#D12B40',
    brandPressed: '#B81F33',
    brandText: '#FF7A88',
    brandSurface: '#2E1219',
    brandGlow: 'rgba(255, 122, 136, 0.16)',
    textOnAccent: '#FFFFFF',
    heroSurface: '#3A1520',
    heroSurfaceEnd: '#1F0C12',
    heroTile: '#441A26',
    heroBorder: 'rgba(255, 122, 136, 0.18)',
    heroTextMuted: '#D1B9BD',
  },
};

export const accentList: readonly AccentSpec[] = [
  accents.gold,
  accents.violet,
  accents.green,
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
  in: signature.mint,
  inSurface: 'rgba(143, 227, 196, 0.14)',
  out: '#FF7E87',
  outSurface: 'rgba(255, 126, 135, 0.14)',
} as const;

/**
 * Warning is orange rather than amber so it can never be mistaken for the
 * champagne accent — a budget at 85% and a selected chip must not share a hue.
 */
export const amber = { base: '#FFA15E', surface: 'rgba(255, 161, 94, 0.14)' } as const;
export const blue = { base: '#92B4FF', surface: 'rgba(146, 180, 255, 0.14)' } as const;

/**
 * Chart and category hues, shared by every accent so a chart reads the same way
 * whichever brand colour is active.
 *
 * One lightness, twelve hues: pastels that sit on the dark glass without
 * glowing, spaced around the wheel so neighbouring slices of a ring stay apart.
 * Food takes the champagne gold, the category people log most.
 */
export const categoryHues = {
  food: signature.gold,
  rent: '#FFB38A',
  transport: '#92B4FF',
  shopping: '#F2A7B8',
  bills: '#FF8F8F',
  health: '#9FD3FF',
  entertainment: '#E0A6F2',
  education: '#8FD3F7',
  investment: signature.violet,
  income: signature.mint,
  transfer: '#A3A1B5',
  other: '#8F8DA3',

  /**
   * The remaining groups in the default category tree.
   *
   * Two are their own hues — lime for groceries, aqua for travel — chosen to sit
   * in the gaps this wheel already leaves. The rest are deliberate aliases: Home
   * *is* the bills group, Financial *is* investments, and Personal leads with
   * education, so giving each its own near-duplicate colour would make a chart
   * harder to read rather than more informative.
   *
   * Alcohol shares rent's apricot, which also happens to be the colour of the thing.
   */
  grocery: '#BEDC8C',
  travel: '#7EDDD3',
  home: '#FF8F8F',
  alcohol: '#FFB38A',
  financial: signature.violet,
  personal: '#8FD3F7',
} as const;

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
