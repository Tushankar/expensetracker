import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { webMotion } from '@/components/ui/webMotion';

import { AccountFormScreen } from '@/screens/AccountFormScreen';
import { AccountsScreen } from '@/screens/AccountsScreen';
import { AuthScreen } from '@/screens/AuthScreen';
import { BudgetsScreen } from '@/screens/BudgetsScreen';
import { DesignSystemScreen } from '@/screens/DesignSystemScreen';
import { AiChatScreen } from '@/screens/AiChatScreen';
import { HomeScreen } from '@/screens/HomeScreen';
import { InsightsScreen } from '@/screens/InsightsScreen';
import { NotificationsScreen } from '@/screens/NotificationsScreen';
import { OnboardingScreen } from '@/screens/OnboardingScreen';
import { PeopleScreen } from '@/screens/PeopleScreen';
import { PersonDetailScreen } from '@/screens/PersonDetailScreen';
import { RecurringFormScreen } from '@/screens/RecurringFormScreen';
import { RecurringScreen } from '@/screens/RecurringScreen';
import { SettingsScreen } from '@/screens/SettingsScreen';
import { TransactionDetailScreen } from '@/screens/TransactionDetailScreen';
import { TransactionsScreen } from '@/screens/TransactionsScreen';
import { useAuthStore } from '@/store/authStore';
import { useUiStore } from '@/store/uiStore';
import { useTheme } from '@/theme';

import { TabBar } from './TabBar';
import type { MainTabParamList, RootStackParamList } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();
const Stack = createNativeStackNavigator<RootStackParamList>();

const isWeb = Platform.OS === 'web';

/**
 * The web build's screen transitions.
 *
 * The native stack animates on iOS and Android, but in a browser it only swaps
 * one screen for the next. Each screen's content is wrapped in a view tagged
 * for the CSS entrance in `web.css`; the navigators hide inactive screens with
 * display:none and the browser replays the animation whenever one is shown
 * again, so pushing, going back and signing in all animate. Native gets no
 * wrapper at all.
 */
function webStackLayout({ children }: { children: ReactNode }) {
  return (
    <View style={layoutStyles.fill} {...webMotion('screen')}>
      {children}
    </View>
  );
}

type TabNavigation = {
  isFocused: () => boolean;
  addListener: (event: 'focus' | 'blur', callback: () => void) => () => void;
};

function webTabLayout({
  children,
  navigation,
}: {
  children: ReactNode;
  navigation: TabNavigation;
}) {
  return <WebTabScene navigation={navigation}>{children}</WebTabScene>;
}

/**
 * A tab's content on the web: a fade-through rather than a crossfade.
 *
 * Without react-native-screens on the web, the tab navigator keeps every
 * visited tab rendered, stacked underneath the current one. These screens are
 * see-through by design (they share one ambient background), so any fade-in
 * would show the previous tab ghosting under the next. The tab you leave goes
 * invisible at once, and the one you arrive at gets the entrance again. That
 * is a re-tag, not display:none, so each tab keeps its scroll position.
 */
function WebTabScene({ children, navigation }: { children: ReactNode; navigation: TabNavigation }) {
  const [focused, setFocused] = useState(() => navigation.isFocused());

  useEffect(() => {
    const offFocus = navigation.addListener('focus', () => setFocused(true));
    const offBlur = navigation.addListener('blur', () => setFocused(false));
    return () => {
      offFocus();
      offBlur();
    };
  }, [navigation]);

  // A tab you left is hidden with `visibility`, not only faded and made
  // untouchable: iOS still hands a swipe to an invisible scroll view under the
  // finger, so the visible tab would not scroll until you switched tabs again.
  // `visibility` keeps it laid out, so each tab still keeps its scroll position,
  // and the focused tab is lifted above the rest.
  return (
    <View
      aria-hidden={!focused}
      style={[layoutStyles.fill, focused ? layoutStyles.active : layoutStyles.inactive]}
      {...(focused ? webMotion('tab') : { dataSet: { paisaTabHidden: '' } })}
    >
      {children}
    </View>
  );
}

const layoutStyles = StyleSheet.create({
  fill: { flex: 1 },
  active: { zIndex: 1 },
  inactive: { opacity: 0, pointerEvents: 'none', zIndex: 0 },
});

/**
 * Four destinations, chosen by how often they are opened rather than by how much
 * work went into them.
 *
 * Home, Activity, Insights and Budgets are the daily loop. Settings, Accounts,
 * Recurring and Alerts are setup and review — reached from the avatar on Home,
 * where someone goes once a week rather than five times a day. A fifth tab would
 * make every one of them narrower to serve a screen nobody opens twice a day.
 */
