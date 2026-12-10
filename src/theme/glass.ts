import type { BlurTint } from 'expo-blur';

import { shadeBlack, sheenWhite, withAlpha } from './alpha';
import {
  accents,
  lightAccents,
  type AccentId,
  type AccentSpec,
  type AuroraBloom,
  type ThemeMode,
} from './palette';

/**
 * Liquid glass tokens.
 *
 * Glass in this app is not a single material — it is a five-step ladder of
 * thickness plus two tinted members, and every surface picks the rung that matches
 * how much it needs to separate from what is behind it. A card floating over the
 * canvas wants `regular`; the tab bar, which has a whole scrolling screen sliding
 * under it, wants `chrome`.
 *
 * Each rung is described three times over, because the same design has to survive
 * three very different renderers:
 *
 *   - iOS 26 draws real Liquid Glass (`expo-glass-effect`), which brings its own
 *     material, refraction and specular edge. Our own layers step back to a whisper
 *     there — `nativeFillScale` — so we tint that material instead of burying it.
 *   - Everything else with a backdrop filter (iOS 13–25, web, Android 31+ with a
 *     blur target) gets `expo-blur` plus our own tint, sheen and rim.
 *   - Anything left over — old Android, Reduce Transparency — gets `opaqueFill`,
 *     a flat colour from the ink ramp, so the surface keeps the place in the
 *     hierarchy it had with no translucency at all.
 *
 * One thing here is worth stating plainly, because getting it wrong is the usual
 * way this effect fails: **the body of the glass is dark and only its edges are
 * white.** A white wash is the intuitive way to make a panel look frosted, and on
 * a dark app it is also the way to ruin it — white at 8% over a coloured field
 * lifts a caption to 2.9:1, well under AA, and a screen of pale grey boxes reads
 * as fog rather than as glass. So the fill is the ink ramp held back from opacity,
 * and every white in here is a highlight: the rim along the top, the shaded rim
 * along the bottom, and a diagonal sweep that resolves in the first half of the
 * face. That is where the light actually is on a piece of glass.
 */

export type GlassTone =
  /** Barely there. Chips, badges, inert pills — things that label rather than hold. */
  | 'ultraThin'
  /** Nested panels inside a glass card, input fields, chart tracks. */
  | 'thin'
  /** The default. Cards, tiles, anything that holds content on the canvas. */
  | 'regular'
  /** Raised controls: a segmented thumb, a floating action, a toast. */
  | 'thick'
  /** Navigation chrome with live content sliding under it: tab bar, sheets, headers. */
  | 'chrome'
  /** Accent-tinted glass for selected and brand-owned surfaces. */
  | 'brand'
  /** The balance slab — deep, saturated, the one surface allowed to shout. */
  | 'hero';

export type GlassLayer = {
  /** `expo-blur` material. */
  blurTint: BlurTint;
  /** `expo-blur` intensity, 1–100. */
  intensity: number;
  /** CSS backdrop blur radius in px on web (`liquidglassdesign.com` uses 16–30px). */
  webBlur: number;
  /** Soft ambient lift shadow opacity on web (`0`–`1`). */
  liftOpacity: number;
  /** Android divisor that brings the perceived blur back in line with iOS. */
  blurReduction: number;
  /**
   * Translucent wash painted over the blur. This is the material's colour, and it
   * is dark — see the note at the top of this file.
   */
  fill: string;
  /** How much of `fill` survives on top of real iOS 26 Liquid Glass. */
  nativeFillScale: number;
  /** Solid stand-in for Reduce Transparency and pre-31 Android. */
  opaqueFill: string;
  /** Hairline rim around the whole shape. */
  border: string;
  /** Brighter top edge — reads as a light source above the slab. */
  highlight: string;
  /** Darker bottom edge, so the slab has a thickness rather than just a colour. */
  lowlight: string;
  /** Diagonal specular sweep across the face, top-left to bottom-right. */
  sheen: readonly [string, string, string];
  /** Where those three stops land. */
  sheenLocations: readonly [number, number, number];
  /** iOS 26 material. `clear` refracts more and tints less. */
  nativeStyle: 'clear' | 'regular';
  /** iOS 26 tint. Undefined leaves the system material untinted. */
  nativeTint?: string;
};

