import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, View } from 'react-native';

import type { Category } from '@/api/types';
import { Button, Card, Divider, GlassFill, Icon, Text, type IconName } from '@/components/ui';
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
 * Typical monthly amounts for one spending area. Offered only once there is a
 * monthly budget, as an optional extra — never as the way in, because a new
 * user who taps "Food" first ends up with a budget that ignores everything else.
 */
export const POPULAR_PRESETS: readonly BudgetPreset[] = [
  { group: 'Food', title: 'Food', amount: '6000', icon: 'food', subtitle: 'Meals, Swiggy, Zomato, chai' },
  { group: 'Grocery', title: 'Groceries', amount: '5000', icon: 'grocery', subtitle: 'Vegetables, milk, household' },
  { group: 'Transport', title: 'Travel & fuel', amount: '3000', icon: 'transport', subtitle: 'Petrol, auto, Uber, metro' },
  { group: 'Shopping', title: 'Shopping', amount: '4000', icon: 'shopping', subtitle: 'Clothes, Amazon, gadgets' },
  { group: 'Home', title: 'Bills & rent', amount: '4000', icon: 'home', subtitle: 'Electricity, internet, recharge' },
  { group: 'Entertainment', title: 'Fun', amount: '1500', icon: 'entertainment', subtitle: 'Movies, Netflix, Spotify' },
];

/** Round amounts offered when there is no history to go on, in rupees. */
const ROUND_AMOUNTS = [10000, 20000, 30000];

/** Last month's spend rounded up to a tidy figure, in rupees: ₹18,340 → ₹19,000. */
function tidyRupees(paise: number): number {
  const rupees = paise / 100;
  const step = rupees >= 10000 ? 1000 : 500;
  return Math.ceil(rupees / step) * step;
}

export type BudgetStarterViewProps = {
  categories: Category[];
  monthLabel: string;
  /** What was spent last month, in paise, when known. */
  lastMonthSpent?: number;
  /** Opens the whole-month budget, optionally with an amount (rupees) filled in. */
  onSetOverall: (amount?: string) => void;
  onCreateCustom: () => void;
};

/**
 * What the Budgets tab shows before any budget exists.
 *
 * One question — how much for the whole month — with tap-to-fill amounts, the
 * best of which is what was actually spent last month. Category budgets are a
 * single quiet link: they are an extra, not the starting point.
 */
export function BudgetStarterView({
  monthLabel,
  lastMonthSpent,
  onSetOverall,
  onCreateCustom,
}: BudgetStarterViewProps) {
  const theme = useTheme();

  const lastMonth = lastMonthSpent && lastMonthSpent > 0 ? tidyRupees(lastMonthSpent) : null;
  const amounts = [
    ...(lastMonth ? [{ rupees: lastMonth, note: 'Like last month' }] : []),
    ...ROUND_AMOUNTS.filter((value) => value !== lastMonth).map((rupees) => ({ rupees, note: '' })),
  ].slice(0, 4);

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
          {`Budget for ${monthLabel}`}
        </Text>
        <Text variant="h1" color={theme.colors.heroText} style={{ marginTop: theme.spacing.sm }}>
          How much do you want to spend this month?
        </Text>
        <Text
          variant="bodySm"
          color={theme.colors.heroTextMuted}
          style={{ marginTop: theme.spacing.sm, lineHeight: 21 }}
        >
          One amount for all your spending. Paisa shows what is left and how much
          you can spend each day.
        </Text>

        {lastMonthSpent && lastMonthSpent > 0 ? (
          <Text variant="caption" color={theme.colors.heroText} style={{ marginTop: theme.spacing.md }}>
            {`Last month you spent ${formatINR(lastMonthSpent)}.`}
          </Text>
        ) : null}

        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: theme.spacing.sm,
            marginTop: theme.spacing.lg,
          }}
        >
          {amounts.map((option) => (
            <Pressable
              key={option.rupees}
              onPress={() => {
                tapFeedback();
                onSetOverall(String(option.rupees));
              }}
              accessibilityRole="button"
              accessibilityLabel={`${formatINR(option.rupees * 100)} for the month${option.note ? `, ${option.note}` : ''}`}
              style={({ pressed }) => ({
                flexGrow: 1,
                flexBasis: '45%',
                paddingVertical: theme.spacing.md,
                paddingHorizontal: theme.spacing.md,
                borderRadius: theme.radius.md,
                borderWidth: theme.layout.hairline,
                borderColor: theme.colors.heroTileBorder,
                backgroundColor: pressed ? theme.colors.heroTileBorder : theme.colors.heroTile,
                alignItems: 'center',
                gap: 2,
              })}
            >
              <Text variant="amountSm" color={theme.colors.heroText}>
                {formatINR(option.rupees * 100)}
              </Text>
              {option.note ? (
                <Text variant="caption" color={theme.colors.heroTextMuted}>
                  {option.note}
                </Text>
              ) : null}
            </Pressable>
          ))}
        </View>

        <Button
          label="Choose my own amount"
          leftIcon="plus"
          variant="brand"
          size="lg"
          fullWidth
          onPress={() => onSetOverall()}
          style={{ marginTop: theme.spacing.lg }}
        />
      </LinearGradient>

      <Card radius="xl" padding="lg">
        <View style={{ gap: theme.spacing.md }}>
          <Text variant="label">How alerts work</Text>
          <AlertLine icon="bellAlert" text="A notification when you have used 80% of the month’s budget. You can pick 70%, 80% or 90%." />
          <Divider />
          <AlertLine icon="alertCircle" text="One more if you go over. Never more than that." />
          <Divider />
          <AlertLine icon="wallet" text="Every day, the Budgets tab shows how much you can still spend." />
        </View>
      </Card>

      <Button
        label="Budget only one category instead"
        variant="ghost"
        size="md"
        fullWidth
        onPress={onCreateCustom}
      />
    </View>
  );
}

function AlertLine({ icon, text }: { icon: IconName; text: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.md }}>
      <View style={{ marginTop: 1 }}>
        <Icon name={icon} size={17} color={theme.colors.textSecondary} strokeWidth={2} />
      </View>
      <Text variant="bodySm" tone="secondary" style={{ flex: 1 }}>
        {text}
      </Text>
    </View>
  );
}
