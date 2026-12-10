import { create } from 'zustand';

import { getSecureItem, setSecureItem } from './secureStorage';

const DISMISSED_KEY = 'paisa.installGuideDismissed';
const INSTALLED_KEY = 'paisa.installed';

type InstallState = {
  /** Android/Chromium handed over a deferred install prompt we can trigger. */
  canPrompt: boolean;
  /** Installed from this browser (the `appinstalled` event fired here once). */
  installed: boolean;
  /** Closed once by the person: never opened on its own again. */
  dismissed: boolean;
  hydrated: boolean;
  guideOpen: boolean;

  restore: () => Promise<void>;
  setCanPrompt: (value: boolean) => void;
  markInstalled: () => void;
  openGuide: () => void;
  /** Closing is dismissing: the guide does not come back by itself. */
  closeGuide: () => void;
};

/**
 * The "add Paisa to your home screen" guide, web only.
 *
 * Holds no browser code itself: `services/pwa.web.ts` feeds it the browser's
 * install events, and `InstallGuide` reads it. In the native apps nothing ever
 * writes to it, so the guide simply never opens.
 */
export const useInstallStore = create<InstallState>((set, get) => ({
  canPrompt: false,
  installed: false,
  dismissed: false,
  hydrated: false,
  guideOpen: false,

  async restore() {
    if (get().hydrated) return;
    const [dismissed, installed] = await Promise.all([getSecureItem(DISMISSED_KEY), getSecureItem(INSTALLED_KEY)]);
    set({ dismissed: dismissed === '1', installed: installed === '1' || get().installed, hydrated: true });
  },

  setCanPrompt(value) {
    set({ canPrompt: value });
  },

  markInstalled() {
    set({ installed: true, canPrompt: false, guideOpen: false });
    void setSecureItem(INSTALLED_KEY, '1');
  },

  openGuide() {
    set({ guideOpen: true });
  },

  closeGuide() {
    set({ guideOpen: false, dismissed: true });
    void setSecureItem(DISMISSED_KEY, '1');
  },
}));
