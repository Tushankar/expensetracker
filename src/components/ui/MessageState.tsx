import { View, type ViewStyle } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { useTheme, withAlpha } from '@/theme';

import { Button, type ButtonVariant } from './Button';
import { GlassFill } from './GlassSurface';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type MessageStateAction = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
};

export type MessageStateProps = {
  icon: IconName;
  title: string;
  description?: string;
  /** Glyph colour, for the error state only. Empty states stay graphite. */
  accent?: string;
  haloColor?: string;
  action?: MessageStateAction;
  secondaryAction?: MessageStateAction;
  /** Centre in the available space rather than sitting at its natural height. */
  fill?: boolean;
  style?: ViewStyle;
};

/**
 * Shared layout behind the empty and error states so both read as the same
 * component family: one glyph, one line of what happened, one line of what to do,
 * then the action.
 */
export function MessageState({
  icon,
  title,
  description,
  accent,
  haloColor,
  action,
  secondaryAction,
  fill = false,
  style,
}: MessageStateProps) {
  const theme = useTheme();
  const glyph = accent ?? theme.colors.textSecondary;

  return (
    <Animated.View
      entering={FadeIn.duration(theme.duration.base)}
      style={[
        {
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: theme.spacing.xl,
          paddingVertical: fill ? theme.spacing.xxxl : theme.spacing.xxl,
          gap: theme.spacing.xs,
        },
        fill && { flex: 1 },
        style,
      ]}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: theme.radius.md,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          marginBottom: theme.spacing.sm,
        }}
      >
        <GlassFill
          tone="thin"
          radius="md"
          tint={haloColor}
          rimColor={accent ? withAlpha(accent, 0.3) : undefined}
        />
        <Icon name={icon} size={19} color={glyph} strokeWidth={1.75} />
      </View>

      <Text variant="label" align="center">
        {title}
      </Text>

      {description ? (
        <Text variant="caption" tone="tertiary" align="center" style={{ maxWidth: 260 }}>
          {description}
        </Text>
      ) : null}

      {action || secondaryAction ? (
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm, marginTop: theme.spacing.md }}>
          {action ? (
            <Button
              label={action.label}
              onPress={action.onPress}
              variant={action.variant ?? 'secondary'}
              leftIcon={action.icon}
              size="sm"
            />
          ) : null}
          {secondaryAction ? (
            <Button
              label={secondaryAction.label}
              onPress={secondaryAction.onPress}
              variant={secondaryAction.variant ?? 'ghost'}
              leftIcon={secondaryAction.icon}
              size="sm"
            />
          ) : null}
        </View>
      ) : null}
    </Animated.View>
  );
}
