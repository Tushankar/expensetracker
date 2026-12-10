import { useState, type ReactNode } from 'react';

import { detectWebSurface } from '@/services/pwa';

import { DesktopLanding } from './DesktopLanding';
import { InstallGuide } from './InstallGuide';

/**
 * Which web experience a visit gets, decided once per page load:
 *
 *   - desktop / laptop        → the QR landing page, never the app
 *   - phone or tablet browser → the app, plus the install guide
 *   - installed home-screen app → the app, with no install prompts
 *
 * See `detectWebSurface` for how a device is classified.
 */
export function WebGate({ children }: { children: ReactNode }) {
  const [surface] = useState(detectWebSurface);

  if (surface === 'desktop') return <DesktopLanding />;

  return (
    <>
      {children}
      {/* Renders nothing in a standalone launch: getInstallContext() is null there. */}
      <InstallGuide />
    </>
  );
}
