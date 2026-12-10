import type { ReactNode } from 'react';

/**
 * iOS and Android: the app, unchanged. The web build uses `WebGate.web.tsx`
 * instead, which is where the desktop QR page and the install guide live, so
 * neither (nor the QR library) is ever bundled into the native apps.
 */
export function WebGate({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
