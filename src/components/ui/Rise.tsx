import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { useEntrance } from './useEntrance';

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
 * for why the motion is transform-only.
 */
export function Rise({ order = 0, style, children, testID }: RiseProps) {
  const entering = useEntrance(order);

  return (
    <Animated.View testID={testID} entering={entering} style={style}>
      {children}
    </Animated.View>
  );
}
