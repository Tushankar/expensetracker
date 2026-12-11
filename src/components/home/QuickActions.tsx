import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Icon, PressWash, Text, usePressAnimation, type IconName } from '@/components/ui';
import { useTheme } from '@/theme';
import { tapFeedback } from '@/utils/haptics';

/**
 * The four shortcuts, each a way into something the app already does:
 *
 *   - `add`     — the entry sheet, on the amount pad.
 *   - `scan`    — the same sheet, opened on the bill scanner.
 *   - `split`   — People, where money owed, split bills and repayments live.
 *   - `budgets` — the Budgets tab.
 */
export type QuickActionKey = 'add' | 'scan' | 'split' | 'budgets';

type ActionSpec = {
  key: QuickActionKey;
  label: string;
  icon: IconName;
  hint: string;
};

const ACTIONS: readonly ActionSpec[] = [
  {
    key: 'add',
    label: 'Add',
    icon: 'plus',
    hint: 'Opens the new transaction sheet',
  },
  {
    key: 'scan',
    label: 'Scan bill',
    icon: 'scan',
    hint: 'Photograph a receipt to fill in an expense',
  },
  {
    key: 'split',
    label: 'Split',
    icon: 'users',
    hint: 'Opens people, money owed and split bills',
  },
  {
    key: 'budgets',
    label: 'Budgets',
    icon: 'gauge',
    hint: 'Opens your budgets',
  },
];

const TILE = 52;

export type QuickActionsProps = {
  onAction: (key: QuickActionKey) => void;
};

/**
 * Four shortcuts on one card that rides up over the green header's lower edge.
 *
 * All four share the brand's quiet tint: a pale brand tile and a brand glyph.
 * They are doors, not statements: a hue each made a row of sweets competing
 * with the figure directly above.
 */
export function QuickActions({ onAction }: QuickActionsProps) {
  const theme = useTheme();

  return (
    <View
      accessibilityRole="toolbar"
      accessibilityLabel="Quick actions"
      style={[
        {
          flexDirection: 'row',
          justifyContent: 'space-between',
          paddingVertical: 14,
          paddingHorizontal: 6,
          borderRadius: 26,
          // Opaque base: the card sits over the green header on Home, and the
          // glass surface alone would let the green show through.
          backgroundColor: theme.colors.background,
          borderWidth: theme.layout.hairline,
          borderColor: theme.colors.border,
        },
        theme.shadows.sm,
      ]}
    >
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { borderRadius: 26, backgroundColor: theme.colors.surface },
        ]}
      />
      {ACTIONS.map((action) => (
        <ActionTile key={action.key} action={action} onPress={() => onAction(action.key)} />
      ))}
    </View>
  );
}

function ActionTile({ action, onPress }: { action: ActionSpec; onPress: () => void }) {
  const theme = useTheme();
  const { animatedStyle, progress, onPressIn, onPressOut } = usePressAnimation(
    theme.pressScale.icon,
  );

  return (
    <Pressable
      onPress={() => {
        tapFeedback();
        onPress();
      }}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="button"
      accessibilityLabel={action.label}
      accessibilityHint={action.hint}
      style={{
        flex: 1,
        minWidth: 0,
        alignItems: 'center',
        gap: theme.spacing.sm,
      }}
    >
      <Animated.View
        style={[
          animatedStyle,
          {
            width: TILE,
            height: TILE,
            borderRadius: 18,
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            backgroundColor: theme.colors.brandSurface,
          },
        ]}
      >
        <PressWash progress={progress} radius="lg" />
        <Icon name={action.icon} size={22} color={theme.colors.brandText} strokeWidth={2} />
      </Animated.View>

      <Text
        variant="caption"
        tone="secondary"
        align="center"
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
      >
        {action.label}
      </Text>
    </Pressable>
  );
}
