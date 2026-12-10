import {
  BottomTabBarHeightCallbackContext,
  type BottomTabBarProps,
} from '@react-navigation/bottom-tabs';
import { LinearGradient } from 'expo-linear-gradient';
import { Fragment, useContext, useEffect, useState } from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  GlassSurface,
  Gloss,
  Icon,
  Text,
  usePressAnimation,
  type IconName,
} from '@/components/ui';
import { useTheme, withAlpha } from '@/theme';
import { mediumFeedback, tapFeedback } from '@/utils/haptics';

import type { MainTabParamList } from './types';

const TAB_ICONS: Record<keyof MainTabParamList, IconName> = {
  Home: 'home',
  Transactions: 'list',
  Insights: 'pieChart',
  Budgets: 'target',
};

const FAB_SIZE = 56;
/** Width of the add button's slot in the pill, the button plus a little air. */
const FAB_SLOT = FAB_SIZE + 12;
/** How far the legibility fade reaches above the bar. */
const FADE_REACH = 36;

export type TabBarProps = BottomTabBarProps & {
  onAddPress: () => void;
};

/**
 * The floating tab bar: a capsule of glass hovering over the bottom of every tab,
 * with the gold add button set into its middle.
 *
 * Floating, not docked. The screen runs all the way down behind it, so content
 * scrolls *under* the glass and the bar reads as a thing on top of the page
 * rather than a strip cut out of it — which is what the heaviest material in the
 * app is for. A soft fade behind it keeps whatever is passing underneath from
 * competing with the labels.
 *
 * Two things make floating safe rather than just pretty:
 *
 *   - The bar reports its real height back to the navigator, so every screen's
 *     `useSafeBottomTabBarHeight()` pads by exactly what the bar covers. The last
 *     row of a list clears it instead of hiding behind it.
 *   - The add button sits *inside* the capsule, not hanging off it. Android does
 *     not deliver touches to a child drawn outside its parent, and a button that
 *     overhangs its bar is one half of it that cannot be tapped.
 *
 * The add button is an action, not a route — it sits between the second and third
 * tabs rather than being a fifth screen.
 */
export function TabBar({ state, descriptors, navigation, onAddPress }: TabBarProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reportHeight = useContext(BottomTabBarHeightCallbackContext);
  const keyboardOpen = useAndroidKeyboardOpen();

  const routes = state.routes;
  const half = Math.ceil(routes.length / 2);

  // Above the home indicator where there is one, and clear of the screen edge
  // where there is not.
  const floatGap = Math.max(insets.bottom, theme.spacing.lg);
  const occupied = theme.layout.tabBarHeight + floatGap;

  // The content column's width, centred — so on a tablet the bar lines up with
  // the cards above it instead of stretching edge to edge.
  const barWidth = Math.min(
    width - theme.layout.screenGutter * 2,
    theme.layout.maxContentWidth - theme.layout.screenGutter * 2,
  );
  const barInset = (width - barWidth) / 2;

  // The navigator otherwise guesses at a stock bar's height, and every screen
  // would pad for a bar that is not the one on screen.
  useEffect(() => {
    reportHeight?.(occupied);
  }, [occupied, reportHeight]);

  function renderTab(route: (typeof routes)[number], index: number) {
    const focused = state.index === index;
    const { options } = descriptors[route.key] ?? {};
    const label = options?.title ?? route.name;

    function onPress() {
      const event = navigation.emit({
        type: 'tabPress',
        target: route.key,
        canPreventDefault: true,
      });

      if (focused || event.defaultPrevented) return;
      tapFeedback();
      navigation.navigate(route.name);
    }

    return (
      <TabButton
        key={route.key}
        icon={TAB_ICONS[route.name as keyof MainTabParamList] ?? 'circle'}
        label={label}
        focused={focused}
        onPress={onPress}
      />
    );
  }

  return (
    <View
      style={[
        styles.container,
        { height: occupied + FADE_REACH },
        // With the keyboard up on Android the window shrinks and a floating bar
        // would ride up on top of it, covering the field being typed into.
        keyboardOpen ? styles.hidden : null,
      ]}
    >
      <LinearGradient
        colors={[
          withAlpha(theme.colors.background, 0),
          withAlpha(theme.colors.background, 0.86),
        ]}
        locations={[0, 0.62]}
        style={[StyleSheet.absoluteFill, styles.noTouch]}
      />

      <View
        style={[
          styles.bar,
          {
            left: barInset,
            right: barInset,
            bottom: floatGap,
            height: theme.layout.tabBarHeight,
          },
        ]}
      >
        <GlassSurface
          tone="chrome"
          shadow="lg"
          radius={theme.layout.tabBarHeight / 2}
          style={[StyleSheet.absoluteFill, styles.noTouch]}
        />

        <View style={styles.row}>
          {routes.map((route, index) => (
            <Fragment key={route.key || `tab-${route.name}-${index}`}>
              {index === half ? (
                <View style={styles.fabSlot}>
                  <AddButton onPress={onAddPress} />
                </View>
              ) : null}
              {renderTab(route, index)}
            </Fragment>
          ))}
        </View>
      </View>
    </View>
  );
}

