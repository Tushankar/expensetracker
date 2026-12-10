import type { TextStyle } from 'react-native';

/**
 * Host Grotesk, loaded at runtime in `App.tsx`: one family for the whole app.
 * React Native has no synthetic weight mapping for custom fonts, so each weight
 * is its own family name and we never set `fontWeight` alongside `fontFamily`.
 *
 * `display` is the same family at 500, set large and tight. Big figures and
 * screen titles are calm at size rather than heavy, which is what keeps a balance
 * reading as a fact instead of an advertisement. Host Grotesk's digits are
 * tabular by default, so a column of amounts lines up without a feature flag.
 */
export const fontFamily = {
  regular: 'HostGrotesk_400Regular',
  medium: 'HostGrotesk_500Medium',
  semibold: 'HostGrotesk_600SemiBold',
  bold: 'HostGrotesk_700Bold',
  display: 'HostGrotesk_500Medium',
} as const;

export type FontFamily = keyof typeof fontFamily;

/**
 * One scale for the whole app, stepping on a ~1.2 ratio. Tracking tightens as
 * size grows (about -0.03em at display sizes). Nothing is smaller than 12pt.
 */
export type TypeVariant =
  | 'displayLg'
  | 'display'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'bodyLg'
  | 'body'
  | 'bodySm'
  | 'label'
  | 'labelSm'
  | 'caption'
  | 'overline'
  | 'amountLg'
  | 'amount'
  | 'amountSm'
  | 'amountHero'
  | 'amountDisplay'
  | 'titleDisplay';

/** Harmless on Host Grotesk (already tabular) and kept so a fallback face behaves too. */
const tabular: TextStyle = { fontVariant: ['tabular-nums'] };

export const typeScale: Record<TypeVariant, TextStyle> = {
  displayLg: { fontFamily: fontFamily.display, fontSize: 40, lineHeight: 44, letterSpacing: -1.2 },
  display: { fontFamily: fontFamily.display, fontSize: 32, lineHeight: 36, letterSpacing: -0.9 },
  h1: { fontFamily: fontFamily.semibold, fontSize: 26, lineHeight: 32, letterSpacing: -0.6 },
  h2: { fontFamily: fontFamily.semibold, fontSize: 21, lineHeight: 28, letterSpacing: -0.4 },
  h3: { fontFamily: fontFamily.semibold, fontSize: 17, lineHeight: 24, letterSpacing: -0.2 },

  bodyLg: { fontFamily: fontFamily.regular, fontSize: 17, lineHeight: 26, letterSpacing: 0 },
  body: { fontFamily: fontFamily.regular, fontSize: 16, lineHeight: 23, letterSpacing: 0 },
  bodySm: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, letterSpacing: 0 },

  label: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 18, letterSpacing: 0 },
  labelSm: { fontFamily: fontFamily.medium, fontSize: 13, lineHeight: 16, letterSpacing: 0 },
  caption: { fontFamily: fontFamily.medium, fontSize: 12, lineHeight: 16, letterSpacing: 0.1 },
  overline: {
    fontFamily: fontFamily.medium,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0,
  },

  amountLg: {
    fontFamily: fontFamily.semibold,
    fontSize: 36,
    lineHeight: 42,
    letterSpacing: -1.1,
    ...tabular,
  },
  amount: {
    fontFamily: fontFamily.semibold,
    fontSize: 19,
    lineHeight: 24,
    letterSpacing: -0.3,
    ...tabular,
  },
  amountSm: {
    fontFamily: fontFamily.semibold,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: -0.1,
    ...tabular,
  },

  /* The large figures: the display weight, tight, never bold. */
  amountHero: {
    fontFamily: fontFamily.display,
    fontSize: 52,
    lineHeight: 58,
    letterSpacing: -1.8,
    ...tabular,
  },
  amountDisplay: {
    fontFamily: fontFamily.display,
    fontSize: 36,
    lineHeight: 42,
    letterSpacing: -1.1,
    ...tabular,
  },
  titleDisplay: {
    fontFamily: fontFamily.display,
    fontSize: 32,
    lineHeight: 38,
    letterSpacing: -0.9,
  },
};

/**
 * Font map handed to `expo-font`. Keys must match `fontFamily` above.
 */
export { fontFamily as fontFamilies };