/** How hard the light falls on a solid surface. */
export type GlossStrength =
  /** Tinted fills and tiles — present, but it never draws the eye. */
  | 'soft'
  /** The primary action. Wet-looking, and meant to be. */
  | 'bright';

export type Gloss = {
  colors: readonly [string, string, string];
  locations: readonly [number, number, number];
  border: string;
  highlight: string;
};

export type GlassTokens = Record<GlassTone, GlassLayer> & {
  /**
   * The colour field that lives behind everything.
   *
   * Glass is a lens, and a lens over a flat black screen renders as flat black
   * glass — which is to say, as nothing. These blooms are what the whole effect is
   * actually refracting, so they are a load-bearing part of the design rather than
   * decoration.
   */
  aurora: readonly AuroraBloom[];
  /**
   * Optics without translucency, for the surfaces that have to stay solid.
   *
   * A primary button, the add action, a saturated category tile — these need full
   * contrast, so they cannot be see-through. What they can still have is the way
   * light behaves on glass: a lit top edge, a diagonal sweep across the face and a
   * shaded underside. That is enough to turn a flat rectangle of colour into a
   * piece of the same material as everything around it.
   */
  gloss: Record<GlossStrength, Gloss>;
  /** Scrim behind a modal. Darker and less saturated than the canvas. */
  scrim: string;
  /** Blur intensity for that scrim. */
  scrimIntensity: number;
  /** Pressed-state wash, laid over any tone. */
  pressed: string;
  /** Focus/selection rim for glass controls. */
  activeBorder: string;
};

type LayerSpec = {
  blurTint: BlurTint;
  intensity: number;
  webBlur: number;
  liftOpacity?: number;
  /** How much of the body colour survives. Thicker rungs hide more. */
  alpha: number;
  border: number;
  highlight: number;
  lowlight: number;
  sheenTop: number;
  sheenMid: number;
  /** Negative values shade the bottom of the sweep instead of lighting it. */
  sheenBottom: number;
  nativeStyle: 'clear' | 'regular';
  nativeFillScale: number;
  blurReduction?: number;
};

