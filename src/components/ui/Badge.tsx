import { View, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

import { GlassFill, Gloss } from './GlassSurface';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type BadgeTone = 'neutral' | 'brand' | 'positive' | 'negative' | 'warning' | 'info';

export type BadgeProps = {
  label: string;
  icon?: IconName;
  tone?: BadgeTone;
  style?: ViewStyle;
};

/**
 * Small status pill. Deliberately low-contrast so it labels without competing.
 *
 * The neutral tone is real glass, because it has no colour of its own to carry.
 * The other five keep their semantic tint — a green badge has to stay green — and
 * take the light over the top of it instead.
 */
export function Badge({ label, icon, tone = 'neutral', style }: BadgeProps) {
  const { colors, radius, spacing } = useTheme();

  const map: Record<BadgeTone, { bg: string; fg: string }> = {
    neutral: { bg: colors.surfaceMuted, fg: colors.textSecondary },
    brand: { bg: colors.brandSurface, fg: colors.brandText },
    positive: { bg: colors.positiveSurface, fg: colors.positive },
    negative: { bg: colors.negativeSurface, fg: colors.negative },
    warning: { bg: colors.warningSurface, fg: colors.warning },
    info: { bg: colors.infoSurface, fg: colors.info },
  };

  return (
    <View
      style={[
        {
          alignSelf: 'flex-start',
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.xs,
          backgroundColor: tone === 'neutral' ? undefined : map[tone].bg,
          borderRadius: radius.pill,
          paddingHorizontal: spacing.sm + 2,
          paddingVertical: spacing.xs + 1,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {tone === 'neutral' ? (
        <GlassFill tone="ultraThin" radius="pill" sheen={false} />
      ) : (
        <Gloss radius="pill" />
      )}
      {icon ? <Icon name={icon} size={12} color={map[tone].fg} strokeWidth={2.2} /> : null}
      <Text variant="caption" color={map[tone].fg} numberOfLines={1} maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
    </View>
  );
}
