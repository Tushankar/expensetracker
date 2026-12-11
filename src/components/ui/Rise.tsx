import { useEffect, useState, type ReactNode } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { launchRevealDelay } from '@/services/pwa';

import { ENTRANCE_DURATION, entranceDelay, useEntrance } from './useEntrance';
import { webMotion } from './webMotion';

export type RiseProps = {
  /** Position in the stagger, top to bottom. */
  order?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  testID?: string;
};

/**
 * A block of a screen that settles into place the first time it mounts.
 *
 *   <Rise order={1}><SpendingHeroCard … /></Rise>
 *
 * A wrapper rather than a hook at every call site, so each block owns its own
 * entrance and the stagger reads top to bottom in the markup. See `useEntrance`
 * for why the native motion is transform-only.
 */
export function Rise(props: RiseProps) {
  return Platform.OS === 'web' ? <WebRise {...props} /> : <NativeRise {...props} />;
}

function NativeRise({ order = 0, style, children, testID }: RiseProps) {
  const entering = useEntrance(order);

  return (
    <Animated.View testID={testID} entering={entering} style={style}>
      {children}
    </Animated.View>
  );
}

/**
 * The web build's entrance: a CSS animation (see `[data-paisa-rise]` in
 * `web.css`), since Reanimated does not play custom entering animations there.
 *
 * Two details that make it feel right in the installed app:
 *
 *   - On the first screen after launch, the stagger waits for the splash to
 *     clear, so the content arrives where it can be seen rather than behind it.
 *   - The tag comes off once it has played. Tabs are hidden with display:none,
 *     and a browser replays CSS animations on anything shown again, so without
 *     this the whole screen would re-stagger on every return to its tab.
 */
function WebRise({ order = 0, style, children, testID }: RiseProps) {
  const [delay] = useState(() => launchRevealDelay() + entranceDelay(order));
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), delay + ENTRANCE_DURATION + 60);
    return () => clearTimeout(timer);
  }, [delay]);

  return (
    <View
      testID={testID}
      {...webMotion(settled ? null : 'rise')}
      style={[style, settled ? null : ({ animationDelay: `${Math.round(delay)}ms` } as ViewStyle)]}
    >
      {children}
    </View>
  );
}
