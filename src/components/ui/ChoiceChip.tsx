import { Pressable, View, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { useTheme } from '@/theme';
import { tapFeedback } from '@/utils/haptics';

import { CategoryTile } from './CategoryTile';
import { GlassFill, PressWash } from './GlassSurface';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { usePressAnimation } from './usePressAnimation';

export type ChoiceChipProps = {
  label: string;
  selected?: boolean;
  onPress: () => void;
  /** A dot in the choice's own colour — a category's hue, say. */
  dotColor?: string;
  /**
   * A category's own colour tile in place of the dot, so the chip carries the
   * same mark as the category's rows and chart slice.
   */
  tile?: { icon: IconName; hue: string };
  /** A glyph instead of the dot. For the "see everything" chip at the end of a row. */
  icon?: IconName;
  /** `md` is a 44dp target on its own; `sm` is 36dp, extended by hit slop. */
  size?: 'md' | 'sm';
  /**
   * `radio` when the chip is one of a set that holds a single choice, `button`
   * when it opens something instead of choosing.
   */
  role?: 'radio' | 'button';
  accessibilityHint?: string;
  style?: ViewStyle;
  testID?: string;
};

/**
 * A choice, as a pill of glass.
 *
 * Selection is a change of material rather than a splash of accent: the chosen
 * chip is thicker glass with a lit rim and the label steps up to full strength,
 * the rest are thin and quiet. The accent stays reserved for the one action on
 * the screen that commits something — a row of gold chips above a gold Save
 * button would leave nothing for the button to say.
 *
 * The dot carries identity (this is Food, this is Transport); the glass carries
 * state. Colour alone never says which one is picked.
 */
export function ChoiceChip({
  label,
  selected = false,
  onPress,
  dotColor,
  tile,
  icon,
  size = 'md',
  role = 'radio',
  accessibilityHint,
  style,
  testID,
}: ChoiceChipProps) {
  const theme = useTheme();
  const { animatedStyle, progress, onPressIn, onPressOut } = usePressAnimation(
    theme.pressScale.button,
  );

  const height = size === 'md' ? 44 : 36;

  return (
    <Pressable
      testID={testID}
      onPress={() => {
        tapFeedback();
        onPress();
      }}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={role === 'radio' ? { selected, checked: selected } : undefined}
      hitSlop={size === 'sm' ? { top: 6, bottom: 6 } : undefined}
      style={style}
    >
      <Animated.View
        style={[
          animatedStyle,
          {
            height,
            flexDirection: 'row',
            alignItems: 'center',
            gap: theme.spacing.sm,
            paddingHorizontal: size === 'md' ? theme.spacing.lg : theme.spacing.md,
            // A tile sits as far from the chip's edge as from its top and bottom.
            ...(tile ? { paddingLeft: (height - (size === 'sm' ? 20 : 24)) / 2 } : null),
            borderRadius: theme.radius.pill,
            overflow: 'hidden',
          },
        ]}
      >
        <GlassFill
          tone={selected ? 'thick' : 'thin'}
          radius="pill"
          sheen={selected}
          // Lit all the way round once chosen: the rim is the selection, and a
          // top-only highlight would read as "slightly nicer glass".
          rimColor={selected ? theme.glass.thick.highlight : undefined}
        />
        <PressWash progress={progress} radius="pill" />

        {icon ? (
          <Icon
            name={icon}
            size={15}
            color={selected ? theme.colors.textPrimary : theme.colors.textSecondary}
            strokeWidth={2}
          />
        ) : tile ? (
          <CategoryTile icon={tile.icon} hue={tile.hue} size={size === 'sm' ? 20 : 24} round />
        ) : dotColor ? (
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dotColor }}
          />
        ) : null}

        <Text
          variant={selected ? 'label' : 'bodySm'}
          color={selected ? theme.colors.textPrimary : theme.colors.textSecondary}
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
          style={{ maxWidth: 180 }}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}
