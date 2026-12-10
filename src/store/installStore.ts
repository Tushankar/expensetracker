import { create } from 'zustand';

import { getSecureItem, setSecureItem } from './secureStorage';

const INSTALLED_KEY = 'paisa.installed';

type InstallState = {
  /** Android/Chromium handed over a deferred install prompt we can trigger. */
  canPrompt: boolean;
  /** Installed from this browser (the `appinstalled` event fired here once). */
  installed: boolean;

  restore: () => Promise<void>;
  setCanPrompt: (value: boolean) => void;
  markInstalled: () => void;
};

/**
 * The browser's install state, web only.
 *
 * Holds no browser code itself: `services/pwa.web.ts` feeds it the browser's
 * install events, and `InstallScreen` reads it. In the native apps nothing
 * ever writes to it.
 */
export const useInstallStore = create<InstallState>((set, get) => ({
  canPrompt: false,
  installed: false,

  async restore() {
    const installed = await getSecureItem(INSTALLED_KEY);
    if (installed === '1') set({ installed: true });
    else if (get().installed) void setSecureItem(INSTALLED_KEY, '1');
  },

  setCanPrompt(value) {
    set({ canPrompt: value });
  },

  markInstalled() {
    set({ installed: true, canPrompt: false });
    void setSecureItem(INSTALLED_KEY, '1');
  },
}));
