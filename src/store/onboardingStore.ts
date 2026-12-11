import { create } from 'zustand';

import { getSecureItem, setSecureItem } from './secureStorage';

/** Bump the suffix to show a redesigned intro once more to everyone. */
const SEEN_KEY = 'paisa.onboarding.v1';

type OnboardingState = {
  /** The three-screen intro has been finished or skipped on this device. */
  seen: boolean;
  hydrated: boolean;
  markSeen: () => void;
  restore: () => Promise<void>;
};

/**
 * Whether this device has been through the intro.
 *
 * Kept per device rather than per account: it explains the app to whoever is
 * holding it, before there is an account to hang it on.
 */
export const useOnboardingStore = create<OnboardingState>((set, get) => ({
  seen: false,
  hydrated: false,

  markSeen() {
    set({ seen: true });
    void setSecureItem(SEEN_KEY, '1');
  },

  async restore() {
    if (get().hydrated) return;
    try {
      const saved = await getSecureItem(SEEN_KEY);
      set({ seen: get().seen || saved === '1', hydrated: true });
    } catch {
      // Unreadable storage should cost a repeat of the intro, never a stuck splash.
      set({ hydrated: true });
    }
  },
}));
