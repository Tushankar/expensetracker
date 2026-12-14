import { LinearGradient } from 'expo-linear-gradient';
import { Fragment } from 'react';
import { Pressable, View } from 'react-native';

import type { Category } from '@/api/types';
import {
  Button,
  Card,
  CategoryTile,
  Divider,
  GlassFill,
  Icon,
  Text,
  type IconName,
} from '@/components/ui';
import { useTheme } from '@/theme';
import { formatINR } from '@/utils/currency';
import { tapFeedback } from '@/utils/haptics';

export type BudgetPreset = {
  /** The category group the budget covers as a whole. */
  group: string;
  title: string;
  /** Rupees, as the amount keypad would have them typed. */
  amount: string;
  icon: IconName;
  subtitle: string;
};

/**
 * Typical monthly amounts, one per spending area. Each budgets the whole group —
 * "Food" counts Swiggy, Zomato, Restaurants and the rest — because that is what
 * the title promises. A Food budget that ignored Swiggy would be wrong on day one.
 */
export const POPULAR_PRESETS: readonly BudgetPreset[] = [
  { group: 'Food', title: 'Food & eating out', amount: '6000', icon: 'food', subtitle: 'Meals, Swiggy, Zomato, chai' },
  { group: 'Grocery', title: 'Groceries', amount: '5000', icon: 'grocery', subtitle: 'Vegetables, milk, household' },
  { group: 'Transport', title: 'Travel & fuel', amount: '3000', icon: 'transport', subtitle: 'Petrol, auto, Uber, metro' },
  { group: 'Shopping', title: 'Shopping', amount: '4000', icon: 'shopping', subtitle: 'Clothes, Amazon, gadgets' },
  { group: 'Home', title: 'Bills & rent', amount: '4000', icon: 'home', subtitle: 'Electricity, internet, recharge' },
  { group: 'Entertainment', title: 'Fun & subscriptions', amount: '1500', icon: 'entertainment', subtitle: 'Movies, Netflix, Spotify' },
];

/** Presets are authored in rupees; everything that displays money speaks paise. */
function presetPaise(preset: BudgetPreset): number {
  return Math.round(Number(preset.amount) * 100);
}

export type BudgetStarterViewProps = {
  categories: Category[];
  monthLabel: string;
  onCreateCustom: () => void;
  onSetOverall: () => void;
  onSelectPreset: (preset: { group: string; amount: string }) => void;
};

/**
 * What the tab looks like before a single budget exists.
 *
 * One idea, one button, then suggestions with the amounts filled in. Anything
 * more — feature lists, chips, "how it works" — was reading material between a
 * new user and their first budget.
 */
export function BudgetStarterView({
  categories,
  monthLabel,
  onCreateCustom,
  onSetOverall,
  onSelectPreset,
}: BudgetStarterViewProps) {
  const theme = useTheme();
  // Only suggest areas this person still has categories for.
  const groups = new Set(categories.map((category) => category.group));
  const presets = POPULAR_PRESETS.filter((preset) => groups.size === 0 || groups.has(preset.group));

  return (
    <View style={{ gap: theme.spacing.xxl, paddingBottom: theme.spacing.xxl }}>
      <LinearGradient
        colors={[theme.colors.heroSurface, theme.colors.heroSurfaceEnd]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={[
          theme.shadows.md,
          { borderRadius: theme.radius.xl, overflow: 'hidden', padding: theme.spacing.xl },
        ]}
      >
        <GlassFill tone="hero" radius="xl" rimColor={theme.colors.heroBorder} />

        <Text variant="overline" color={theme.colors.heroTextMuted}>
          {monthLabel}
        </Text>
        <Text variant="h1" color={theme.colors.heroText} style={{ marginTop: theme.spacing.sm }}>
          How much do you want to spend this month?
        </Text>
        <Text
          variant="bodySm"
          color={theme.colors.heroTextMuted}
          style={{ marginTop: theme.spacing.sm, lineHeight: 21 }}
        >
          Set one amount for the month. Paisa shows what is left, how much you can
          spend each day, and tells you before you run out.
        </Text>

        <View style={{ gap: theme.spacing.sm, marginTop: theme.spacing.xl }}>
          <Button
            label="Set monthly budget"
            leftIcon="plus"
            variant="brand"
            size="lg"
            fullWidth
            onPress={onSetOverall}
          />
          <Button
            label="Budget one category instead"
            variant="secondary"
            size="md"
            fullWidth
            onPress={onCreateCustom}
          />
        </View>
      </LinearGradient>

      <View style={{ gap: theme.spacing.md }}>
        <View style={{ gap: 3 }}>
          <Text variant="h3">Or start with a suggestion</Text>
          <Text variant="caption" tone="secondary">
            Tap one to use it. You can change the amount before saving.
          </Text>
        </View>

        <Card padding={0} radius="xl">
          <View style={{ paddingHorizontal: theme.spacing.lg }}>
            {presets.map((preset, index) => (
              <Fragment key={preset.group}>
                {index > 0 ? <Divider inset={36 + theme.spacing.md} /> : null}
                <Pressable
                  onPress={() => {
                    tapFeedback();
                    onSelectPreset({ group: preset.group, amount: preset.amount });
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${preset.title}, ${formatINR(presetPaise(preset))} a month`}
                  accessibilityHint="Opens the budget with this amount filled in"
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: theme.spacing.md,
                    paddingVertical: theme.spacing.md,
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <CategoryTile icon={preset.icon} hue={preset.icon} size="sm" />
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text variant="label" numberOfLines={1}>
                      {preset.title}
                    </Text>
                    <Text variant="caption" tone="tertiary" numberOfLines={1}>
                      {preset.subtitle}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 2 }}>
                    <Text variant="amountSm" numberOfLines={1}>
                      {formatINR(presetPaise(preset))}
                    </Text>
                    <Text variant="caption" tone="tertiary">
                      a month
                    </Text>
                  </View>
                  <Icon name="chevronRight" size={16} color={theme.colors.textTertiary} />
                </Pressable>
              </Fragment>
            ))}
          </View>
        </Card>
      </View>
    </View>
  );
}
