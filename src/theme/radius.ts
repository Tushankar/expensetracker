/**
 * Corner radii. Tight on purpose: a card at 12 to 16 reads as an instrument, and
 * the 20 to 28 the app used to wear read as a toy. Controls take the small steps.
 */
export const radius = {
  none: 0,
  xs: 6,
  sm: 8,
  md: 10,
  lg: 12,
  xl: 14,
  xxl: 16,
  pill: 999,
} as const;

export type Radius = keyof typeof radius;
