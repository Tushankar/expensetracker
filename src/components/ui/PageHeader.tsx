import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { RootStackParamList } from '@/navigation/types';
import { useAuthStore } from '@/store/authStore';
import { tapFeedback } from '@/utils/haptics';
import { useTheme, withAlpha } from '@/theme';

import { Icon } from './Icon';
import { OnAccentContext } from './onAccent';
import { Text } from './Text';

export type PageHeaderProps = {
  title: string;
  subtitle?: string;
  /**
   * Renders a leading back control. Required on any screen pushed onto the stack
   * that hides the native header — the screen is otherwise a dead end for anyone
   * who does not know the platform's back gesture.
   */
  onBack?: () => void;
  /** Trailing control, usually an `IconButton`. */
  action?: ReactNode;
  /**
   * How far the green runs up behind what sits above the header: the status bar
   * on a screen that pads for it (the default), nothing under a native header
   * on a screen that does not.
   */
  bleedTop?: number;
  /**
   * The signed-in person's initials at the far right, opening Settings. On by
   * default so every green header carries it; Home draws its own.
   */
  profile?: boolean;
  /** More header below the title row, such as a period picker. Also on green. */
  children?: ReactNode;
  style?: ViewStyle;
};

/**
 * Large in-screen title for tab roots and for pushed screens that own their
 * header, set on a slab of brand green with rounded lower corners — the same
 * header as Home and sign-in. Tabs render their own rather than using the
 * navigator's, so the title can scroll with the content.
 *
 * The slab bleeds out to the screen's edges and up behind the status bar, but
 * the title, subtitle and controls stay exactly where they were: the green is
 * drawn around them, not in their place.
 */
export function PageHeader({
  title,
  subtitle,
  onBack,
  action,
  bleedTop,
  profile = true,
  children,
  style,
}: PageHeaderProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const top = bleedTop ?? insets.top;
  const gutter = theme.layout.screenGutter;
  const ink = theme.colors.textOnAccent;
  const tone = withAlpha(ink, 0.16);

  return (
    <View
      accessibilityRole="header"
      style={[
        styles.slab,
        {
          backgroundColor: theme.colors.brand,
          marginTop: -top,
          marginHorizontal: -gutter,
          marginBottom: theme.spacing.lg,
          paddingTop: top + theme.spacing.sm,
          paddingBottom: theme.spacing.xl,
          paddingHorizontal: gutter,
        },
        style,
      ]}
    >
      <OnAccentContext.Provider value>
        <View style={[styles.row, { gap: theme.spacing.md }]}>
          {onBack ? (
            <Pressable
              onPress={() => {
                tapFeedback();
                onBack();
              }}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              hitSlop={4}
              // Pulled left so the glyph lines up with the gutter rather than the
              // button's box, which would push the title off the screen's grid.
              style={({ pressed }) => [
                styles.back,
                { backgroundColor: tone, marginLeft: -theme.spacing.xs },
                pressed && styles.pressed,
              ]}
            >
              <Icon name="arrowLeft" size={20} color={ink} />
            </Pressable>
          ) : null}

          <View style={{ flex: 1, gap: 3 }}>
            <Text variant="titleDisplay" color={ink} numberOfLines={1}>
              {title}
            </Text>
            {subtitle ? (
              <Text variant="bodySm" color={withAlpha(ink, 0.78)} numberOfLines={2}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          {action}
          {profile ? <ProfileButton /> : null}
        </View>
        {children}
      </OnAccentContext.Provider>
    </View>
  );
}

/** A small round avatar: the way back to your profile from any screen. */
function ProfileButton() {
  const theme = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const name = useAuthStore((state) => state.user?.name ?? '');
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'P';

  return (
    <Pressable
      onPress={() => {
        tapFeedback();
        navigation.navigate('Settings');
      }}
      accessibilityRole="button"
      accessibilityLabel="Profile and settings"
      hitSlop={6}
      style={({ pressed }) => [
        styles.avatar,
        { backgroundColor: theme.colors.textOnAccent },
        pressed && styles.pressed,
      ]}
    >
      <Text
        variant="labelSm"
        color={theme.mode === 'dark' ? theme.colors.brandText : theme.colors.brand}
        maxFontSizeMultiplier={1.2}
      >
        {initials}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  slab: {
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    overflow: 'hidden',
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
});
