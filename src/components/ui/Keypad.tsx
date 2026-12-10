import { Pressable, View, type ViewStyle } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle } from 'react-native-reanimated';

import { useTheme } from '@/theme';
import { tapFeedback } from '@/utils/haptics';

import { GlassFill } from './GlassSurface';
import { Icon } from './Icon';
import { Text } from './Text';
import { usePressAnimation } from './usePressAnimation';

export type KeypadProps = {
  /** A digit, `.` or `back`. */
  onKey: (key: string) => void;
  onLongBackspace?: () => void;
  /**
   * Height of one key. 58 on a normal phone; the entry sheet drops it on short
   * screens so the keypad and the Save button still fit without scrolling.
   */
  keyHeight?: number;
  /** Space between keys, both ways. Tightened on the shortest screens. */
  gap?: number;
  style?: ViewStyle;
};

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'] as const;

const DEFAULT_GAP = 8;

/**
 * The amount keypad on the entry sheet.
 *
 * Rendering our own instead of raising the system numeric keyboard is what makes
 * the add flow feel instant. The OS keyboard animates in over ~250ms, resizes the
 * sheet, and on Android often covers the very button you are about to press — so
 * the sheet has to scroll, and "tap plus, type, save" stops being three gestures.
 * A keypad that is simply *there* costs nothing and never moves.
 *
 * Keys are faint panes rather than framed buttons: twelve bordered tiles under the
 * amount turn the sheet into a calculator, where a soft grid of glass keeps the
 * figure above it the loudest thing on screen. Each key brightens under the
 * finger, which is the feedback that matters when a thumb hits four of them in a
 * row. No blur — twelve backdrop filters is a frame budget spent on something the
 * eye never looks at.
 */
export function Keypad({
  onKey,
  onLongBackspace,
  keyHeight = 58,
  gap = DEFAULT_GAP,
  style,
}: KeypadProps) {
  return (
    <View
      style={[
        { flexDirection: 'row', flexWrap: 'wrap', rowGap: gap, marginHorizontal: -gap / 2 },
        style,
      ]}
    >
      {KEYS.map((key) => (
        <Key
          key={key}
          value={key}
          height={keyHeight}
          gap={gap}
          onPress={() => onKey(key)}
          onLongPress={key === 'back' ? onLongBackspace : undefined}
        />
      ))}
    </View>
  );
}

type KeyProps = {
  value: string;
  height: number;
  gap: number;
  onPress: () => void;
  onLongPress?: () => void;
};

function Key({ value, height, gap, onPress, onLongPress }: KeyProps) {
  const theme = useTheme();
  const { animatedStyle, progress, onPressIn, onPressOut } = usePressAnimation(0.94);

  const isBackspace = value === 'back';
  const label = isBackspace ? 'Delete' : value === '.' ? 'Decimal point' : value;

  // The key lifts toward the pressed wash rather than swapping to it, so a quick
  // tap still shows a flash of light instead of nothing. The two colours are
  // read out first so the worklet captures two strings, not the whole theme.
  const restFill = theme.colors.surfaceMuted;
  const pressedFill = theme.glass.pressed;
  const fillStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], [restFill, pressedFill]),
  }));

  return (
    <Pressable
      onPress={() => {
        tapFeedback();
        onPress();
      }}
      onLongPress={onLongPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={isBackspace && onLongPress ? 'Hold to clear the amount' : undefined}
      style={{ width: '33.333%', paddingHorizontal: gap / 2 }}
    >
      <Animated.View
        style={[
          animatedStyle,
          fillStyle,
          {
            height,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: theme.radius.lg,
            overflow: 'hidden',
          },
        ]}
      >
        <GlassFill tone="thin" radius="lg" sheen={false} backdropBlur={false} />
        {isBackspace ? (
          <Icon name="backspace" size={22} color={theme.colors.textSecondary} strokeWidth={1.8} />
        ) : (
          <Text
            variant="h2"
            maxFontSizeMultiplier={1.2}
            style={{ fontFamily: theme.fontFamily.regular, fontSize: 24, lineHeight: 30 }}
          >
            {value}
          </Text>
        )}
      </Animated.View>
    </Pressable>
  );
}
