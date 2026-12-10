import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { useAccentStore } from '@/store/themeStore';

import type { AccentId, ThemeMode } from './palette';
import { defaultTheme, themesByMode, type Theme } from './theme';

const ThemeContext = createContext<Theme>(defaultTheme);

/**
 * Provides the design tokens for the resolved mode (`light` or `dark`) and
 * selected accent. Defaults to following the OS color scheme (`system`).
 */
export function ThemeProvider({
  children,
  forceAccent,
  forceMode,
}: {
  children: ReactNode;
  /** Pins the accent regardless of preference. For screenshots and tests. */
  forceAccent?: AccentId;
  /** Pins light or dark mode regardless of preference. For screenshots and tests. */
  forceMode?: ThemeMode;
}) {
  const accent = useAccentStore((state) => state.accent);
  const preference = useAccentStore((state) => state.preference);
  const restore = useAccentStore((state) => state.restore);
  const systemScheme = useColorScheme();

  useEffect(() => {
    void restore();
  }, [restore]);

  const resolvedMode: ThemeMode =
    forceMode ??
    (preference === 'system' ? (systemScheme === 'light' ? 'light' : 'dark') : preference);

  const value = useMemo(
    () => themesByMode[resolvedMode][forceAccent ?? accent],
    [accent, forceAccent, resolvedMode],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** Access the active theme. */
export function useTheme(): Theme {
  return useContext(ThemeContext);
}

/**
 * Build a StyleSheet from the active theme, recomputed only when mode or accent changes.
 */
export function useThemedStyles<T>(factory: (theme: Theme) => T): T {
  const active = useTheme();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- factory is defined at module scope
  return useMemo(() => factory(active), [active]);
}
