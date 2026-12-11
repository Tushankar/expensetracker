import { createContext, useContext } from 'react';

/**
 * True inside a slab of brand green, such as the page headers. Controls that
 * read it trade their glass for a tone-on-tone fill and draw in the ink that
 * sits on the accent, because glass and brand-coloured text vanish on green.
 */
export const OnAccentContext = createContext(false);

export function useOnAccent(): boolean {
  return useContext(OnAccentContext);
}