function MainTabs() {
  const openAddSheet = useUiStore((state) => state.openAddSheet);

  return (
    <Tab.Navigator
      screenOptions={{
        // Screens own their own headers so each can have its own layout.
        headerShown: false,
        // A short crossfade between tabs. The two screens share the same ambient
        // field, so only the content changes — the page never appears to jump.
        // The web build does its own, in CSS (see `webTabLayout`).
        animation: isWeb ? 'none' : 'fade',
      }}
      screenLayout={isWeb ? webTabLayout : undefined}
      tabBar={(props) => <TabBar {...props} onAddPress={() => openAddSheet('expense')} />}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: 'Home' }} />
      <Tab.Screen
        name="Transactions"
        component={TransactionsScreen}
        options={{ title: 'Activity' }}
      />
      <Tab.Screen name="Insights" component={InsightsScreen} options={{ title: 'Insights' }} />
      <Tab.Screen name="Budgets" component={BudgetsScreen} options={{ title: 'Budgets' }} />
    </Tab.Navigator>
  );
}

/**
 * The whole app is either signed in or signed out, and the navigator is the single
 * place that decides which.
 *
 * Two separate trees rather than one with guards: a signed-out user cannot
 * navigate to a screen that does not exist, and signing out unmounts every screen
 * holding someone's balances rather than leaving them behind a redirect.
 */
export function RootNavigator() {
  const theme = useTheme();
  const status = useAuthStore((state) => state.status);

  // A native header sitting on top of a green page header takes the green too,
  // so the two read as one header rather than a bar above a slab.
  const greenHeader = {
    headerStyle: { backgroundColor: theme.colors.brand },
    headerTintColor: theme.colors.textOnAccent,
    headerTitleStyle: {
      fontFamily: theme.fontFamily.semibold,
      fontSize: theme.type.h3.fontSize,
      color: theme.colors.textOnAccent,
    },
  };

  return (
    <Stack.Navigator
      screenLayout={isWeb ? webStackLayout : undefined}
      screenOptions={{
        headerShown: false,
        // Both transparent so the ambient field reads continuously from the status
        // bar to the tab bar. A pushed screen that painted its own background
        // would cut a flat rectangle out of it.
        contentStyle: { backgroundColor: 'transparent' },
        headerStyle: { backgroundColor: 'transparent' },
        headerShadowVisible: false,
        headerTintColor: theme.colors.textPrimary,
        // The native header takes a flat style object, so the scale is read from
        // the h3 token rather than re-declared.
        headerTitleStyle: {
          fontFamily: theme.fontFamily.semibold,
          fontSize: theme.type.h3.fontSize,
          color: theme.colors.textPrimary,
        },
        headerBackButtonDisplayMode: 'minimal',
      }}
    >
      {status === 'signedIn' ? (
        <Stack.Group>
          <Stack.Screen name="Tabs" component={MainTabs} />
          <Stack.Screen
            name="TransactionDetail"
            component={TransactionDetailScreen}
            options={{ headerShown: true, title: 'Transaction' }}
          />
          <Stack.Screen
            name="Accounts"
            component={AccountsScreen}
            options={{ headerShown: true, title: 'Accounts', ...greenHeader }}
          />
          <Stack.Screen
            name="AccountForm"
            component={AccountFormScreen}
            options={{ headerShown: true, title: 'Account' }}
          />
          <Stack.Screen
            name="Recurring"
            component={RecurringScreen}
            options={{ headerShown: true, title: 'Recurring', ...greenHeader }}
          />
          <Stack.Screen
            name="RecurringForm"
            component={RecurringFormScreen}
            options={{ headerShown: true, title: 'Recurring' }}
          />
          <Stack.Screen
            name="Notifications"
            component={NotificationsScreen}
            options={{ headerShown: true, title: 'Alerts', ...greenHeader }}
          />
          <Stack.Screen
            name="Settings"
            component={SettingsScreen}
            options={{ headerShown: true, title: 'Settings', ...greenHeader }}
          />
          {/* Its own header, so the composer can sit against the keyboard. */}
          <Stack.Screen name="AiChat" component={AiChatScreen} />
          <Stack.Screen
            name="DesignSystem"
            component={DesignSystemScreen}
            options={{ headerShown: true, title: 'Design System' }}
          />
          <Stack.Screen name="People" component={PeopleScreen} options={{ headerShown: false }} />
          <Stack.Screen
            name="PersonDetail"
            component={PersonDetailScreen}
            options={{ headerShown: false }}
          />
          <Stack.Screen name="Onboarding" component={OnboardingScreen} />
        </Stack.Group>
      ) : (
        // Signed out: the intro every time, then sign-in. The intro replaces
        // itself with sign-in when it finishes.
        <Stack.Group>
          <Stack.Screen name="Onboarding" component={OnboardingScreen} />
          <Stack.Screen name="Auth" component={AuthScreen} />
        </Stack.Group>
      )}
    </Stack.Navigator>
  );
}
