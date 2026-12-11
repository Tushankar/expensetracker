import { Platform } from 'react-native';

/**
 * The CSS entrances defined in `src/web.css`:
 *
 *   - `screen`: a whole screen arriving (stack push, going back to it).
 *   - `tab`:    a tab switched to. Shorter and lighter than a screen.
 *   - `rise`:   a block settling in as a screen first fills (see `Rise`).
 *   - `appear`: something appearing in place, such as an error under a field.
 */
export type WebMotion = 'screen' | 'tab' | 'rise' | 'appear';

const isWeb = Platform.OS === 'web';

/**
 * Props that tag a view for one of the web build's CSS entrances.
 *
 *   <View {...webMotion('appear')}>…</View>
 *
 * React Native Web turns `dataSet` into `data-*` attributes, which `web.css`
 * animates. Empty on iOS and Android, where Reanimated does this work, so it is
 * safe to spread anywhere. Typed loosely on purpose: `dataSet` is a React
 * Native Web prop that the React Native typings do not know about.
 */
export function webMotion(kind: WebMotion | null): Record<string, unknown> {
  if (!isWeb || kind === null) return {};
  if (kind === 'screen' || kind === 'tab') return { dataSet: { paisaScreen: kind } };
  if (kind === 'rise') return { dataSet: { paisaRise: '' } };
  return { dataSet: { paisaAppear: '' } };
}
