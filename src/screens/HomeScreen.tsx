import { useSafeBottomTabBarHeight } from '@/navigation/useSafeTabBarHeight';
import { useNavigation } from '@react-navigation/native';
import { Fragment, useCallback, useMemo, useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  useAccounts,
  useBudgets,
  useCategoryMap,
  usePeopleSummary,
  useReceiptStatus,
  useSummary,
  useTransactionList,
  useUnreadCount,
  useUpcomingRecurring,
  type Category,
  type RecurringRule,
  type Transaction,
} from '@/api';
import { BudgetSnapshot, UpcomingCard } from '@/components/dashboard';
import { QueryState } from '@/components/data/QueryState';
import {
  BalanceCard,
  HOME_HEADER_OVERLAP,
  HomeHeader,
  PeopleOwedCard,
  QuickActions,
  QuickAddBar,
  SavingsCard,
  SpendingOverview,
  SpendingSlab,
  type QuickActionKey,
} from '@/components/home';
import { TransactionRow } from '@/components/transactions';
import { Card, Divider, Rise, Screen, SectionHeader, Skeleton, SkeletonRow } from '@/components/ui';
import { DateRangeSheet } from '@/screens/sheets/DateRangeSheet';
import { useAuthStore } from '@/store/authStore';
import { useUiStore } from '@/store/uiStore';
import { categoryColor, useTheme, withAlpha } from '@/theme';
import { NegativeBalanceCard } from '@/components/accounts/NegativeBalanceCard';
import type { CategorySlice, PeriodSummary } from '@/types/models';
import { toBreakdown } from '@/utils/breakdown';
import { monthLabel } from '@/utils/date';
import {
  dayFromKey,
  daysLeftInMonth,
  periodRange,
  spendingHeadline,
  type PeriodSelection,
} from '@/utils/period';

/** Enough rows to show the shape of the period without turning Home into a ledger. */
const RECENT_COUNT = 5;

/** Lines a divider up with the row text rather than its icon tile. */
const DIVIDER_INSET = 44 + 12;

/**
 * Home: the dashboard.
 *
 * The top of the screen answers the question people open a money app to ask —
 * how much has gone out — in one large figure, with the month's budget under it.
 * Then the four things they came to do, then what just happened. Everything
 * below that is the fuller picture, in the order it is usually wanted: what you
 * have, what you kept, what you promised yourself, who owes whom, where it went,
 * what is coming.
 *
 * Nothing here is invented. Every figure comes from the server's own aggregation
 * over the selected period, which is why changing the period re-queries rather
 * than re-filters: a "last month" view assembled from whichever transactions
 * happened to be loaded would be a picture of the scroll position.
 */
