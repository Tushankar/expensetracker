import { memo } from 'react';
import { View, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

import { Icon, type IconName } from './Icon';

export type IconTileProps = {
  name: IconName;
  /** Danger is the one tone a tile may carry: a destructive row. Everything else is graphite. */
  tone?: 'neutral' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  style?: ViewStyle;
};

const BOX = { sm: 36, md: 44, lg: 52 } as const;
const GLYPH = { sm: 17, md: 20, lg: 24 } as const;

/**
 * Square graphite tile for a category or account glyph, the same left anchor on
 * every row.
 *
 * Monochrome on purpose: a list where every glyph wears its own colour wash reads
 * as a template. The tile is a neutral step with a hairline rim and the glyph is
 * secondary ink, so the amount stays the loudest thing in the row. Category
 * identity, where it matters, is carried by a small colour key beside the name.
 */
export const IconTile = memo(function IconTile({
  name,
  tone = 'neutral',
  size = 'md',
  style,
}: IconTileProps) {
  const theme = useTheme();
  const glyph = tone === 'danger' ? theme.colors.negative : theme.colors.textSecondary;
  const box = BOX[size];

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          width: box,
          height: box,
          borderRadius: theme.radius.sm,
          backgroundColor: theme.colors.surfaceMuted,
          borderWidth: theme.layout.hairline,
          borderColor: theme.colors.border,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        },
        style,
      ]}
    >
      <Icon name={name} size={GLYPH[size]} color={glyph} />
    </View>
  );
})

/** Accepts the `#RRGGBB` values used throughout the palette. */
function withAlpha(hex: string, alpha: number): string {
  const match = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match?.[1]) return hex;
  const value = parseInt(match[1], 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export { withAlpha };
