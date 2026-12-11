import type { IconName } from './registry';

/**
 * Solid glyphs for category tiles, on the same 24-unit grid as the line icons.
 *
 * A category tile is a block of colour, and a hairline stroke on a block of
 * colour reads as a sticker. These are filled silhouettes instead, cut with
 * `evenodd` holes for windows, lenses and perforations, so they hold together at
 * 15dp in a chip and still look drawn at 34dp on a detail screen.
 *
 * Only icons that categories actually use are here. Anything missing falls back
 * to its line icon drawn heavier in the same ink (see `CategoryTile`), so a
 * category created with any icon still gets a tile.
 */
export const categoryGlyphs: Partial<Record<IconName, string>> = {
  food: 'M2 11h20a10 10 0 0 1-20 0zM13.6 2.2l2 1.2L12.3 9H10zM18.3 3.3l1.9 1.3-3 4.4h-2.4z',
  grocery:
    'M2 9h20l-2.4 11.4a1 1 0 0 1-1 .6H5.4a1 1 0 0 1-1-.6zM7 9a5 5 0 0 1 10 0h-2.4a2.6 2.6 0 0 0-5.2 0zM8 12h1.8v6H8zM11.1 12h1.8v6h-1.8zM14.2 12H16v6h-1.8z',
  home: 'M12 2.5 22 11v10.5h-7V15H9v6.5H2V11z',
  rent: 'M12 2.5 22 11v10.5h-7V15H9v6.5H2V11z',
  bills: 'M13.5 1.5 4 13.5h6.5l-1 9 10.5-13h-6.8z',
  transport:
    'M6.6 4h10.8a2 2 0 0 1 1.9 1.4L21 11v8.5a1.5 1.5 0 0 1-1.5 1.5h-1a1.5 1.5 0 0 1-1.5-1.5V18H7v1.5A1.5 1.5 0 0 1 5.5 21h-1A1.5 1.5 0 0 1 3 19.5V11l1.7-5.6A2 2 0 0 1 6.6 4zM7.2 6.5 6 10.5h12l-1.2-4zM6.5 12.8a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM17.5 12.8a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z',
  bus: 'M4 4.5A3.5 3.5 0 0 1 7.5 1h9A3.5 3.5 0 0 1 20 4.5V18H4zM6.5 5v6h11V5zM7.5 13.2a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zM16.5 13.2a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zM5 19h4.5v3H5zM14.5 19H19v3h-4.5z',
  train:
    'M7 2h10a4 4 0 0 1 4 4v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4zM6 6v5h12V6zM8 13.6a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8zM16 13.6a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8zM7.5 19.5H10l-1.7 3H5.8zM14 19.5h2.5l1.7 3h-2.5z',
  shopping:
    'M4 8h16l-1.2 13.2a1 1 0 0 1-1 .8H6.2a1 1 0 0 1-1-.8zM8 8V6.5a4 4 0 0 1 8 0V8h-2.2V6.5a1.8 1.8 0 0 0-3.6 0V8z',
  health: 'M8.5 2h7v6.5H22v7h-6.5V22h-7v-6.5H2v-7h6.5z',
  pill: 'M14.6 3.4a5 5 0 0 1 7.1 7.1L10.5 21.7a5 5 0 0 1-7.1-7.1z',
  entertainment:
    'M2 5h20v4.5a2.5 2.5 0 0 0 0 5V19H2v-4.5a2.5 2.5 0 0 0 0-5zM14 7h2v2h-2zM14 11h2v2h-2zM14 15h2v2h-2z',
  ticket:
    'M2 5h20v4.5a2.5 2.5 0 0 0 0 5V19H2v-4.5a2.5 2.5 0 0 0 0-5zM14 7h2v2h-2zM14 11h2v2h-2zM14 15h2v2h-2z',
  tv: 'M3 4h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM10 8v6l5-3zM7 20h10v2H7z',
  education:
    'M12 3 23 8.5 12 14 1 8.5zM5.5 11.5v5c0 1.8 2.9 3.5 6.5 3.5s6.5-1.7 6.5-3.5v-5L12 15zM20.5 9.6h1.6v6h-1.6z',
  book: 'M2 4.5c3.8-.8 6.9 0 9.2 1.8V21c-2.3-1.6-5.4-2.3-9.2-1.6zM22 4.5c-3.8-.8-6.9 0-9.2 1.8V21c2.3-1.6 5.4-2.3 9.2-1.6z',
  investment: 'M2 15h5v7H2zM9.5 9h5v13h-5zM17 2h5v20h-5z',
  plane:
    'M12 2c.9 0 1.5.9 1.5 2v5l8 5v2.2l-8-2.5V18l2.5 2v1.8L12 21l-4 .8V20l2.5-2v-4.3l-8 2.5V14l8-5V4c0-1.1.6-2 1.5-2z',
  circle:
    'M7 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM17 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM7 13a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM17 13a4 4 0 1 1 0 8 4 4 0 0 1 0-8z',
  gift: 'M3 7.5h18V12H3zM4.5 13h15v9h-15zM11 7.5h2V12h-2zM11 13h2v9h-2zM12 7.5C10.5 4 7.5 2.5 6.2 3.8S6.5 7.5 12 7.5zM12 7.5c1.5-3.5 4.5-5 5.8-3.7S17.5 7.5 12 7.5z',
  coffee:
    'M3 8h14v5.5a6.5 6.5 0 0 1-6.5 6.5h-1A6.5 6.5 0 0 1 3 13.5zM17.5 9H19a3 3 0 0 1 0 6h-2.2l.5-2H19a1 1 0 0 0 0-2h-1.5zM2 21h17v1.5H2zM7 2.5h1.6v3.8H7zM10.6 2.5h1.6v3.8h-1.6z',
  glass: 'M6 2h12l-.7 6.6a5.3 5.3 0 0 1-4.3 4.7V20h3.5v2h-9v-2H11v-6.7a5.3 5.3 0 0 1-4.3-4.7z',
  smartphone:
    'M7 1h10a2 2 0 0 1 2 2v18a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2zM10 19h4v1.5h-4z',
  droplet: 'M12 2s7 7.6 7 13a7 7 0 0 1-14 0c0-5.4 7-13 7-13z',
  flame:
    'M12 1.5c1 3.5 7 6.5 7 12.5a7 7 0 0 1-14 0c0-3 1.5-5 3-6.5.3 2 1.3 3.5 2.8 3.8C10 8 10.5 4.5 12 1.5z',
  dumbbell: 'M1.5 10h2v4h-2zM4 7h3v10H4zM17 7h3v10h-3zM20.5 10h2v4h-2zM7 11h10v2H7z',
  bank: 'M12 1.5 22.5 7v2.5h-21V7zM3.5 11h3v7h-3zM10.5 11h3v7h-3zM17.5 11h3v7h-3zM1.5 19.5h21v3h-21z',
  shirt: 'M8 2 2 5.5 4 10l2.5-1V22h11V9l2.5 1 2-4.5L16 2a4 4 0 0 1-8 0z',
  package: 'M12 1.5l9 4.5-9 4.5L3 6zM2.5 7.6l8.5 4.3v10.6l-8.5-4.3zM21.5 7.6 13 11.9v10.6l8.5-4.3z',
  umbrella: 'M12 2a10 10 0 0 1 10 10H2A10 10 0 0 1 12 2zM11 12h2v7a3 3 0 0 1-6 0h2a1 1 0 0 0 2 0z',
  mapPin:
    'M12 1.5a8 8 0 0 1 8 8c0 5.5-8 13-8 13s-8-7.5-8-13a8 8 0 0 1 8-8zM12 6.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  leaf: 'M20.5 3C9 3 3.5 8.5 3.5 15.5c0 1.6.3 3 .9 4.4L2.5 22l1.4 1.4 2-2c1.4.6 2.8.9 4.4.9C17.5 22.3 21 15 20.5 3z',
  milk: 'M8 1.5h8V4l2.5 4.5V22a.5.5 0 0 1-.5.5H6a.5.5 0 0 1-.5-.5V8.5L8 4zM8.5 12h7v5h-7z',
  cake: 'M11 2h2v4h-2zM4 9h16a1 1 0 0 1 1 1v4c-1.5 0-2 1-3 1s-1.5-1-3-1-1.5 1-3 1-1.5-1-3-1-1.5 1-3 1-1.5-1-3-1v-4a1 1 0 0 1 1-1zM3 16c1.5 0 1.5 1 3 1s1.5-1 3-1 1.5 1 3 1 1.5-1 3-1 1.5 1 3 1 1.5-1 3-1v6H3z',
  cigarette: 'M2 14h15v5H2zM18 14h1.8v5H18zM20.6 14h1.8v5h-1.8z',
  sparkles: 'M12 2c.6 4.8 2.2 7.4 10 10-7.8 2.6-9.4 5.2-10 10-.6-4.8-2.2-7.4-10-10 7.8-2.6 9.4-5.2 10-10z',
  gamepad:
    'M7 6h10a5 5 0 0 1 4.9 6l-.8 4.3a3 3 0 0 1-5.2 1.4L14 15.5h-4l-1.9 2.2a3 3 0 0 1-5.2-1.4L2.1 12A5 5 0 0 1 7 6zM6 9.5h1.5V8H9v1.5h1.5V11H9v1.5H7.5V11H6zM16 8.4a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2zM17.8 10.9a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2z',
  flask: 'M9 2h6v2h-1v5l6 10.5A1.7 1.7 0 0 1 18.5 22h-13A1.7 1.7 0 0 1 4 19.5L10 9V4H9z',
  heart: 'M12 21s-9-5.6-9-12a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6.4-9 12-9 12z',
  briefcase:
    'M2 7a1 1 0 0 1 1-1h18a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1zM8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2h-2V5h-4v1zM2 12h20v1.5H2z',
  camera:
    'M8.5 3h7l1.5 2.5H21a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1h4zM12 8.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 10.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  bed: 'M2 5h2.5v7H21a1 1 0 0 1 1 1v7h-2.5v-2.5h-15V20H2zM6 8.5a2 2 0 1 1 4 0 2 2 0 0 1-4 0zM11 8h7a3 3 0 0 1 3 3H11z',
};
