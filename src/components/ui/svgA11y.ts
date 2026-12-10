import { Platform } from 'react-native';
import type { GProps, SvgProps } from 'react-native-svg';

/**
 * Accessibility attributes for decorative `<Svg>` elements.
 *
 * `react-native-svg`'s web shim forwards unknown props onto the DOM `<svg>`,
 * causing React DOM warnings for `accessibilityElementsHidden` and
 * `importantForAccessibility`.
 */
export const decorativeSvgProps: Partial<SvgProps> =
  Platform.OS === 'web'
    ? ({ 'aria-hidden': true } as Partial<SvgProps>)
    : {
        accessibilityElementsHidden: true,
        importantForAccessibility: 'no-hide-descendants',
      };

/** Accessibility attributes for `<Svg>` icons across native and web. */
export function svgIconA11yProps(
  decorative: boolean,
  accessibilityLabel?: string,
): Partial<SvgProps> {
  if (Platform.OS === 'web') {
    return (
      decorative
        ? { 'aria-hidden': true }
        : { role: 'img', 'aria-label': accessibilityLabel }
    ) as Partial<SvgProps>;
  }
  return {
    accessible: !decorative,
    accessibilityRole: decorative ? 'none' : 'image',
    accessibilityLabel,
    importantForAccessibility: decorative ? 'no-hide-descendants' : 'yes',
  };
}

/**
 * Rotation props for `<G>` around a centre point.
 *
 * `originX`/`originY` emit an invalid `transform-origin` DOM attribute on web,
 * whereas standard SVG `transform` works cleanly in browsers.
 */
export function svgRotateProps(degrees: number, cx: number, cy: number): Partial<GProps> {
  return Platform.OS === 'web'
    ? ({ transform: `rotate(${degrees} ${cx} ${cy})` } as Partial<GProps>)
    : { rotation: degrees, originX: cx, originY: cy };
}
