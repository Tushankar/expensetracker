import { useSafeBottomTabBarHeight } from '@/navigation/useSafeTabBarHeight';
import { useNavigation } from '@react-navigation/native';
import { Fragment, useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';

import { useAiSummary, useAnalytics, useMonthlyTrend } from '@/api';
import { QueryState } from '@/components/data/QueryState';
import {
  AccountAnalyticsCard,
  AiSummaryCard,
  BudgetAnalyticsCard,
  CalendarSpendingCard,
  CategoryRingCard,
  FinancialSummaryCard,
  InsightCard,
  PeopleAnalyticsCard,
  RecurringAnalyticsCard,
  SpendingTrendCard,
  TopMerchantsCard,
} from '@/components/insights';
import {
  Card,
  Divider,
  Icon,
  IconButton,
  MerchantAvatar,
  Rise,
  Screen,
  SectionHeader,
  SegmentedControl,
  Skeleton,
  Text,
  type SegmentOption,
} from '@/components/ui';
import { merchantDomain } from '@/data/merchants';
import { DateRangeSheet } from '@/screens/sheets/DateRangeSheet';
import { categoryColor, useTheme } from '@/theme';
import type { CategorySlice } from '@/types/models';
import { toBreakdown } from '@/utils/breakdown';
import { formatINR } from '@/utils/currency';
import { formatDayLabel, monthLabel } from '@/utils/date';
import { tapFeedback } from '@/utils/haptics';
import {
  dayFromKey,
  periodRange,
  selectionForRange,
  type Period,
  type PeriodSelection,
} from '@/utils/period';

/** Beyond this the bars are hairlines and the labels collide. */
const TREND_MONTHS = 6;

type SegmentPeriod = 'week' | 'month' | 'year';

/**
 * The three windows the header offers. Everything else — last month, the last
 * three or six months, a custom range — is one tap further, in the range sheet
 * behind the calendar button, and stepping back through past weeks, months or
 * years is the arrows under the header.
 */
const PERIOD_OPTIONS: readonly SegmentOption<SegmentPeriod>[] = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
];

function isSegmentPeriod(period: Period): period is SegmentPeriod {
  return period === 'week' || period === 'month' || period === 'year';
}

/**
 * Insights: where the money went, how it moved across the period, and how that
 * sits against the budgets — then the fuller analysis underneath.
 *
 * Every figure is the server's. Switching Week, Month or Year changes the window
 * the analytics query asks for, so each view is a fresh aggregation over the
 * whole period rather than a re-cut of whatever happened to be loaded. The AI
 * summary is grounded in the same figures and may only narrate them.
 */
