import { useEffect, useState, type ReactNode } from 'react';
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '@/theme';

export type CollapseProps = {
  open: boolean;
  children: ReactNode;
  /**
   * Outer style. Spacing that should disappear with the content belongs inside
   * the children as padding: a margin here stays behind when it is closed.
   */
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

const OPEN_MS = 280;
const CLOSE_MS = 220;
/** A change in height while already open, such as an error line appearing. */
const RESIZE_MS = 180;

/**
 * Content that opens and closes in place instead of popping in, so whatever is
 * below it slides rather than jumps: the name field on "Create account", an
 * error banner, a helper line.
 *
 * Height is measured from an absolutely positioned inner view and animated on
 * the UI thread (on the web, Reanimated drives the same style from JS). The
 * last content shown is kept while closing, so a cleared error fades away
 * rather than leaving an empty box to shrink.
 */
export function Collapse({ open, children, style, testID }: CollapseProps) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();

  const progress = useSharedValue(open ? 1 : 0);
  const contentHeight = useSharedValue(0);
  const [mounted, setMounted] = useState(open);
  const [kept, setKept] = useState<ReactNode>(children);

  // Remember what was shown, so it can stay on screen while closing.
  if (open && kept !== children) setKept(children);
  if (open && !mounted) setMounted(true);

  useEffect(() => {
    progress.value = withTiming(
      open ? 1 : 0,
      // Reduce Motion keeps a quicker version: a field appearing is a change of
      // layout, and snapping it in is the jump this component exists to avoid.
      {
        duration: (open ? OPEN_MS : CLOSE_MS) * (reduceMotion ? 0.6 : 1),
        easing: theme.easing.standard,
      },
      (finished) => {
        if (finished && !open) runOnJS(setMounted)(false);
      },
    );
  }, [open, progress, reduceMotion, theme.easing.standard]);

  function handleLayout(event: LayoutChangeEvent) {
    const next = event.nativeEvent.layout.height;
    // Settled open: ease into the new height. Mid-animation or closed: take it
    // as is, so the open/close animation itself stays in charge.
    contentHeight.value =
      progress.value === 1 && contentHeight.value > 0 && !reduceMotion
        ? withTiming(next, { duration: RESIZE_MS, easing: theme.easing.standard })
        : next;
  }

  const animatedStyle = useAnimatedStyle(() => ({
    height: contentHeight.value * progress.value,
    // Fades a little ahead of the height on the way out and behind it on the
    // way in, so text never shows half-clipped at full strength.
    opacity: progress.value * progress.value,
  }));

  return (
    <Animated.View
      testID={testID}
      style={[{ overflow: 'hidden' }, animatedStyle, style]}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
    >
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0 }} onLayout={handleLayout}>
        {mounted ? (open ? children : kept) : null}
      </View>
    </Animated.View>
  );
}
