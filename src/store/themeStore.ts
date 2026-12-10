import { create } from 'zustand';

import type { AccentId, ThemePreference } from '@/theme/palette';

import { getSecureItem, setSecureItem } from './secureStorage';

const ACCENT_KEY = 'paisa.accent';
const PREFERENCE_KEY = 'paisa.themePreference';

const VALID_ACCENTS: readonly AccentId[] = ['green', 'gold', 'violet', 'red'];
const VALID_PREFERENCES: readonly ThemePreference[] = ['system', 'light', 'dark'];

type AccentState = {
  accent: AccentId;
  preference: ThemePreference;
  hydrated: boolean;
  setAccent: (accent: AccentId) => void;
  setPreference: (preference: ThemePreference) => void;
  restore: () => Promise<void>;
};

/**
 * Appearance and accent preferences, defaulting to `system` + Ledger `green`
 * and persisted across launches via `secureStorage`.
 */
export const useAccentStore = create<AccentState>((set, get) => ({
  accent: 'green',
  preference: 'system',
  hydrated: false,

  setAccent(accent) {
    set({ accent });
    void setSecureItem(ACCENT_KEY, accent);
  },

  setPreference(preference) {
    set({ preference });
    void setSecureItem(PREFERENCE_KEY, preference);
  },

  async restore() {
    if (get().hydrated) return;
    const [savedAccent, savedPref] = await Promise.all([
      getSecureItem(ACCENT_KEY),
      getSecureItem(PREFERENCE_KEY),
    ]);

    set({
      accent: VALID_ACCENTS.includes(savedAccent as AccentId)
        ? (savedAccent as AccentId)
        : get().accent,
      preference: VALID_PREFERENCES.includes(savedPref as ThemePreference)
        ? (savedPref as ThemePreference)
        : get().preference,
      hydrated: true,
    });
  },
}));
