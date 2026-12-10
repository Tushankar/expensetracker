import { Pressable, View } from 'react-native';

import { GlassFill, IconButton, Text } from '@/components/ui';
import { useTheme, withAlpha } from '@/theme';
import { greetingFor } from '@/utils/date';

export type GreetingHeaderProps = {
  firstName: string;
  initials: string;
  onProfilePress: () => void;
  onNotificationsPress: () => void;
  onSearchPress: () => void;
  /** Drives the badge on the bell. Zero hides it. */
  unreadCount?: number;
};

const AVATAR = 44;

/**
 * Greeting, name and the persistent entry points.
 *
 * Quiet on purpose: the spending card directly below is the headline, so the
 * header is a small greeting over the name and two glass buttons. The avatar is a
 * monogram in a gold-rimmed pane of glass — it is the way into Settings, and the
 * ring is the only hint of accent up here.
 */
export function GreetingHeader({
  firstName,
  initials,
  onProfilePress,
  onNotificationsPress,
  onSearchPress,
  unreadCount = 0,
}: GreetingHeaderProps) {
  const theme = useTheme();

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
      <Pressable
        onPress={onProfilePress}
        accessibilityRole="button"
        accessibilityLabel={`Profile, ${firstName}`}
        accessibilityHint="Opens settings"
        hitSlop={4}
        style={({ pressed }) => ({
          width: AVATAR,
          height: AVATAR,
          borderRadius: AVATAR / 2,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <GlassFill
          tone="thick"
          radius={AVATAR / 2}
          rimColor={withAlpha(theme.colors.brandText, 0.45)}
        />
        <Text variant="labelSm" color={theme.colors.brandText} maxFontSizeMultiplier={1.1}>
          {initials}
        </Text>
      </Pressable>

      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text variant="labelSm" tone="secondary" numberOfLines={1}>
          {greetingFor()}
        </Text>
        <Text variant="h2" numberOfLines={1} style={{ fontSize: 20, lineHeight: 26 }}>
          {firstName}
        </Text>
      </View>

      <IconButton
        name="search"
        onPress={onSearchPress}
        accessibilityLabel="Search transactions"
        variant="surface"
        size="md"
      />

      <View>
        <IconButton
          name="bell"
          onPress={onNotificationsPress}
          accessibilityLabel={unreadCount > 0 ? `Alerts, ${unreadCount} unread` : 'Alerts'}
          variant="surface"
          size="md"
        />
        {unreadCount > 0 ? (
          // A count rather than a dot: "3 budgets need looking at" and "one
          // subscription renews tomorrow" deserve different urgency, and the
          // number is the cheapest way to say which this is. Gold, because it
          // is asking for attention rather than reporting a failure.
          <View
            style={{
              pointerEvents: 'none',
              position: 'absolute',
              top: 0,
              right: -2,
              minWidth: 18,
              height: 18,
              paddingHorizontal: 5,
              borderRadius: 9,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: theme.colors.brand,
              borderWidth: 2,
              borderColor: theme.colors.background,
            }}
          >
            <Text
              variant="caption"
              color={theme.colors.textOnAccent}
              maxFontSizeMultiplier={1.1}
              style={{ fontSize: 10, lineHeight: 12, fontFamily: theme.fontFamily.semibold }}
            >
              {unreadCount > 9 ? '9+' : String(unreadCount)}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}
