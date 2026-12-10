import { Pressable, View } from 'react-native';

import { LogoMark } from '@/components/brand/LogoMark';
import { IconButton, Text } from '@/components/ui';
import { useTheme } from '@/theme';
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

const AVATAR = 40;
const MARK = 40;

/**
 * The app bar: brand on the left, the person on the right.
 *
 * The Paisa mark sits in its own green tile with the wordmark beside it, and the
 * greeting rides underneath as one quiet line. Search, alerts and the monogram
 * close the row on the right; the monogram is the way into Settings, the same
 * place every banking app keeps the profile.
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
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel={`Paisa. ${greetingFor()}, ${firstName}`}
        style={{
          flex: 1,
          minWidth: 0,
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.spacing.md,
        }}
      >
        <LogoMark size={MARK} />
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <Text variant="h3" numberOfLines={1} style={{ fontSize: 19, lineHeight: 24 }}>
            Paisa
          </Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {`${greetingFor()}, ${firstName}`}
          </Text>
        </View>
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
          // number is the cheapest way to say which this is. Brand green, because
          // it is asking for attention rather than reporting a failure.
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
          marginLeft: theme.spacing.xs,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.colors.surfaceStrong,
          borderWidth: theme.layout.hairline,
          borderColor: theme.colors.borderStrong,
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <Text variant="labelSm" maxFontSizeMultiplier={1.1}>
          {initials}
        </Text>
      </Pressable>
    </View>
  );
}