export function InsightsScreen() {
  const theme = useTheme();
  const navigation = useNavigation();
  const tabBarHeight = useSafeBottomTabBarHeight();

  const [selection, setSelection] = useState<PeriodSelection>({ period: 'month' });
  const [periodOffset, setPeriodOffset] = useState(0);
  const [rangeOpen, setRangeOpen] = useState(false);
  const [rangeSession, setRangeSession] = useState(0);

  const referenceDate = useMemo(() => {
    if (periodOffset === 0) return new Date();
    const d = new Date();
    if (selection.period === 'week') {
      d.setDate(d.getDate() + periodOffset * 7);
    } else if (selection.period === 'year') {
      d.setFullYear(d.getFullYear() + periodOffset);
    } else {
      d.setMonth(d.getMonth() + periodOffset);
    }
    return d;
  }, [selection.period, periodOffset]);

  const range = useMemo(() => periodRange(selection, referenceDate), [selection, referenceDate]);

  const window = useMemo(
    () => ({
      from: range.from,
      to: range.to,
      previousFrom: range.previousFrom,
      previousTo: range.previousTo,
      label: range.label,
    }),
    [range],
  );

  const analyticsQuery = useAnalytics(window);
  const trendQuery = useMonthlyTrend(TREND_MONTHS);
  const aiQuery = useAiSummary(window);

  const overview = analyticsQuery.data;

  const breakdown: CategorySlice[] = useMemo(() => {
    if (!overview) return [];

    const categories = overview.categoryBreakdown ?? overview.topCategories;
    const spent = overview.personalExpense ?? overview.totalExpenses;

    return toBreakdown(
      spent,
      categories.map((entry) => ({
        key: entry.categoryId ?? entry.name,
        label: entry.name,
        color: categoryColor(entry.color, theme.mode),
        amount: entry.amount,
      })),
      { othersColor: categoryColor('other', theme.mode) },
    );
  }, [overview, theme.mode]);

  const refresh = useCallback(() => {
    void analyticsQuery.refetch();
    void trendQuery.refetch();
    void aiQuery.refetch();
  }, [analyticsQuery, trendQuery, aiQuery]);

  function openRangeSheet() {
    setRangeSession((current) => current + 1);
    setRangeOpen(true);
  }

  function handlePeriodChange(next: Period) {
    setPeriodOffset(0);
    setSelection({ period: next });
  }

  const movers = (overview?.categoryChanges ?? []).filter((entry) => entry.change !== 0).slice(0, 4);

  const isEmpty =
    overview?.transactionCount === 0 && !overview?.moneyLent && !overview?.moneyBorrowed;

  const budgetMonth = overview?.budgetStatus?.month;
  const budgetTitle =
    budgetMonth && /^\d{4}-\d{2}$/.test(budgetMonth)
      ? `${monthLabel(dayFromKey(`${budgetMonth}-01`)).split(' ')[0] ?? ''} budgets`
      : 'Budgets';

  /**
   * Opens Activity on one category, over exactly the window on screen.
   *
   * The current period travels as-is; a past one reached with the stepper, which
   * no preset names, travels as its own first and last day. "Others" and
   * uncategorised spending are not a single category, so those open the period
   * alone rather than a filter that would match nothing.
   */
  const categoryIds = useMemo(
    () =>
      new Set(
        (overview?.categoryBreakdown ?? overview?.topCategories ?? [])
          .map((entry) => entry.categoryId)
          .filter((id): id is string => Boolean(id)),
      ),
    [overview],
  );

  function openCategory(key: string) {
    navigation.navigate('Tabs', {
      screen: 'Transactions',
      params: {
        categoryId: categoryIds.has(key) ? key : undefined,
        period: periodOffset === 0 ? selection : selectionForRange(range),
        requestId: Date.now(),
      },
    });
  }

  return (
    <>
      <Screen
        bottomInset={tabBarHeight + theme.spacing.lg}
        testID="insights-screen"
        refreshControl={
          <RefreshControl
            refreshing={analyticsQuery.isRefetching}
            onRefresh={refresh}
            tintColor={theme.colors.textTertiary}
            colors={[theme.colors.brand]}
            progressBackgroundColor={theme.colors.surface}
          />
        }
      >
        {/* Title and the period, on one line. The segmented control drives the
            analytics query directly; a range picked from the sheet leaves it
            with nothing selected rather than pretending to be one of the three. */}
        <Rise order={0}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.spacing.md,
              paddingTop: theme.spacing.md,
            }}
          >
            <Text
              variant="titleDisplay"
              accessibilityRole="header"
              numberOfLines={1}
              style={{ flexShrink: 1 }}
            >
              Insights
            </Text>
            <View style={{ flex: 1 }} />
            <SegmentedControl
              options={PERIOD_OPTIONS}
              value={isSegmentPeriod(selection.period) ? selection.period : null}
              onChange={handlePeriodChange}
              accessibilityLabel="Period"
              style={{ flexGrow: 1, flexShrink: 1, maxWidth: 216 }}
            />
          </View>

          {/* Step back and forward through the same kind of window, or open the
              range sheet for anything else. */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.spacing.xs,
              marginTop: theme.spacing.md,
              marginBottom: theme.spacing.lg,
            }}
          >
            {selection.period !== 'custom' ? (
              <IconButton
                name="chevronLeft"
                size="sm"
                accessibilityLabel="Previous period"
                onPress={() => {
                  tapFeedback();
                  setPeriodOffset((prev) => prev - 1);
                }}
              />
            ) : null}
            <Pressable
              onPress={() => {
                if (periodOffset === 0) return;
                tapFeedback();
                setPeriodOffset(0);
              }}
              disabled={periodOffset === 0}
              accessibilityRole="button"
              accessibilityLabel={
                periodOffset !== 0 ? `${range.label}. Back to the current period` : range.label
              }
              style={{
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                minHeight: 36,
              }}
            >
              <Text variant="labelSm" tone="secondary" numberOfLines={1}>
                {range.label}
              </Text>
              {periodOffset !== 0 ? (
                <Text variant="caption" tone="brand" numberOfLines={1}>
                  · Back to now
                </Text>
              ) : null}
            </Pressable>
            {selection.period !== 'custom' ? (
              <IconButton
                name="chevronRight"
                size="sm"
                accessibilityLabel="Next period"
                onPress={() => {
                  tapFeedback();
                  setPeriodOffset((prev) => prev + 1);
                }}
              />
            ) : null}
            <IconButton
              name="calendar"
              size="sm"
              variant="surface"
              accessibilityLabel="Choose a date range"
              accessibilityHint="Last month, the last 3 or 6 months, or your own dates"
              onPress={() => {
                tapFeedback();
                openRangeSheet();
              }}
            />
          </View>
        </Rise>

        <QueryState
          isLoading={analyticsQuery.isLoading}
          error={analyticsQuery.error}
          isEmpty={isEmpty}
          onRetry={refresh}
          loadingFallback={
            <View style={{ gap: theme.spacing.md }}>
              <Skeleton height={230} radius={theme.radius.xxl} />
              <Skeleton height={250} radius={theme.radius.xxl} />
              <Skeleton height={110} radius={theme.radius.lg} />
            </View>
          }
          empty={{
            icon: 'barChart',
            title: 'Nothing to analyse yet',
            description:
              'Record a few transactions or obligations and this fills with deep financial intelligence.',
          }}
        >
          {overview ? (
            <>
              <Rise order={1}>
                <CategoryRingCard
                  spent={overview.personalExpense ?? overview.totalExpenses}
                  breakdown={breakdown}
                  change={overview.spendingChange}
                  periodLabel={range.label}
                  onCategoryPress={openCategory}
                />
              </Rise>

              <Rise order={2} style={{ marginTop: theme.spacing.md }}>
                <SpendingTrendCard overview={overview} />
              </Rise>

              {overview.budgetStatus?.hasBudgets ? (
                <Rise order={3} style={{ marginTop: theme.spacing.xxl }}>
                  <SectionHeader
                    title={budgetTitle}
                    actionLabel="Manage"
                    onActionPress={() => navigation.navigate('Tabs', { screen: 'Budgets' })}
                  />
                  <BudgetAnalyticsCard budgetStatus={overview.budgetStatus} />
                </Rise>
              ) : null}
            </>
          ) : null}
        </QueryState>

        {/* AI Period Summary Card. Its own loading and error states: the
            assistant can be slow or unavailable without holding the figures
            above hostage. */}
        <View style={{ marginTop: theme.spacing.xxl }}>
          <AiSummaryCard
            summary={aiQuery.data?.summary}
            loading={aiQuery.isLoading}
            error={aiQuery.error}
            onRetry={() => void aiQuery.refetch()}
            onAsk={() => navigation.navigate('AiChat')}
          />
        </View>

        {overview && !isEmpty ? (
              <>
                {/* Financial Summary: Personal Spending vs Income vs Cash Flow vs Movement */}
                <View style={{ marginTop: theme.spacing.xxl }}>
                  <SectionHeader title="Financial summary" />
                  <FinancialSummaryCard overview={overview} />
                </View>

                {/* AI Observations / What stands out */}
                {aiQuery.data && aiQuery.data.insights.length > 0 ? (
                  <View style={{ marginTop: theme.spacing.xxl }}>
                    <SectionHeader title="What stands out" />
                    <View style={{ gap: theme.spacing.md }}>
                      {aiQuery.data.insights.map((insight, index) => (
                        <InsightCard key={`${insight.title}-${index}`} insight={insight} />
                      ))}
                    </View>
                  </View>
                ) : null}

                {/* 4. Top Merchants */}
                {overview.topMerchants && overview.topMerchants.length > 0 ? (
                  <View style={{ marginTop: theme.spacing.xxl }}>
                    <SectionHeader title="Top merchants" />
                    <TopMerchantsCard
                      merchants={overview.topMerchants}
                      totalExpenses={overview.personalExpense ?? overview.totalExpenses}
                    />
                  </View>
                ) : null}

                {/* 6. People / Money Owed Analytics */}
                {overview.peopleSummary ? (
                  <View style={{ marginTop: theme.spacing.xxl }}>
                    <SectionHeader
                      title="People & obligations"
                      actionLabel="View all"
                      onActionPress={() => navigation.navigate('People')}
                    />
                    <PeopleAnalyticsCard
                      peopleSummary={overview.peopleSummary}
                      onViewAll={() => navigation.navigate('People')}
                      onPersonPress={(personId) => navigation.navigate('PersonDetail', { id: personId })}
                    />
                  </View>
                ) : null}

                {/* 7. Account Analytics */}
                {overview.accountBreakdown && overview.accountBreakdown.length > 0 ? (
                  <View style={{ marginTop: theme.spacing.xxl }}>
                    <SectionHeader
                      title="Money movement by account"
                      actionLabel="Accounts"
                      onActionPress={() => navigation.navigate('Accounts')}
                    />
                    <AccountAnalyticsCard accounts={overview.accountBreakdown} />
                  </View>
                ) : null}

                {/* 8. Recurring Expense Analytics */}
                {overview.recurringSummary ? (
                  <View style={{ marginTop: theme.spacing.xxl }}>
                    <SectionHeader
                      title="Recurring expenses"
                      actionLabel="Manage"
                      onActionPress={() => navigation.navigate('Recurring')}
                    />
                    <RecurringAnalyticsCard recurringSummary={overview.recurringSummary} />
                  </View>
                ) : null}

                {/* 9. Calendar Spending View */}
                {overview.daily && overview.daily.length > 0 ? (
                  <View style={{ marginTop: theme.spacing.xxl }}>
                    <SectionHeader title="Calendar spending" />
                    <CalendarSpendingCard
                      daily={overview.daily}
                      onDatePress={() => navigation.navigate('Tabs', { screen: 'Transactions' })}
                    />
                  </View>
                ) : null}

                {/* 10. Biggest Changes vs Previous Period */}
                {movers.length > 0 ? (
                  <View style={{ marginTop: theme.spacing.xxl }}>
                    <SectionHeader title="Biggest changes" />
                    <Card padding={0} radius="xl">
                      <View style={{ paddingHorizontal: theme.spacing.lg }}>
                        {movers.map((entry, index) => (
                          <Fragment key={`mover-${entry.categoryId || entry.name || index}-${index}`}>
                            {index > 0 ? <Divider /> : null}
                            <View
                              accessible
                              accessibilityLabel={`${entry.name}, ${formatINR(entry.current)} now, ${formatINR(entry.previous)} before`}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: theme.spacing.md,
                                paddingVertical: theme.spacing.md,
                              }}
                            >
                              <Icon
                                name={entry.change > 0 ? 'trendingUp' : 'trendingDown'}
                                size={17}
                                color={
                                  entry.change > 0 ? theme.colors.negative : theme.colors.positive
                                }
                                strokeWidth={2.2}
                              />
                              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                                <Text variant="label" numberOfLines={1}>
                                  {entry.name}
                                </Text>
                                <Text variant="caption" tone="tertiary" numberOfLines={1}>
                                  {`${formatINR(entry.previous)} → ${formatINR(entry.current)}`}
                                </Text>
                              </View>
                              <Text
                                variant="labelSm"
                                color={
                                  entry.change > 0 ? theme.colors.negative : theme.colors.positive
                                }
                                numberOfLines={1}
                              >
                                {`${entry.change > 0 ? '+' : '−'}${formatINR(Math.abs(entry.change))}`}
                              </Text>
                            </View>
                          </Fragment>
                        ))}
                      </View>
                    </Card>
                  </View>
                ) : null}

                {/* 11. Largest Single Expenses */}
                {overview.largestExpenses.length > 0 ? (
                  <View style={{ marginTop: theme.spacing.xxl }}>
                    <SectionHeader title="Largest expenses" />
                    <Card padding={0} radius="xl">
                      <View style={{ paddingHorizontal: theme.spacing.lg }}>
                        {overview.largestExpenses.map((entry, index) => (
                          <Fragment key={`largest-${entry.id || index}-${index}`}>
                            {index > 0 ? <Divider inset={36 + theme.spacing.md} /> : null}
                            <View
                              accessible
                              accessibilityLabel={`${entry.merchant}, ${formatINR(entry.amount)}, ${formatDayLabel(entry.date)}`}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: theme.spacing.md,
                                paddingVertical: theme.spacing.md,
                              }}
                            >
                              <MerchantAvatar
                                name={entry.merchant}
                                domain={merchantDomain(entry.merchant)}
                                size={36}
                              />
                              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                                <Text variant="label" numberOfLines={1}>
                                  {entry.merchant}
                                </Text>
                                <Text variant="caption" tone="tertiary" numberOfLines={1}>
                                  {[entry.categoryName, formatDayLabel(entry.date)]
                                    .filter(Boolean)
                                    .join('  ·  ')}
                                </Text>
                              </View>
                              <Text variant="labelSm" numberOfLines={1}>
                                {formatINR(entry.amount)}
                              </Text>
                            </View>
                          </Fragment>
                        ))}
                      </View>
                    </Card>
                  </View>
                ) : null}
              </>
        ) : null}
      </Screen>

      <DateRangeSheet
        key={`insights-range-sheet-${rangeSession}`}
        visible={rangeOpen}
        value={selection}
        onClose={() => setRangeOpen(false)}
        onApply={(next) => {
          setPeriodOffset(0);
          setSelection(next);
          setRangeOpen(false);
        }}
      />
    </>
  );
}
