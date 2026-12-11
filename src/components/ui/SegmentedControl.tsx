import { useState } from 'react';
import { Pressable, View, type LayoutChangeEvent, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { useTheme, withAlpha } from '@/theme';
import { tapFeedback } from '@/utils/haptics';

import { GlassFill } from './GlassSurface';
import { useOnAccent } from './onAccent';
import { Text } from './Text';

export type SegmentOption<T extends string> = {
  value: T;
  label: string;
};

export type SegmentedControlProps<T extends string> = {
  options: readonly SegmentOption<T>[];
  /**
   * The chosen option. A value that is not among `options` shows no thumb at all
   * — for a screen whose current state was set somewhere else, like a date range
   * picked from a sheet, where highlighting the first segment would be a lie.
   */
  value: T | null;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
  style?: ViewStyle;
};

const TRACK_PADDING = 4;
const TRACK_HEIGHT = 44;
const THUMB_HEIGHT = TRACK_HEIGHT - TRACK_PADDING * 2;

/**
 * iOS-style segmented control with a sliding thumb.
 *
 * The thumb is positioned from a measured track width rather than percentages,
 * because a percentage translate would ignore the track's inner padding and drift
 * a couple of points off at the ends.
 *
 * Track and thumb are two rungs of the same glass: a recessed pane, and a thicker
 * bead of the material riding in it. That difference in thickness is what makes
 * the thumb look like it is *on* the track rather than painted into it, which a
 * pair of flat greys never quite manages. Both are capsules, the same shape as
 * every other control that floats on the glass.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  style,
}: SegmentedControlProps<T>) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);

  const matched = options.findIndex((option) => option.value === value);
  const hasSelection = matched >= 0;
  const selectedIndex = Math.max(0, matched);

  const segmentWidth = trackWidth > 0 ? (trackWidth - TRACK_PADDING * 2) / options.length : 0;

  const offset = useDerivedValue(() => {
    const target = selectedIndex * segmentWidth;
    // Reduce Motion: a short, unsprung slide rather than a jump, so the thumb
    // still visibly moves to what was tapped.
    return reduceMotion
      ? withTiming(target, { duration: theme.duration.fast })
      : withSpring(target, theme.spring.press);
  });

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: offset.value }],
  }));

  function handleLayout(event: LayoutChangeEvent) {
    setTrackWidth(event.nativeEvent.layout.width);
  }

  const onAccent = useOnAccent();
  const ink = theme.colors.textOnAccent;
  const onInk = theme.mode === 'dark' ? theme.colors.brandText : theme.colors.brand;

  return (
    <View
      onLayout={handleLayout}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={[
        {
          flexDirection: 'row',
          height: TRACK_HEIGHT,
          padding: TRACK_PADDING,
          borderRadius: TRACK_HEIGHT / 2,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {onAccent ? (
        <View
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: withAlpha(ink, 0.16),
          }}
        />
      ) : (
        <GlassFill tone="thin" radius={TRACK_HEIGHT / 2} sheen={false} />
      )}

      {segmentWidth > 0 && hasSelection ? (
        <Animated.View
          style={[
            thumbStyle,
            theme.shadows.sm,
            {
              pointerEvents: 'none',
              position: 'absolute',
              top: TRACK_PADDING,
              left: TRACK_PADDING,
              width: segmentWidth,
              height: THUMB_HEIGHT,
              // The shadow takes its outline from this view, not from the
              // rounded fill inside it. Without the radius here it is cast by a
              // square box, and its corners show past the capsule on both ends.
              borderRadius: THUMB_HEIGHT / 2,
            },
          ]}
        >
          {onAccent ? (
            <View
              style={{ flex: 1, borderRadius: THUMB_HEIGHT / 2, backgroundColor: ink }}
            />
          ) : (
            <GlassFill tone="thick" radius={THUMB_HEIGHT / 2} />
          )}
        </Animated.View>
      ) : null}

      {options.map((option) => {
        const selected = hasSelection && option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => {
              if (selected) return;
              tapFeedback();
              onChange(option.value);
            }}
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text
              variant="labelSm"
              tone={selected ? 'primary' : 'secondary'}
              // On the green header the thumb is solid ink, so its label turns green.
              color={selected && onAccent ? onInk : undefined}
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
