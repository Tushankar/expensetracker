import { useState, type ReactNode } from 'react';

import { detectWebSurface } from '@/services/pwa';

import { DesktopLanding } from './DesktopLanding';
import { InstallScreen } from './InstallScreen';

/**
 * Which web experience a visit gets, decided once per page load:
 *
 *   - desktop / laptop                     → the QR landing page
 *   - phone or tablet in a browser tab     → how to install Paisa, nothing else
 *   - installed, launched from home screen → the app (sign-in and everything)
 *
 * See `detectWebSurface` for how a device is classified.
 */
export function WebGate({ children }: { children: ReactNode }) {
  const [surface] = useState(detectWebSurface);

  if (surface === 'desktop') return <DesktopLanding />;
  if (surface === 'install') return <InstallScreen />;
  return <>{children}</>;
}