function build(accent: AccentSpec, mode: ThemeMode = 'dark'): GlassTokens {
  const isLight = mode === 'light';
  const canvas = accent.ink.canvas;
  const brand = accent.brandText;

  /**
   * One rung of the ladder.
   *
   * Light mode follows liquidglassdesign.com's light glass surface recipe:
   * `#fafafaa8` translucent white body, `rgba(0,0,0,0.08)` outer ring, and a
   * crisp `rgba(255,255,255,0.95)` top specular catchlight.
   */
  function layer(
    spec: LayerSpec,
    material: { body: string; solid: string; nativeTint?: string },
    rim?: string,
  ): GlassLayer {
    const lightTintMap: Record<BlurTint, BlurTint> = {
      systemUltraThinMaterialDark: 'systemUltraThinMaterialLight',
      systemThinMaterialDark: 'systemThinMaterialLight',
      systemMaterialDark: 'systemMaterialLight',
      systemThickMaterialDark: 'systemThickMaterialLight',
      systemChromeMaterialDark: 'systemChromeMaterialLight',
      systemUltraThinMaterialLight: 'systemUltraThinMaterialLight',
      systemThinMaterialLight: 'systemThinMaterialLight',
      systemMaterialLight: 'systemMaterialLight',
      systemThickMaterialLight: 'systemThickMaterialLight',
      systemChromeMaterialLight: 'systemChromeMaterialLight',
      default: 'light',
      light: 'light',
      dark: 'dark',
      extraLight: 'extraLight',
      regular: 'regular',
      prominent: 'prominent',
      systemUltraThinMaterial: 'systemUltraThinMaterialLight',
      systemThinMaterial: 'systemThinMaterialLight',
      systemMaterial: 'systemMaterialLight',
      systemThickMaterial: 'systemThickMaterialLight',
      systemChromeMaterial: 'systemChromeMaterialLight',
    };

    const lightAlpha = Math.min(0.84, spec.alpha + 0.28);
    const fill = withAlpha(material.body, isLight ? lightAlpha : spec.alpha);

    return {
      blurTint: isLight ? lightTintMap[spec.blurTint] : spec.blurTint,
      intensity: spec.intensity,
      webBlur: spec.webBlur,
      liftOpacity: isLight ? Math.min(0.24, (spec.liftOpacity ?? 0) * 0.52) : (spec.liftOpacity ?? 0),
      blurReduction: spec.blurReduction ?? 4,
      fill,
      nativeFillScale: spec.nativeFillScale,
      opaqueFill: material.solid,
      border: rim ?? (isLight ? shadeBlack(0.08) : sheenWhite(spec.border)),
      highlight: rim ?? (isLight ? sheenWhite(0.95) : sheenWhite(spec.highlight)),
      lowlight: isLight ? shadeBlack(0.05) : sheenWhite(spec.lowlight * 0.35),
      sheen: isLight
        ? [sheenWhite(0.36), sheenWhite(0.08), sheenWhite(0)]
        : [
            sheenWhite(spec.sheenTop),
            sheenWhite(spec.sheenMid),
            spec.sheenBottom >= 0 ? sheenWhite(spec.sheenBottom) : sheenWhite(0),
          ],
      sheenLocations: [0, 0.45, 1],
      nativeStyle: spec.nativeStyle,
      nativeTint: material.nativeTint,
    };
  }

  return {
    ultraThin: layer(
      {
        blurTint: 'systemUltraThinMaterialDark',
        intensity: 40,
        webBlur: 16,
        liftOpacity: 0.16,
        // Clear, luminous glass so underlying blooms and cards refract cleanly.
        alpha: 0.22,
        border: 0.14,
        highlight: 0.24,
        lowlight: 0.08,
        sheenTop: 0.09,
        sheenMid: 0.02,
        sheenBottom: 0,
        nativeStyle: 'clear',
        nativeFillScale: 0.35,
      },
      { body: accent.ink.surface, solid: accent.ink.elevated },
    ),

    thin: layer(
      {
        blurTint: 'systemThinMaterialDark',
        intensity: 54,
        webBlur: 20,
        liftOpacity: 0.22,
        alpha: 0.3,
        border: 0.16,
        highlight: 0.28,
        lowlight: 0.1,
        sheenTop: 0.11,
        sheenMid: 0.025,
        sheenBottom: 0,
        nativeStyle: 'clear',
        nativeFillScale: 0.4,
      },
      { body: accent.ink.surface, solid: accent.ink.muted },
    ),

    regular: layer(
      {
        blurTint: 'systemMaterialDark',
        intensity: 72,
        webBlur: 26,
        liftOpacity: 0.32,
        alpha: 0.4,
        border: 0.16,
        highlight: 0.32,
        lowlight: 0.14,
        sheenTop: 0.13,
        sheenMid: 0.03,
        sheenBottom: -0.04,
        nativeStyle: 'regular',
        nativeFillScale: 0.38,
      },
      { body: accent.ink.surface, solid: accent.ink.surface },
    ),

    thick: layer(
      {
        blurTint: 'systemThickMaterialDark',
        intensity: 88,
        webBlur: 28,
        liftOpacity: 0.38,
        alpha: 0.48,
        border: 0.2,
        highlight: 0.4,
        lowlight: 0.18,
        sheenTop: 0.14,
        sheenMid: 0.035,
        sheenBottom: -0.05,
        nativeStyle: 'regular',
        nativeFillScale: 0.42,
        blurReduction: 3,
      },
      { body: accent.ink.elevated, solid: accent.ink.strong },
    ),

    /**
     * Chrome carries text over whatever is scrolling beneath it, so this rung uses
     * the heaviest blur (`30px` on web) while staying translucent enough to refract.
     */
    chrome: layer(
      {
        blurTint: 'systemChromeMaterialDark',
        intensity: 100,
        webBlur: 30,
        liftOpacity: 0.48,
        // Matches liquidglassdesign.com's dark floating panel (#20202299 = 0.60):
        // translucent enough that blurred cards shimmer softly underneath while
        // keeping tab labels crisp.
        alpha: 0.62,
        border: 0.18,
        highlight: 0.34,
        lowlight: 0.16,
        sheenTop: 0.12,
        sheenMid: 0.03,
        sheenBottom: 0,
        nativeStyle: 'regular',
        nativeFillScale: 0.45,
        blurReduction: 2.5,
      },
      { body: accent.ink.elevated, solid: accent.ink.elevated },
    ),

    brand: layer(
      {
        blurTint: 'systemThinMaterialDark',
        intensity: 64,
        webBlur: 22,
        liftOpacity: 0.28,
        alpha: 0.09,
        border: 0.55,
        highlight: 0.34,
        lowlight: 0.14,
        sheenTop: 0.1,
        sheenMid: 0.025,
        sheenBottom: 0,
        nativeStyle: 'regular',
        nativeFillScale: 0.6,
      },
      {
        body: brand,
        solid: accent.brandSurface,
        nativeTint: withAlpha(brand, 0.28),
      },
      // Selected and brand-owned surfaces say so with an accent rim, not a glow.
      withAlpha(brand, 0.55),
    ),

    hero: layer(
      {
        blurTint: 'systemThickMaterialDark',
        intensity: 84,
        webBlur: 28,
        liftOpacity: 0.42,
        alpha: 0.44,
        border: 0.24,
        highlight: 0.42,
        lowlight: 0.22,
        sheenTop: 0.18,
        sheenMid: 0.05,
        sheenBottom: -0.08,
        nativeStyle: 'regular',
        nativeFillScale: 0.68,
      },
      {
        body: accent.heroTile,
        solid: accent.heroSurface,
        nativeTint: withAlpha(brand, 0.22),
      },
    ),

    // Kept deliberately faint. These are the only thing the glass has to refract,
    // so they have to be *there* — and they are also the only thing that can push
    // a caption on a pale rung under AA, so they cannot be there by much. The
    // numbers come from measuring the worst case: the brightest point of a bloom,
    // under the thickest rung, on the platform whose fallback lightens rather than
    // darkens.
    //
    // An accent can bring its own light instead — champagne does, because a gold
    // bloom behind gold glass would only make the whole screen beige.
    // No field of colour behind the glass. The ground is flat graphite.
    aurora: accent.aurora ?? [],

    // Specular optics for solid fills, matching the glass edge language.
    gloss: {
      soft: {
        colors: [sheenWhite(isLight ? 0.38 : 0.18), sheenWhite(isLight ? 0.1 : 0.04), sheenWhite(0)],
        locations: [0, 0.5, 1],
        border: isLight ? shadeBlack(0.08) : sheenWhite(0.14),
        highlight: sheenWhite(isLight ? 0.72 : 0.28),
      },
      bright: {
        colors: [sheenWhite(isLight ? 0.44 : 0.32), sheenWhite(isLight ? 0.12 : 0.07), sheenWhite(0)],
        locations: [0, 0.48, 1],
        border: isLight ? shadeBlack(0.1) : sheenWhite(0.22),
        highlight: sheenWhite(isLight ? 0.85 : 0.46),
      },
    },

    scrim: withAlpha(isLight ? '#141414' : canvas, isLight ? 0.18 : 0.58),
    scrimIntensity: 34,
    pressed: isLight ? shadeBlack(0.06) : sheenWhite(0.09),
    activeBorder: withAlpha(brand, 0.6),
  };
}

export const glassByMode: Record<ThemeMode, Record<AccentId, GlassTokens>> = {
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

export const glassByAccent: Record<AccentId, GlassTokens> = glassByMode.dark;