export function HomeScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const tabBarHeight = useSafeBottomTabBarHeight();

  const user = useAuthStore((state) => state.user);
  const openAddSheet = useUiStore((state) => state.openAddSheet);
  const showToast = useUiStore((state) => state.showToast);

  /**
   * The period someone picked from the sheet. Null until they do: Home then
   * chooses for them — today's spending once anything has gone out today, the
   * month on a day nothing has, since "₹0 spent today" answers nothing.
   */
  const [chosen, setChosen] = useState<PeriodSelection | null>(null);
  const [rangeOpen, setRangeOpen] = useState(false);
  const [rangeSession, setRangeSession] = useState(0);

  // Today and this month are always fetched: one decides the automatic period,
  // and each is the other's small second line under the figure.
  const todayRange = useMemo(() => periodRange('today'), []);
  const monthRange = useMemo(() => periodRange('month'), []);
  const todayQuery = useSummary({ from: todayRange.from, to: todayRange.to });
  const monthQuery = useSummary({ from: monthRange.from, to: monthRange.to });
  const todaySpent = todayQuery.data?.expense ?? 0;
  const autoPeriod = todaySpent > 0 ? 'today' : 'month';
  // Held on the skeleton until today's total is known, so the figure does not
  // land on the month and then jump to today a moment later.
  const deciding = chosen === null && todayQuery.isLoading;

  const selection = useMemo<PeriodSelection>(
    () => chosen ?? { period: autoPeriod },
    [chosen, autoPeriod],
  );

  const range = useMemo(() => periodRange(selection), [selection]);
  const headline = useMemo(() => spendingHeadline(selection), [selection]);

  const accountsQuery = useAccounts();
  const summaryQuery = useSummary({ from: range.from, to: range.to });
  const previousQuery = useSummary({
    from: range.previousFrom,
    to: range.previousTo,
  });
  const budgetsQuery = useBudgets(range.monthKey);
  const upcomingQuery = useUpcomingRecurring(14, 3);
  // A day is too narrow a window for "Recent": one coffee would be the whole
  // list. On Today the list keeps the month's latest rows instead.
  const recentRange = selection.period === 'today' ? monthRange : range;
  const recentQuery = useTransactionList({
    limit: RECENT_COUNT,
    from: recentRange.from,
    to: recentRange.to,
  });
  const categories = useCategoryMap();
  const unreadQuery = useUnreadCount();
  const peopleSummaryQuery = usePeopleSummary();
  const receiptStatus = useReceiptStatus();

  // Memoised rather than defaulted inline: a fresh `[]` on every render would
  // invalidate every `useMemo` below it, which is most of this screen.
  const accounts = useMemo(() => accountsQuery.data ?? [], [accountsQuery.data]);
  const summary = summaryQuery.data;
  const previous = previousQuery.data;

  /**
   * Only active accounts count toward the headline balance. An archived card is
   * still in the data so its history resolves, but adding a closed account's last
   * balance to "what you have" would be wrong.
   */
  const currentBalance = accounts.reduce((total, account) => total + account.balance, 0);

  const periodSummary: PeriodSummary | null = summary
    ? {
        from: range.from,
        to: range.to,
        label: range.label,
        income: summary.income,
        spent: summary.expense,
        saved: summary.net,
        transferred: summary.transferred,
        previousIncome: previous?.income ?? 0,
        previousSpent: previous?.expense ?? 0,
        currentBalance,
      }
    : null;

  const breakdown: CategorySlice[] = useMemo(() => {
    if (!summary) return [];

    return toBreakdown(
      summary.expense,
      summary.byCategory.map((entry) => {
        const category: Category | undefined = categories.get(entry.categoryId);
        return {
          key: entry.categoryId,
          label: category?.name ?? 'Uncategorised',
          color: categoryColor(category?.color ?? 'other', theme.mode),
          amount: entry.amount,
          group: category?.group,
          icon: category?.icon,
        };
      }),
      { othersColor: categoryColor('other', theme.mode) },
    );
  }, [summary, categories, theme.mode]);

  const accountMap = useMemo(
    () => new Map(accounts.map((account) => [account.id, account])),
    [accounts],
  );

  const refreshing =
    summaryQuery.isRefetching ||
    accountsQuery.isRefetching ||
    recentQuery.isRefetching ||
    peopleSummaryQuery.isRefetching;

  const refresh = useCallback(() => {
    void todayQuery.refetch();
    void monthQuery.refetch();
    void summaryQuery.refetch();
    void previousQuery.refetch();
    void accountsQuery.refetch();
    void recentQuery.refetch();
    void budgetsQuery.refetch();
    void upcomingQuery.refetch();
    void peopleSummaryQuery.refetch();
  }, [
    todayQuery,
    monthQuery,
    summaryQuery,
    previousQuery,
    accountsQuery,
    recentQuery,
    budgetsQuery,
    upcomingQuery,
    peopleSummaryQuery,
  ]);

  /** Every shortcut opens something the app already does — no parallel flows. */
  function handleQuickAction(key: QuickActionKey) {
    switch (key) {
      case 'add':
        openAddSheet('expense');
        return;
      case 'scan':
        // Receipts need somewhere to be stored. When the server has no storage
        // configured the scanner cannot work, and saying so beats opening a
        // camera whose photo will fail to upload.
        if (receiptStatus.data && !receiptStatus.data.storage) {
          showToast({
            message: 'Bill scanning is not set up',
            detail: 'Receipt storage has not been configured on the server.',
            tone: 'neutral',
          });
          return;
        }
        openAddSheet('expense', undefined, 'receipt');
        return;
      case 'split':
        navigation.navigate('People');
        return;
      case 'budgets':
        navigation.navigate('Tabs', { screen: 'Budgets' });
        return;
    }
  }

  function openTransaction(transaction: Transaction) {
    navigation.navigate('TransactionDetail', { id: transaction.id });
  }

  function openRecurring(rule: RecurringRule) {
    navigation.navigate('RecurringForm', { id: rule.id });
  }

  function openRangeSheet() {
    setRangeSession((current) => current + 1);
    setRangeOpen(true);
  }

  function openBudgets() {
    navigation.navigate('Tabs', { screen: 'Budgets' });
  }

  const firstName = user?.name.trim().split(/\s+/)[0] ?? 'there';
  const initials = (user?.name ?? '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  // The headline blocks share one loading and one error state: showing a real
  // balance above a broken summary would be more confusing than waiting.
  const headlineError = summaryQuery.error ?? accountsQuery.error;

  const budgetMonthLabel = monthLabel(dayFromKey(`${range.monthKey}-01`));
  const budgetMonthName = budgetMonthLabel.split(' ')[0] ?? budgetMonthLabel;
  // The budget is always a month's. When the period on screen is not that
  // month, the caption has to name which month the bar belongs to.
  // Today always sits inside the current month, so its budget is "this month's".
  const periodIsMonth =
    selection.period === 'month' || selection.period === 'last' || selection.period === 'today';
  const overallBudget = budgetsQuery.data?.overall ?? null;

  // The quieter figure under the big one: the month while the headline is a
  // day or a week, and today while it is the month — but only when today has
  // something in it.
  const slabContext =
    (selection.period === 'today' || selection.period === 'week') && monthQuery.data
      ? { amount: monthQuery.data.expense, label: 'this month' }
      : selection.period === 'month' && todaySpent > 0
        ? { amount: todaySpent, label: 'today' }
        : null;

  return (
    <>
      <Screen
        testID="home-screen"
        padded={false}
        topInset={false}
        bottomInset={tabBarHeight + theme.spacing.lg}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={theme.colors.textTertiary}
            colors={[theme.colors.brand]}
            progressBackgroundColor={theme.colors.surface}
          />
        }
      >
        <HomeHeader
          topInset={insets.top}
          firstName={firstName}
          initials={initials || 'P'}
          unreadCount={unreadQuery.data ?? 0}
          onProfilePress={() => navigation.navigate('Settings')}
          onNotificationsPress={() => navigation.navigate('Notifications')}
          onSearchPress={() => navigation.navigate('Tabs', { screen: 'Transactions' })}
        >
          <QueryState
            isLoading={
              deciding || (!periodSummary && (summaryQuery.isLoading || accountsQuery.isLoading))
            }
            error={headlineError}
            onRetry={refresh}
            fill={false}
            loadingFallback={<SlabSkeleton />}
          >
            {periodSummary ? (
              <SpendingSlab
                spent={periodSummary.spent}
                previousSpent={periodSummary.previousSpent}
                headline={headline.headline}
                comparisonLabel={headline.comparison}
                context={slabContext}
                onPeriodPress={openRangeSheet}
                budget={overallBudget}
                budgetMonth={periodIsMonth ? undefined : budgetMonthName}
                daysLeft={daysLeftInMonth(range.monthKey)}
                onBudgetPress={openBudgets}
              />
            ) : null}
          </QueryState>
        </HomeHeader>

        <View style={{ paddingHorizontal: theme.layout.screenGutter }}>
          <Rise order={1} style={{ marginTop: -HOME_HEADER_OVERLAP, marginHorizontal: -8 }}>
            <QuickActions onAction={handleQuickAction} />
          </Rise>

          <Rise order={3} style={{ marginTop: theme.spacing.xl }}>
            <QuickAddBar />
          </Rise>

          {/* Only while Cash or a bank account is below zero. */}
          <View style={{ marginTop: theme.spacing.xl }}>
            <NegativeBalanceCard />
          </View>

          <Rise order={4} style={{ marginTop: theme.spacing.xxl }}>
            <SectionHeader
              title="Recent"
              actionLabel="See all"
              onActionPress={() => navigation.navigate('Tabs', { screen: 'Transactions' })}
            />

            <Card padding={0} radius="xl">
              <View
                style={{
                  paddingHorizontal: theme.spacing.lg,
                  paddingVertical: theme.spacing.xs,
                }}
              >
                <QueryState
                  isLoading={recentQuery.isLoading}
                  error={recentQuery.error}
                  isEmpty={recentQuery.transactions.length === 0}
                  onRetry={() => void recentQuery.refetch()}
                  fill={false}
                  loadingFallback={
                    <View>
                      <SkeletonRow />
                      <SkeletonRow />
                      <SkeletonRow />
                    </View>
                  }
                  empty={{
                    icon: 'inbox',
                    title: 'Nothing this period',
                    description: 'Expenses you add will show up here.',
                    action: {
                      label: 'Add expense',
                      icon: 'plus',
                      onPress: () => openAddSheet('expense'),
                    },
                  }}
                >
                  {recentQuery.transactions.map((transaction, index) => (
                    <Fragment key={`home-tx-${transaction.id || index}-${index}`}>
                      {index > 0 ? <Divider inset={DIVIDER_INSET} /> : null}
                      <TransactionRow
                        transaction={transaction}
                        category={
                          transaction.categoryId
                            ? categories.get(transaction.categoryId)
                            : undefined
                        }
                        account={accountMap.get(transaction.accountId)}
                        destinationAccount={
                          transaction.destinationAccountId
                            ? accountMap.get(transaction.destinationAccountId)
                            : undefined
                        }
                        onPress={openTransaction}
                      />
                    </Fragment>
                  ))}
                </QueryState>
              </View>
            </Card>
          </Rise>

          {periodSummary ? (
            <Rise order={5} style={{ marginTop: theme.spacing.xxl }}>
              <SectionHeader
                title="Balance"
                actionLabel="Accounts"
                onActionPress={() => navigation.navigate('Accounts')}
              />
              {/* No period control of its own: the spending card's headline owns
                the period for the whole screen, and this card follows it. */}
              <BalanceCard
                summary={periodSummary}
                accountCount={accounts.length}
                onAccountsPress={() => navigation.navigate('Accounts')}
              />

              <View style={{ marginTop: theme.spacing.md }}>
                <SavingsCard
                  summary={periodSummary}
                  onPress={() => navigation.navigate('Tabs', { screen: 'Transactions' })}
                />
              </View>
            </Rise>
          ) : null}

          <Rise order={6} style={{ marginTop: theme.spacing.xxl }}>
            <QueryState
              isLoading={budgetsQuery.isLoading}
              error={budgetsQuery.error}
              onRetry={() => void budgetsQuery.refetch()}
              fill={false}
              loadingFallback={<Skeleton height={180} radius={theme.radius.xl} />}
            >
              {budgetsQuery.data ? (
                <BudgetSnapshot
                  summary={budgetsQuery.data}
                  monthLabel={budgetMonthLabel}
                  onSeeAll={openBudgets}
                  onCreate={openBudgets}
                />
              ) : null}
            </QueryState>
          </Rise>

          {peopleSummaryQuery.data &&
          (peopleSummaryQuery.data.totalOwedToMe > 0 || peopleSummaryQuery.data.totalIOwe > 0) ? (
            <View style={{ marginTop: theme.spacing.xxl }}>
              <PeopleOwedCard
                summary={peopleSummaryQuery.data}
                onPress={() => navigation.navigate('People')}
              />
            </View>
          ) : null}

          {periodSummary ? (
            <View style={{ marginTop: theme.spacing.xxl }}>
              <SpendingOverview
                spent={periodSummary.spent}
                breakdown={breakdown}
                previousSpent={periodSummary.previousSpent}
                periodLabel={range.label}
                onPeriodPress={openRangeSheet}
                onSeeAll={() => navigation.navigate('Tabs', { screen: 'Transactions' })}
                // Activity, already narrowed to this category over Home's period.
                // "Others" is several categories folded together, so it opens the
                // period alone.
                onCategoryPress={(key) =>
                  navigation.navigate('Tabs', {
                    screen: 'Transactions',
                    params: {
                      categoryId: categories.has(key) ? key : undefined,
                      period: selection,
                      requestId: Date.now(),
                    },
                  })
                }
              />
            </View>
          ) : null}

          {upcomingQuery.data && upcomingQuery.data.length > 0 ? (
            <View style={{ marginTop: theme.spacing.xxl }}>
              <UpcomingCard
                rules={upcomingQuery.data}
                onSeeAll={() => navigation.navigate('Recurring')}
                onPress={openRecurring}
              />
            </View>
          ) : null}
        </View>
      </Screen>

      <DateRangeSheet
        key={`home-range-sheet-${rangeSession}`}
        visible={rangeOpen}
        value={selection}
        onClose={() => setRangeOpen(false)}
        onApply={(next) => {
          setChosen(next);
          setRangeOpen(false);
        }}
      />
    </>
  );
}

/** Placeholder shapes for the figure while the summary loads, in the slab's own tone. */
function SlabSkeleton() {
  const theme = useTheme();
  const tone = withAlpha(theme.colors.textOnAccent, 0.14);
  return (
    <View accessibilityLabel="Loading this month's spending" style={{ gap: 14 }}>
      <View
        style={{
          width: 150,
          height: 34,
          borderRadius: 17,
          backgroundColor: tone,
        }}
      />
      <View
        style={{
          width: 220,
          height: 60,
          borderRadius: 16,
          backgroundColor: tone,
        }}
      />
      <View
        style={{
          width: 180,
          height: 30,
          borderRadius: 15,
          backgroundColor: tone,
        }}
      />
      <View
        style={{
          height: 8,
          borderRadius: 4,
          marginTop: 30,
          backgroundColor: tone,
        }}
      />
    </View>
  );
}
