import { memo } from 'react';
import Svg, { G, Path, Rect } from 'react-native-svg';

import { decorativeSvgProps } from '@/components/ui';
import { useTheme } from '@/theme';

export type LogoMarkProps = {
  /** Rendered box, in dp. */
  size?: number;
  /** Draw the glyph alone, in the accent, with no tile behind it. */
  bare?: boolean;
};

/**
 * The Paisa mark: a P whose two crossbars run out past the stem, so the same
 * strokes read as the letter and as the rupee sign. Drawn on a 64 grid with a
 * 6-unit stroke, square ends and mitred corners: built, not drawn.
 *
 * The same geometry is used for the app icon, the adaptive icon, the splash and
 * the favicon (`assets/images`). Change it here and regenerate those together.
 */
export const LOGO_GLYPH = [
  // Top bar, bowl and the bowl's closing stroke back to the stem.
  'M17 20H35.5a8.5 8.5 0 0 1 0 17H26.5',
  // Stem.
  'M26.5 20V47',
  // The rupee's second bar.
  'M17 28.5h9.5',
] as const;

export const LogoMark = memo(function LogoMark({ size = 48, bare = false }: LogoMarkProps) {
  const { colors } = useTheme();

  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" {...decorativeSvgProps}>
      {bare ? null : <Rect width={64} height={64} rx={15} fill={colors.brand} />}
      <G
        fill="none"
        stroke={bare ? colors.brandText : colors.textOnAccent}
        strokeWidth={6}
        strokeLinecap="butt"
        strokeLinejoin="miter"
      >
        {LOGO_GLYPH.map((d) => (
          <Path key={d} d={d} />
        ))}
      </G>
    </Svg>
  );
});