/**
 * Whether the soft keyboard is up, on Android only.
 *
 * iOS lays the keyboard over the window without resizing it, so the bar simply
 * sits behind it there and needs no help.
 */
function useAndroidKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return open;
}

type TabButtonProps = {
  icon: IconName;
  label: string;
  focused: boolean;
  onPress: () => void;
};

function TabButton({ icon, label, focused, onPress }: TabButtonProps) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();

  // A small lift on selection — enough to register, not enough to notice twice.
  const lift = useDerivedValue(() =>
    withSpring(focused && !reduceMotion ? 1 : 0, theme.spring.gentle),
  );

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -lift.value * 1.5 }],
  }));

  // The accent marks where you are and nothing else on the bar uses it, bar the
  // add button — so the two gold things on the bar are "here" and "new".
  const color = focused ? theme.colors.brandText : theme.colors.textTertiary;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: focused }}
      style={styles.tab}
    >
      <Animated.View style={iconStyle}>
        <Icon name={icon} size={22} color={color} strokeWidth={focused ? 2.1 : 1.8} />
      </Animated.View>
      <Text
        variant="caption"
        color={focused ? theme.colors.textPrimary : theme.colors.textTertiary}
        numberOfLines={1}
        maxFontSizeMultiplier={1.15}
        style={styles.tabLabel}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function AddButton({ onPress }: { onPress: () => void }) {
  const theme = useTheme();
  const { animatedStyle, onPressIn, onPressOut } = usePressAnimation(0.9);

  return (
    <Pressable
      onPress={() => {
        mediumFeedback();
        onPress();
      }}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="button"
      accessibilityLabel="Add transaction"
      accessibilityHint="Opens the new transaction sheet"
      hitSlop={6}
    >
      {/* Two layers: the outer one carries the glow and the press scale, the inner
          one clips the gloss. An iOS shadow on a view with `overflow: hidden` is
          cut off along with everything else, which is how a glowing button ends
          up with no glow. */}
      <Animated.View
        style={[
          animatedStyle,
          styles.fab,
          {
            backgroundColor: theme.colors.brand,
            ...Platform.select({
              // A tinted elevation shadow reads better than Android's default grey
              // under a saturated fill.
              android: { elevation: 8, shadowColor: theme.colors.brand },
              default: {
                shadowColor: theme.colors.brand,
                shadowOpacity: 0.45,
                shadowRadius: 14,
                shadowOffset: { width: 0, height: 6 },
              },
            }),
          },
        ]}
      >
        <View style={[StyleSheet.absoluteFill, styles.fabClip]}>
          {/* The one control on the bar that stays solid: it is the primary
              action and it has to read at a glance against anything scrolling
              behind it. What it borrows from the glass is the optics — a lit top
              edge, a diagonal sheen and a shaded underside — so a flat circle of
              gold becomes a bead of it. */}
          <Gloss radius={FAB_SIZE / 2} strength="bright" />
        </View>
        <Icon name="plus" size={26} color={theme.colors.textOnAccent} strokeWidth={2.4} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    // The strip beside and above the capsule is only a fade; touches pass through
    // it to the content underneath.
    pointerEvents: 'box-none',
  },
  hidden: { opacity: 0, pointerEvents: 'none' },
  noTouch: { pointerEvents: 'none' },
  bar: {
    position: 'absolute',
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  tab: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabLabel: { textAlign: 'center', fontSize: 11, lineHeight: 14 },
  fabSlot: {
    width: FAB_SLOT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fab: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: FAB_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabClip: {
    borderRadius: FAB_SIZE / 2,
    overflow: 'hidden',
    pointerEvents: 'none',
  },
});
