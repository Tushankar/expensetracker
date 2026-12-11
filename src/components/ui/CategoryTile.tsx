import { memo } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { categoryGlyphs } from '@/components/icons/categoryGlyphs';
import { categoryTile, inkOn, useTheme } from '@/theme';

import { Icon, type IconName } from './Icon';
import { decorativeSvgProps } from './svgA11y';

export type CategoryTileProps = {
  icon: IconName;
  /** The hue key stored on the category (`food`, `transport`, …). */
  hue?: string | null;
  /**
   * A resolved fill, for callers that only hold the colour (a chart legend).
   * Wins over `hue`. The glyph's ink is worked out from it.
   */
  color?: string;
  /** xs 28 · sm 36 · md 44 · lg 52, or an exact box in dp. */
  size?: 'xs' | 'sm' | 'md' | 'lg' | number;
  /** A disc instead of a rounded square, for tiles inside pill-shaped chips. */
  round?: boolean;
  style?: ViewStyle;
};

const BOX = { xs: 28, sm: 36, md: 44, lg: 52 } as const;

/** Corner radius as a share of the box, so every size is the same shape. */
const CORNER = 0.28;
/** Glyph box as a share of the tile. */
const GLYPH = 0.52;

/**
 * A category's mark: a solid block of its colour with a bold filled glyph on it.
 *
 * The colour is the category's identity. The same fill is its slice of the
 * spending ring and its legend swatch, so a row, a chart and a picker all agree
 * without a separate colour key beside the name. Glyphs are filled silhouettes
 * (`categoryGlyphs`). An icon without one falls back to its line drawing, set
 * heavier so it holds its own on the colour.
 *
 * Accounts, settings and system rows keep the graphite `IconTile`. Colour is
 * reserved for categories, which is what makes it mean something.
 */
export const CategoryTile = memo(function CategoryTile({
  icon,
  hue,
  color,
  size = 'md',
  round = false,
  style,
}: CategoryTileProps) {
  const theme = useTheme();
  const box = typeof size === 'number' ? size : BOX[size];
  const tile = color ? { fill: color, ink: inkOn(color) } : categoryTile(hue, theme.mode);
  const glyphSize = Math.round(box * GLYPH);
  const glyph = categoryGlyphs[icon];

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.tile,
        {
          width: box,
          height: box,
          borderRadius: round ? box / 2 : Math.round(box * CORNER),
          backgroundColor: tile.fill,
        },
        style,
      ]}
    >
      {glyph ? (
        <Svg
          width={glyphSize}
          height={glyphSize}
          viewBox="0 0 24 24"
          style={styles.positioned}
          {...decorativeSvgProps}
        >
          <Path d={glyph} fill={tile.ink} fillRule="evenodd" />
        </Svg>
      ) : (
        <Icon name={icon} size={glyphSize} color={tile.ink} strokeWidth={2.3} />
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  // See Icon: on the web an unpositioned <svg> paints under positioned siblings.
  positioned: { position: 'relative' },
});
