import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

/**
 * How much of the bottom of the page the on-screen keyboard covers, in a
 * browser. Always 0 in the native apps, where `KeyboardAvoidingView` does this.
 *
 * Mobile Safari, in the browser and as a home-screen app alike, does not resize
 * the page for the keyboard. It only shrinks the *visual* viewport and lays the
 * keyboard over the bottom of the layout. Anything pinned to the bottom (the
 * entry sheet, the chat composer) would sit behind it, and react-native-web's
 * `KeyboardAvoidingView` cannot help because it never hears about a keyboard.
 * `window.visualViewport` is the one thing that reports the overlap.
 */
export function useWebKeyboardInset(): number {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const viewport = window.visualViewport;
    if (!viewport) return;

    const update = () => {
      const covered = window.innerHeight - viewport.height - viewport.offsetTop;
      // Below this it is browser chrome settling, not a keyboard.
      setInset(covered > 80 ? Math.round(covered) : 0);
    };

    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, []);

  return inset;
}
