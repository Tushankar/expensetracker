import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { PressWash, Text, decorativeSvgProps, usePressAnimation } from '@/components/ui';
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
  /** A solid glyph on the 24-unit grid, cut with `evenodd` holes. */
  glyph: string;
  hint: string;
};

const ACTIONS: readonly ActionSpec[] = [
  {
    key: 'add',
    label: 'Add',
    // A coin with the plus cut out of it.
    glyph:
      'M12 1.5a10.5 10.5 0 1 1 0 21 10.5 10.5 0 0 1 0-21zM10.75 6.5v4.25H6.5v2.5h4.25v4.25h2.5v-4.25h4.25v-2.5h-4.25V6.5z',
    hint: 'Opens the new transaction sheet',
  },
  {
    key: 'scan',
    label: 'Scan bill',
    // A till receipt with a torn foot and its lines cut out.
    glyph:
      'M4.5 1.5h15v21l-2.5-1.6-2.5 1.6-2.5-1.6-2.5 1.6-2.5-1.6-2.5 1.6zM8 6v2.2h8V6zM8 10.4v2.2h8v-2.2zM8 14.8V17h4.8v-2.2z',
    hint: 'Photograph a receipt to fill in an expense',
  },
  {
    key: 'split',
    label: 'Split',
    // Two people side by side: the bill and the friend it is split with.
    glyph:
      'M8.5 2.5a4.25 4.25 0 1 1 0 8.5 4.25 4.25 0 0 1 0-8.5zM1 21.5c0-4.6 3.4-8.25 7.5-8.25S16 16.9 16 21.5zM17 4a3.6 3.6 0 1 1 0 7.2A3.6 3.6 0 0 1 17 4zM17.9 13.4c2.9.5 5.1 3.5 5.1 8.1h-5.2c0-3.2-1.1-5.9-3-7.6.9-.4 2-.6 3.1-.5z',
    hint: 'Opens people, money owed and split bills',
  },
  {
    key: 'budgets',
    label: 'Budgets',
    // A gauge with its needle: how much of the month's budget has gone.
    glyph:
      'M12 3.5A10.5 10.5 0 0 1 22.5 14v4.5h-4.6V14a5.9 5.9 0 0 0-11.8 0v4.5H1.5V14A10.5 10.5 0 0 1 12 3.5zM15.4 8.6l-2 6.1a1.9 1.9 0 1 1-2.6-2.1z',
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
        <Svg width={24} height={24} viewBox="0 0 24 24" {...decorativeSvgProps}>
          <Path d={action.glyph} fill={theme.colors.brandText} fillRule="evenodd" />
        </Svg>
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
