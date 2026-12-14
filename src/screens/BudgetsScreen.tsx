import { useSafeBottomTabBarHeight } from '@/navigation/useSafeTabBarHeight';
import { Fragment, useMemo, useState } from 'react';
import { RefreshControl, View } from 'react-native';

import { useBudgets, useCategories, type BudgetProgress } from '@/api';
import { BudgetRow } from '@/components/budgets/BudgetRow';
import { BudgetStarterView, POPULAR_PRESETS } from '@/components/budgets/BudgetStarterView';
import { MonthSwitcher } from '@/components/budgets/MonthSwitcher';
import { OverallBudgetHero } from '@/components/budgets/OverallBudgetHero';
import { QueryState } from '@/components/data/QueryState';
import {
  Button,
  Card,
  ChoiceChip,
  Divider,
  Icon,
  IconButton,
  PageHeader,
  Screen,
  Skeleton,
  Text,
  withAlpha,
} from '@/components/ui';
import { BudgetFormSheet } from '@/screens/sheets/BudgetFormSheet';
import { useTheme } from '@/theme';
import { formatINR } from '@/utils/currency';
import { monthLabel } from '@/utils/date';
import { dayFromKey, monthKeyOf } from '@/utils/period';

function shiftMonthKey(key: string, months: number): string {
  const date = dayFromKey(`${key}-01`);
  return monthKeyOf(new Date(date.getFullYear(), date.getMonth() + months, 1));
}

function getMonthDaysInfo(monthKey: string) {
  const parts = monthKey.split('-');
  const year = parseInt(parts[0] ?? '2026', 10);
  const monthIdx = parseInt(parts[1] ?? '1', 10) - 1;
  const now = new Date();
  const totalDays = new Date(year, monthIdx + 1, 0).getDate();
  const isCurrentMonth = now.getFullYear() === year && now.getMonth() === monthIdx;
  const isPastMonth =
    now.getFullYear() > year || (now.getFullYear() === year && now.getMonth() > monthIdx);
  const currentDay = isCurrentMonth ? now.getDate() : isPastMonth ? totalDays : 1;
  // Today counts: on the last day of the month there is still one day to spend.
  const daysRemaining = isCurrentMonth ? Math.max(1, totalDays - currentDay + 1) : 0;
  return { totalDays, currentDay, daysRemaining, isCurrentMonth };
}

type FormPreset = {
  scope?: 'overall' | 'category';
  categoryId?: string;
  group?: string;
  amount?: string;
};

/**
 * Budgets: one amount for the whole month, plus optional amounts per area.
 *
 * Built to be read by someone who has never used a budgeting app. The month's
 * card answers "how much is left and how much can I spend a day", the list
 * below answers it per area, and nothing on the screen needs a definition.
 */
