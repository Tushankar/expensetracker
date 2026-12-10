import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import {
  GlassFill,
  Icon,
  PressWash,
  Text,
  usePressAnimation,
  type IconName,
} from '@/components/ui';
import { useTheme, withAlpha } from '@/theme';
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
  { key: 'add', label: 'Add', icon: 'plus', hint: 'Opens the new transaction sheet' },
  { key: 'scan', label: 'Scan bill', icon: 'scan', hint: 'Photograph a receipt to fill in an expense' },
  { key: 'split', label: 'Split', icon: 'users', hint: 'Opens people, money owed and split bills' },
  { key: 'budgets', label: 'Budgets', icon: 'target', hint: 'Opens your budgets' },
];

const TILE = 56;

export type QuickActionsProps = {
  onAction: (key: QuickActionKey) => void;
};

/**
 * Four shortcuts under the spending card: a pane of glass each, a glyph, a label.
 *
 * All four are the same material and the same colour. They are doors, not
 * statements — tinting each one its own hue made a row of sweets competing with
 * the figure directly above. Only `Add` carries a trace of the accent, in its
 * rim, because it is the action the whole app is built around.
 */
export function QuickActions({ onAction }: QuickActionsProps) {
  const theme = useTheme();

  return (
    <View
      accessibilityRole="toolbar"
      accessibilityLabel="Quick actions"
      style={{ flexDirection: 'row', justifyContent: 'space-between', gap: theme.spacing.sm }}
    >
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
  const primary = action.key === 'add';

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
      style={{ flex: 1, minWidth: 0, alignItems: 'center', gap: theme.spacing.sm }}
    >
      <Animated.View
        style={[
          animatedStyle,
          {
            width: TILE,
            height: TILE,
            borderRadius: theme.radius.lg,
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          },
        ]}
      >
        <GlassFill
          tone="regular"
          radius="lg"
          rimColor={primary ? withAlpha(theme.colors.brandText, 0.4) : undefined}
        />
        <PressWash progress={progress} radius="lg" />
        <Icon
          name={action.icon}
          size={22}
          color={primary ? theme.colors.brandText : theme.colors.textPrimary}
          strokeWidth={1.9}
        />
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
