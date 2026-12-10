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
      const next = covered > 80 ? Math.round(covered) : 0;
      setInset(next);
      // After the screen has re-rendered with the extra bottom padding.
      if (next > 0) setTimeout(() => revealFocusedField(next), 60);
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

/**
 * Scrolls the field being typed in above the keyboard.
 *
 * The browser cannot do this itself: the keyboard covers the page without
 * shrinking it, so to `scrollIntoView` a field behind the keyboard already
 * looks visible. This measures against the part of the screen the keyboard
 * leaves free and scrolls the field's own scroll container (a ScrollView) by
 * the difference. That container needs room to scroll, which the screens get
 * by adding the inset as bottom padding.
 */
function revealFocusedField(keyboard: number) {
  const field = document.activeElement;
  if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return;

  const visibleBottom = window.innerHeight - keyboard;
  const margin = 24;
  const rect = field.getBoundingClientRect();
  const overlap = rect.bottom + margin - visibleBottom;
  if (overlap <= 0) return;

  let box = field.parentElement;
  while (box) {
    const { overflowY } = getComputedStyle(box);
    if ((overflowY === 'auto' || overflowY === 'scroll') && box.scrollHeight > box.clientHeight) {
      box.scrollBy({ top: overlap, behavior: 'smooth' });
      return;
    }
    box = box.parentElement;
  }
}