export function BudgetsScreen() {
  const theme = useTheme();
  const tabBarHeight = useSafeBottomTabBarHeight();

  const [month, setMonth] = useState(() => monthKeyOf(new Date()));
  const [editing, setEditing] = useState<BudgetProgress | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [formSession, setFormSession] = useState(0);
  const [formPreset, setFormPreset] = useState<FormPreset | null>(null);

  const query = useBudgets(month);
  const summary = query.data;
  // Last month's total, to suggest a realistic amount for the first budget.
  const lastMonthQuery = useBudgets(shiftMonthKey(monthKeyOf(new Date()), -1));
  const lastMonthSpent = lastMonthQuery.data?.totals.spent;

  const categoriesQuery = useCategories('expense');
  const allCategories = useMemo(
    () => categoriesQuery.data?.categories ?? [],
    [categoriesQuery.data?.categories],
  );

  const currentMonth = monthKeyOf(new Date());
  const atCurrent = month === currentMonth;
  const label = monthLabel(dayFromKey(`${month}-01`));
  const { totalDays, currentDay, daysRemaining, isCurrentMonth } = useMemo(
    () => getMonthDaysInfo(month),
    [month],
  );

  const categories = useMemo(() => summary?.categories ?? [], [summary]);
  const budgeted = useMemo(
    () => new Set(categories.map((budget) => budget.categoryId ?? '')),
    [categories],
  );
  const budgetedGroups = useMemo(
    () =>
      new Set(
        categories
          .filter((budget) => budget.includeGroup && budget.categoryName)
          .map((budget) => budget.categoryName as string),
      ),
    [categories],
  );

  function openForm(budget: BudgetProgress | null, preset?: FormPreset) {
    setEditing(budget);
    setFormPreset(preset ?? null);
    setFormSession((current) => current + 1);
    setFormOpen(true);
  }

  const overall = summary?.overall ?? null;
  const hasAny = overall !== null || categories.length > 0;

  // Optional category budgets, offered only for areas this person has categories for.
  const groups = useMemo(() => new Set(allCategories.map((entry) => entry.group)), [allCategories]);
  const suggestions = POPULAR_PRESETS.filter(
    (preset) => groups.has(preset.group) && !budgetedGroups.has(preset.group),
  ).slice(0, 4);

  return (
    <>
      <Screen
        bottomInset={tabBarHeight + theme.spacing.lg}
        testID="budgets-screen"
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
            tintColor={theme.colors.textTertiary}
            colors={[theme.colors.brand]}
            progressBackgroundColor={theme.colors.surface}
          />
        }
      >
        <PageHeader
          title="Budgets"
          subtitle="Decide how much to spend each month"
          action={
            hasAny ? (
              <IconButton
                name="plus"
                accessibilityLabel="Add a budget"
                accessibilityHint="Opens the new budget sheet"
                variant="surface"
                onPress={() => openForm(null, { scope: overall ? 'category' : 'overall' })}
              />
            ) : undefined
          }
        />

        <MonthSwitcher
          label={label}
          isCurrent={atCurrent}
          caption={
            atCurrent
              ? `${daysRemaining} ${daysRemaining === 1 ? 'day' : 'days'} left this month`
              : 'Tap to go back to this month'
          }
          onPrevious={() => setMonth((current) => shiftMonthKey(current, -1))}
          onNext={() => setMonth((current) => shiftMonthKey(current, 1))}
          onReturn={() => setMonth(currentMonth)}
          style={{ marginBottom: theme.spacing.xl }}
        />

        <QueryState
          isLoading={query.isLoading}
          error={query.error}
          onRetry={() => void query.refetch()}
          loadingFallback={
            <View style={{ gap: theme.spacing.lg }}>
              <Skeleton height={260} radius={theme.radius.xl} />
              <Skeleton height={240} radius={theme.radius.xl} />
            </View>
          }
        >
          {!hasAny ? (
            <BudgetStarterView
              categories={allCategories}
              monthLabel={label}
              lastMonthSpent={lastMonthSpent}
              onCreateCustom={() => openForm(null, { scope: 'category' })}
              onSetOverall={(amount) => openForm(null, { scope: 'overall', amount })}
            />
          ) : (
            <View style={{ gap: theme.spacing.xxl, paddingBottom: theme.spacing.xxl }}>
              {overall ? (
                <OverallBudgetHero
                  budget={overall}
                  monthLabel={label}
                  daysRemaining={daysRemaining}
                  dayOfMonth={currentDay}
                  totalDays={totalDays}
                  isCurrentMonth={isCurrentMonth}
                  onEdit={() => openForm(overall)}
                />
              ) : (
                <OverallPrompt onPress={() => openForm(null, { scope: 'overall' })} />
              )}

              <View style={{ gap: theme.spacing.md }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text variant="h3" numberOfLines={1}>
                      By category
                    </Text>
                    <Text variant="caption" tone="tertiary" numberOfLines={1}>
                      {categories.length === 0
                        ? 'Optional: a limit for food, travel or shopping'
                        : 'Tap one to change it'}
                    </Text>
                  </View>
                  <Button
                    label="Add"
                    leftIcon="plus"
                    variant="tonal"
                    size="sm"
                    onPress={() => openForm(null, { scope: 'category' })}
                  />
                </View>

                {categories.length === 0 ? (
                  <Card variant="outlined" radius="xl" padding="lg">
                    <View style={{ gap: theme.spacing.md }}>
                      <Text variant="bodySm" tone="secondary">
                        Want a separate limit for food or shopping too? Tap one to add
                        it. This is optional.
                      </Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
                        {suggestions.map((preset) => (
                          <ChoiceChip
                            key={preset.group}
                            label={`${preset.title}  ${formatINR(Number(preset.amount) * 100)}`}
                            tile={{ icon: preset.icon, hue: preset.icon }}
                            size="sm"
                            role="button"
                            onPress={() =>
                              openForm(null, {
                                scope: 'category',
                                group: preset.group,
                                amount: preset.amount,
                              })
                            }
                          />
                        ))}
                      </View>
                    </View>
                  </Card>
                ) : (
                  <Card padding={0} radius="xl">
                    <View style={{ paddingHorizontal: theme.spacing.lg }}>
                      {categories.map((budget, index) => (
                        <Fragment key={budget.id}>
                          {index > 0 ? <Divider /> : null}
                          <BudgetRow budget={budget} onPress={openForm} />
                        </Fragment>
                      ))}
                    </View>
                  </Card>
                )}
              </View>

              {summary && categories.length > 0 && summary.totals.unbudgetedSpend > 0 ? (
                <UnbudgetedNote amount={summary.totals.unbudgetedSpend} />
              ) : null}
            </View>
          )}
        </QueryState>
      </Screen>

      <BudgetFormSheet
        key={`budgets-form-sheet-${formSession}`}
        visible={formOpen}
        budget={editing}
        hasOverall={overall !== null}
        budgetedCategoryIds={budgeted}
        budgetedGroups={budgetedGroups}
        initialScope={formPreset?.scope}
        initialCategoryId={formPreset?.categoryId}
        initialGroup={formPreset?.group}
        initialAmount={formPreset?.amount}
        onClose={() => {
          setFormOpen(false);
          setFormPreset(null);
        }}
      />
    </>
  );
}

/**
 * Stands in for the month's card when only category budgets exist, shaped like
 * the card it would become.
 */
function OverallPrompt({ onPress }: { onPress: () => void }) {
  const theme = useTheme();

  return (
    <Card variant="outlined" radius="xl" padding="lg" onPress={onPress}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: theme.radius.sm,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.colors.surfaceMuted,
            borderWidth: theme.layout.hairline,
            borderColor: theme.colors.border,
          }}
        >
          <Icon name="wallet" size={21} color={theme.colors.textSecondary} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text variant="label">Set a budget for the whole month</Text>
          <Text variant="caption" tone="secondary">
            One amount for all spending, and how much you can spend each day
          </Text>
        </View>
        <Icon name="chevronRight" size={18} color={theme.colors.textTertiary} />
      </View>
    </Card>
  );
}

/** Spending that no category budget covers — said once, quietly, below the list. */
function UnbudgetedNote({ amount }: { amount: number }) {
  const theme = useTheme();

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        paddingHorizontal: theme.spacing.md,
        paddingVertical: theme.spacing.sm,
        borderRadius: theme.radius.md,
        borderWidth: theme.layout.hairline,
        borderColor: withAlpha(theme.colors.textTertiary, 0.3),
      }}
    >
      <Icon name="info" size={15} color={theme.colors.textTertiary} />
      <Text variant="caption" tone="secondary" style={{ flex: 1 }}>
        {`${formatINR(amount)} this month went to categories without a budget.`}
      </Text>
    </View>
  );
}
