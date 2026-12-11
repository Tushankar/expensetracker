// Imported per weight, not from the package root. The root barrel `require`s all
// twelve faces (every weight plus italics), and Metro bundles every asset it sees.
import { HostGrotesk_400Regular } from '@expo-google-fonts/host-grotesk/400Regular';
import { HostGrotesk_500Medium } from '@expo-google-fonts/host-grotesk/500Medium';
import { HostGrotesk_600SemiBold } from '@expo-google-fonts/host-grotesk/600SemiBold';
import { HostGrotesk_700Bold } from '@expo-google-fonts/host-grotesk/700Bold';
import { NavigationContainer } from '@react-navigation/native';
import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useCallback, useEffect } from 'react';
import { Platform, StyleSheet } from 'react-native';

import './web.css';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { createQueryClient, useTimezoneSync } from '@/api';
import { WebGate } from '@/components/pwa/WebGate';
import { AmbientBackground, Toast } from '@/components/ui';
import { RootNavigator } from '@/navigation/RootNavigator';
import { documentTitle, linking } from '@/navigation/linking';
import { toNavigationTheme } from '@/navigation/navigationTheme';
import { AddTransactionSheet } from '@/screens/sheets/AddTransactionSheet';
import {
  hideWebSplash,
  registerServiceWorker,
  setBrowserThemeColor,
  watchInstallability,
} from '@/services/pwa';
import { useAuthStore } from '@/store/authStore';
import { useOnboardingStore } from '@/store/onboardingStore';
import { useUiStore } from '@/store/uiStore';
import { ThemeProvider, useTheme, withAlpha } from '@/theme';

// Hold the native splash until Host Grotesk is ready, so text never renders in
// the system font and then reflows a frame later.
void SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ duration: 300, fade: true });

// Created once outside the component: a client rebuilt on a re-render would throw
// away every cached query and refetch the whole app.
const queryClient = createQueryClient();

// Web only; no-ops everywhere else. See `services/pwa`. The install listener is
// attached this early because Chrome can offer the install prompt before React
// has rendered anything.
registerServiceWorker();
watchInstallability();

if (__DEV__) {
  const originalError = console.error;
  console.error = (...args: unknown[]) => {
    originalError(...args);
    if (
      typeof args[0] === 'string' &&
      args[0].includes('Encountered two children with the same key')
    ) {
      originalError('>>> [KEY COLLISION STACK]:\n' + new Error().stack);
    }
  };
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    HostGrotesk_400Regular,
    HostGrotesk_500Medium,
    HostGrotesk_600SemiBold,
    HostGrotesk_700Bold,
  });

  const restore = useAuthStore((state) => state.restore);
  const authStatus = useAuthStore((state) => state.status);

  // `restore` is a stable zustand action, so this runs exactly once. It moves the
  // store out of `restoring` when it finishes, which is what releases the splash.
  const restoreIntro = useOnboardingStore((state) => state.restore);
  const introHydrated = useOnboardingStore((state) => state.hydrated);

  useEffect(() => {
    void restore();
    void restoreIntro();
  }, [restore, restoreIntro]);

  // A font that fails to download should degrade to the system face, not block the
  // app behind a splash screen forever. Reading the keychain is held for, though —
  // showing the sign-in screen to someone who is already signed in, then swapping
  // it out a frame later, is worse than a slightly longer splash.
  const ready =
    (fontsLoaded || fontError !== null) && authStatus !== 'restoring' && introHydrated;

  const onLayout = useCallback(() => {
    if (!ready) return;
    void SplashScreen.hideAsync();
    hideWebSplash();
  }, [ready]);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={styles.root} onLayout={onLayout}>
      <QueryClientProvider client={queryClient}>
        <SafeAreaProvider>
          <ThemeProvider>
            {/* Web: desktop gets the QR page instead of the app. Native: a pass-through. */}
            <WebGate>
              <AppShell />
            </WebGate>
          </ThemeProvider>
        </SafeAreaProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

/** Split out so it can read the theme that `ThemeProvider` supplies. */
function AppShell() {
  const theme = useTheme();
  const signedIn = useAuthStore((state) => state.status === 'signedIn');

  // The server does its own date arithmetic in the account's stored zone, so the
  // two have to agree about which day it is. See the hook.
  useTimezoneSync();

  useEffect(() => {
    // Paints the window behind the React tree, which is what shows during rotation
    // and overscroll. Without it Android flashes white when switching to dark.
    void SystemUI.setBackgroundColorAsync(theme.colors.background);

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const root = document.documentElement;
      root.dataset.theme = theme.mode;
      root.style.colorScheme = theme.mode;
      root.style.setProperty('--color-canvas', theme.colors.background);
      root.style.setProperty('--color-surface', theme.colors.surface);
      root.style.setProperty('--color-ink', theme.colors.textPrimary);
      root.style.setProperty('--color-muted', theme.colors.textTertiary);
      root.style.setProperty('--color-accent', theme.colors.brand);
      root.style.setProperty('--color-focus', theme.colors.focusRing);
      root.style.setProperty(
        '--color-scrollbar',
        withAlpha(theme.colors.textPrimary, theme.mode === 'dark' ? 0.2 : 0.22),
      );
      root.style.setProperty('--color-selection', withAlpha(theme.colors.brand, 0.26));
      setBrowserThemeColor(theme.colors.background);
    }
  }, [theme]);

  return (
    <AmbientBackground>
      {/* Every surface above this point is glass, and glass needs something to
          refract — see `AmbientBackground`. Which is also why the navigator and
          every screen under it are transparent rather than painted. */}
      <NavigationContainer
        theme={toNavigationTheme(theme)}
        linking={linking}
        documentTitle={documentTitle}
      >
        <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
        <RootNavigator />
        {/* Mounted at the root so it can cover the tab bar it is launched from,
            and only while there is a session for it to write to. */}
        {signedIn ? <AddTransactionSheet /> : null}
        <ToastHost />
      </NavigationContainer>
    </AmbientBackground>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});

/**
 * Renders whatever the UI store last had to say.
 *
 * Keyed on the toast's id so a second message restarts the animation rather than
 * inheriting the first one's timer, and mounted above the navigator so it survives
 * the screen that raised it unmounting.
 */
function ToastHost() {
  const toast = useUiStore((state) => state.toast);
  const dismiss = useUiStore((state) => state.dismissToast);

  if (!toast) return null;

  return (
    <Toast
      key={toast.id}
      message={toast.message}
      detail={toast.detail}
      tone={toast.tone}
      onDismiss={dismiss}
    />
  );
}
