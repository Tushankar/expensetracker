import type { MainTabParamList } from '@/navigation/types';
import { useSafeBottomTabBarHeight } from '@/navigation/useSafeTabBarHeight';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, SectionList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  useAccountMap,
  useCategoryMap,
  useDailySpend,
  useParseSearchQuery,
  useSummary,
  useTransactionList,
  type SearchProposalResult,
  type Transaction,
  type TransactionFilters,
} from '@/api';
import { ActivitySummaryCard } from '@/components/activity/ActivitySummaryCard';
import { QueryState } from '@/components/data/QueryState';
import {
  TransactionCalendar,
  TransactionListItem,
  TransactionSectionHeader,
  buildTransactionSections,
} from '@/components/transactions';
import {
  Badge,
  Button,
  Card,
  ChipRow,
  IconButton,
  Input,
  PageHeader,
  PillButton,
  Screen,
  Skeleton,
  SkeletonRow,
  Text,
} from '@/components/ui';
import { formatINR } from '@/utils/currency';
import { DateRangeSheet } from '@/screens/sheets/DateRangeSheet';
import { FiltersSheet } from '@/screens/sheets/FiltersSheet';
import { useUiStore } from '@/store/uiStore';
import { useTheme } from '@/theme';
import type { PeriodSummary } from '@/types/models';
import { dayKeyOf, periodRange, type PeriodSelection } from '@/utils/period';

type Kind = 'all' | 'expense' | 'income' | 'transfer';

const KINDS: readonly { value: Kind; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'expense', label: 'Expenses' },
  { value: 'income', label: 'Income' },
  { value: 'transfer', label: 'Transfers' },
];

/**
 * How long the app waits after the last keystroke before searching.
 *
 * Fast enough to feel live, slow enough that typing "restaurant" is one request
 * and not ten. React Query aborts the superseded ones either way, but the server
 * should not have to run nine queries nobody will read.
 */
const SEARCH_DEBOUNCE_MS = 300;

const EMPTY_FILTERS: TransactionFilters = {};

/**
 * Activity: every transaction, grouped by day, with search, filters and paging.
 *
 * The filters live in the query rather than in a `.filter()` over loaded rows.
 * Filtering client-side would only ever search the pages that happen to be in
 * memory, so "show me everything over ₹5,000" would quietly mean "…in the last 25
 * transactions", which is the kind of wrong that looks right.
 *
 * The list is virtualised. A year of spending is a few thousand rows, and mounting
 * all of them to show twelve is how a list that felt fine in testing becomes a
 * scroll that drops frames on the phones this app is actually for.
 */
export function TransactionsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const tabBarHeight = useSafeBottomTabBarHeight();

  const openAddSheet = useUiStore((state) => state.openAddSheet);

  const [kind, setKind] = useState<Kind>('all');
  const [selection, setSelection] = useState<PeriodSelection>({ period: 'month' });
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const [day, setDay] = useState(() => new Date());
  const [calendarMonth, setCalendarMonth] = useState(() => new Date());
  const [rangeOpen, setRangeOpen] = useState(false);
  const [rangeSession, setRangeSession] = useState(0);
  const [searching, setSearching] = useState(false);
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [filters, setFilters] = useState<TransactionFilters>(EMPTY_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filtersSession, setFiltersSession] = useState(0);

  // Kept with the query it answers, so a proposal disappears the moment the search
  // text moves on rather than waiting for an effect to clear it.
  const [proposalState, setProposalState] = useState<{
    query: string;
    result: SearchProposalResult;
  } | null>(null);
  const nlProposal =
    proposalState && proposalState.query === debounced ? proposalState.result : null;
  const { mutate: parseSearch } = useParseSearchQuery();

  /**
   * A filter handed over by another screen — a category tapped on a chart.
   *
   * Applied onto this screen's own state, during render, the first time each
   * request is seen: the category becomes the same removable chip the filter
   * sheet would have set, and the period the same selection the range sheet
   * would have, so there is one way this list is filtered, not two. Anything
   * else that was set is cleared first — arriving from "Food in September" and
   * finding it also narrowed by an old search would show the wrong rows.
   */
  const route = useRoute<RouteProp<MainTabParamList, 'Transactions'>>();
  const incoming = route.params;
  const [appliedRequest, setAppliedRequest] = useState<number | undefined>(undefined);
  if (incoming && incoming.requestId !== appliedRequest) {
    setAppliedRequest(incoming.requestId);
    setKind('all');
    setSearch('');
    setDebounced('');
    setSearching(false);
    setView('list');
    setFilters(incoming.categoryId ? { categoryId: incoming.categoryId } : EMPTY_FILTERS);
    if (incoming.period) setSelection(incoming.period);
  }

  function openFilters() {
    setFiltersSession((current) => current + 1);
    setFiltersOpen(true);
  }

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  // Natural language query interpretation
  useEffect(() => {
    if (debounced.length <= 3) return;
    const query = debounced;
    parseSearch(query, {
      onSuccess(data) {
        if (data && (data.requiresConfirmation || data.confidence === 'high')) {
          setProposalState({ query, result: data });
        } else {
          setProposalState(null);
        }
      },
      onError() {
        setProposalState(null);
      },
    });
  }, [debounced, parseSearch]);

  function applyProposal() {
    if (!nlProposal) return;
    setFilters((prev) => ({
      ...prev,
      ...nlProposal.filters,
    }));
    if (nlProposal.filters.type) {
      setKind(nlProposal.filters.type);
    }
    setProposalState(null);
  }

  const range = useMemo(() => periodRange(selection), [selection]);

  const calendarRange = useMemo(() => {
    const from = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1, 0, 0, 0, 0);
    const to = new Date(
      calendarMonth.getFullYear(),
      calendarMonth.getMonth() + 1,
      0,
      23,
      59,
      59,
      999,
    );
    return { from: from.toISOString(), to: to.toISOString() };
  }, [calendarMonth]);

  const dayRange = useMemo(() => {
    const from = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, 0, 0, 0);
    const to = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 59, 999);
    return { from: from.toISOString(), to: to.toISOString() };
  }, [day]);

  const query: TransactionFilters = useMemo(
    () => ({
      ...(kind === 'all' ? {} : { type: kind }),
      ...(debounced ? { q: debounced } : {}),
      ...(filters.merchant ? { merchant: filters.merchant } : {}),
      ...(filters.accountId ? { accountId: filters.accountId } : {}),
      ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
      ...(filters.paymentMethod ? { paymentMethod: filters.paymentMethod } : {}),
      ...(filters.minAmount !== undefined ? { minAmount: filters.minAmount } : {}),
      ...(filters.maxAmount !== undefined ? { maxAmount: filters.maxAmount } : {}),
      // A search deliberately ignores the period: someone looking for "Swiggy"
      // wants it wherever it happened, not only inside whatever month the chip
      // happens to be showing.
      ...(debounced ? {} : view === 'calendar' ? dayRange : { from: range.from, to: range.to }),
      sort: filters.sort ?? '-date',
    }),
    [kind, debounced, filters, range, view, dayRange],
  );

  const list = useTransactionList(query);
  const dailyQuery = useDailySpend(calendarRange);
  // The summary card's strip covers the selected period, which is not always the
  // calendar's month.
  const periodDailyQuery = useDailySpend({ from: range.from, to: range.to });
  const summaryQuery = useSummary({ from: range.from, to: range.to });
  const previousQuery = useSummary({ from: range.previousFrom, to: range.previousTo });
  const categories = useCategoryMap();
  const accounts = useAccountMap();

  const summary = summaryQuery.data;
  const periodSummary: PeriodSummary | null = summary
    ? {
        from: range.from,
        to: range.to,
        label: range.label,
        income: summary.income,
        spent: summary.expense,
        saved: summary.net,
        transferred: summary.transferred,
        previousIncome: previousQuery.data?.income ?? 0,
        previousSpent: previousQuery.data?.expense ?? 0,
        currentBalance: 0,
      }
    : null;

  const activeFilterCount =
    (filters.merchant ? 1 : 0) +
    (filters.accountId ? 1 : 0) +
    (filters.categoryId ? 1 : 0) +
    (filters.paymentMethod ? 1 : 0) +
    (filters.minAmount !== undefined || filters.maxAmount !== undefined ? 1 : 0) +
    (filters.sort && filters.sort !== '-date' ? 1 : 0);

  const filtered = Boolean(debounced) || activeFilterCount > 0 || kind !== 'all';

  const activeChips = useMemo(() => {
    const chips: { id: string; label: string; onRemove: () => void }[] = [];

    if (debounced) {
      chips.push({
        id: 'search',
        label: `"${debounced}"`,
        onRemove: () => {
          setSearch('');
          setDebounced('');
        },
      });
    }

    if (kind !== 'all') {
      chips.push({
        id: 'kind',
        label: `Type: ${kind.charAt(0).toUpperCase() + kind.slice(1)}`,
        onRemove: () => setKind('all'),
      });
    }

    if (filters.merchant) {
      chips.push({
        id: 'merchant',
        label: `Merchant: ${filters.merchant}`,
        onRemove: () => setFilters((f) => ({ ...f, merchant: undefined })),
      });
    }

    if (filters.accountId) {
      const acc = accounts.get(filters.accountId);
      chips.push({
        id: 'account',
        label: acc?.name ?? 'Account',
        onRemove: () => setFilters((f) => ({ ...f, accountId: undefined })),
      });
    }

    if (filters.categoryId) {
      const cat = categories.get(filters.categoryId);
      chips.push({
        id: 'category',
        label: cat?.name ?? 'Category',
        onRemove: () => setFilters((f) => ({ ...f, categoryId: undefined })),
      });
    }

    if (filters.paymentMethod) {
      chips.push({
        id: 'method',
        label: filters.paymentMethod.replace('_', ' ').toUpperCase(),
        onRemove: () => setFilters((f) => ({ ...f, paymentMethod: undefined })),
      });
    }

    if (filters.minAmount !== undefined && filters.maxAmount !== undefined) {
      chips.push({
        id: 'amount',
        label: `${formatINR(filters.minAmount)} – ${formatINR(filters.maxAmount)}`,
        onRemove: () => setFilters((f) => ({ ...f, minAmount: undefined, maxAmount: undefined })),
      });
    } else if (filters.minAmount !== undefined) {
      chips.push({
        id: 'minAmount',
        label: `> ${formatINR(filters.minAmount)}`,
        onRemove: () => setFilters((f) => ({ ...f, minAmount: undefined })),
      });
    } else if (filters.maxAmount !== undefined) {
      chips.push({
        id: 'maxAmount',
        label: `< ${formatINR(filters.maxAmount)}`,
        onRemove: () => setFilters((f) => ({ ...f, maxAmount: undefined })),
      });
    }

    return chips;
  }, [debounced, kind, filters, accounts, categories]);

  const refresh = useCallback(() => {
    void list.refetch();
    void summaryQuery.refetch();
    void previousQuery.refetch();
    void dailyQuery.refetch();
    void periodDailyQuery.refetch();
  }, [list, summaryQuery, previousQuery, dailyQuery, periodDailyQuery]);

  function openRangeSheet() {
    setRangeSession((current) => current + 1);
    setRangeOpen(true);
  }

  const selectedDayKey = dayKeyOf(day);
  const selectedDay = (dailyQuery.data ?? []).find((entry) => entry.date === selectedDayKey);

  // Stable, so the memoised rows do not all re-render when anything else on this
  // screen changes — which is the entire point of memoising them.
  const openTransaction = useCallback(
    (transaction: Transaction) => {
      navigation.navigate('TransactionDetail', { id: transaction.id });
    },
    [navigation],
  );

  const clearEverything = useCallback(() => {
    setKind('all');
    setSearch('');
    setDebounced('');
    setFilters(EMPTY_FILTERS);
    setSearching(false);
    setSelection({ period: 'month' });
  }, []);

  const sections = useMemo(() => buildTransactionSections(list.transactions), [list.transactions]);

  const { fetchNextPage, hasNextPage, isFetchingNextPage } = list;

  /**
   * Fetches the next page as the end comes into view.
   *
   * Guarded on `hasNextPage` and on a fetch not already being in flight, because
   * `onEndReached` fires again on every layout pass while the threshold is
   * crossed — without the guard a fast scroll to the bottom asks for page two
   * four times.
   */
  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  const header = (
    <View>
      <PageHeader
        title="Activity"
        // A count, once there is one. The standing line is for a genuinely
        // empty ledger only — showing "Track your spending, in one place" over
        // a search that found nothing reads as if the app forgot what it was
        // doing, and it is the one subtitle long enough to wrap into the
        // buttons beside it.
        subtitle={
          list.total > 0
            ? `${list.total} ${list.total === 1 ? 'transaction' : 'transactions'}`
            : filtered
              ? 'No matches'
              : 'Track your spending, in one place'
        }
        action={
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            <IconButton
              name={view === 'calendar' ? 'list' : 'calendar'}
              accessibilityLabel={view === 'calendar' ? 'Show the list' : 'Show the calendar'}
              accessibilityHint={
                view === 'calendar'
                  ? 'Goes back to every transaction in the period'
                  : 'Browses transactions a day at a time'
              }
              variant="surface"
              onPress={() => {
                setView((current) => (current === 'list' ? 'calendar' : 'list'));
                setSearching(false);
                setSearch('');
                setDebounced('');
              }}
            />
            <IconButton
              name={searching ? 'close' : 'search'}
              accessibilityLabel={searching ? 'Close search' : 'Search transactions'}
              variant="surface"
              onPress={() => {
                setSearching((current) => !current);
                if (searching) {
                  setSearch('');
                  setDebounced('');
                }
              }}
            />
            <View>
              <IconButton
                name="filter"
                accessibilityLabel={
                  activeFilterCount > 0
                    ? `Filters, ${activeFilterCount} active`
                    : 'Filter transactions'
                }
                variant="surface"
                onPress={openFilters}
              />
              {activeFilterCount > 0 ? (
                <View
                  style={{
                    pointerEvents: 'none',
                    position: 'absolute',
                    top: 6,
                    right: 6,
                    width: 10,
                    height: 10,
                    borderRadius: 5,
                    backgroundColor: theme.colors.brand,
                    borderWidth: 2,
                    borderColor: theme.colors.surface,
                  }}
                />
              ) : null}
            </View>
          </View>
        }
      />

      {searching ? (
        <Input
          placeholder="Search merchant or note"
          value={search}
          onChangeText={setSearch}
          leftIcon="search"
          autoFocus
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          clearButtonMode="while-editing"
          containerStyle={{ marginBottom: theme.spacing.lg }}
        />
      ) : null}

      {/* Type chips get the row to themselves. The period control lives on the
          summary card below, where the figures it changes are. */}
      {view === 'calendar' ? null : (
        <ChipRow
          options={KINDS}
          value={kind}
          onChange={setKind}
          size="sm"
          accessibilityLabel="Filter by type"
          style={{ marginBottom: theme.spacing.md }}
        />
      )}

      {/* Active Filter Chips */}
      {activeChips.length > 0 ? (
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: theme.spacing.xs,
            marginBottom: theme.spacing.md,
          }}
        >
          {activeChips.map((chip) => (
            <Pressable
              key={chip.id}
              onPress={chip.onRemove}
              accessibilityRole="button"
              accessibilityLabel={`Remove filter ${chip.label}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: theme.colors.surfaceMuted,
                paddingHorizontal: theme.spacing.sm,
                paddingVertical: 5,
                borderRadius: theme.radius.pill,
              }}
            >
              <Text variant="caption" tone="primary">
                {chip.label}
              </Text>
              <Text variant="caption" tone="tertiary" style={{ fontWeight: '700' }}>
                ✕
              </Text>
            </Pressable>
          ))}
          <Pressable
            onPress={clearEverything}
            accessibilityRole="button"
            accessibilityLabel="Clear all filters"
            style={{ paddingHorizontal: theme.spacing.sm, paddingVertical: 5 }}
          >
            <Text variant="caption" tone="brand" style={{ fontWeight: '600' }}>
              Clear all
            </Text>
          </Pressable>
        </View>
      ) : null}

      {/* Ambiguous Natural Language Confirmation (Section 15) */}
      {nlProposal && nlProposal.requiresConfirmation ? (
        <Card
          radius="lg"
          padding="md"
          style={{
            marginBottom: theme.spacing.md,
            backgroundColor: theme.colors.surfaceMuted,
            borderWidth: 1,
            borderColor: theme.colors.border,
          }}
        >
          <Text variant="caption" tone="secondary">
            You searched &ldquo;{debounced}&rdquo;. Paisa understood:
          </Text>
          <Text variant="labelSm" style={{ marginTop: 2, marginBottom: theme.spacing.sm }}>
            {nlProposal.displaySummary}
          </Text>
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            <Button label="Show results" size="sm" variant="primary" onPress={applyProposal} />
            <Button
              label="Dismiss"
              size="sm"
              variant="secondary"
              onPress={() => setProposalState(null)}
            />
          </View>
        </Card>
      ) : null}

      {/* Filtered Result Summary (Section 32) */}
      {filtered && list.summary && list.summary.count > 0 ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingVertical: theme.spacing.xs,
            marginBottom: theme.spacing.sm,
          }}
        >
          <Text variant="caption" tone="secondary">
            {list.summary.count} {list.summary.count === 1 ? 'transaction' : 'transactions'}
          </Text>
          {list.summary.totalExpense > 0 ? (
            <Text variant="labelSm" tone="primary">
              {formatINR(list.summary.totalExpense)} spent
            </Text>
          ) : null}
        </View>
      ) : null}

      {/* The day headings below are sticky and carry their own top padding, so
          this block stops short of a full gap — `xxl` here stacked on the
          heading's `xl` left 44dp of empty canvas between the card and the
          first row. */}
      {view === 'calendar' ? (
        <View style={{ marginBottom: theme.spacing.xs }}>
          <TransactionCalendar
            days={dailyQuery.data ?? []}
            selected={day}
            onSelect={setDay}
            onMonthChange={setCalendarMonth}
            selectedCount={selectedDay?.count ?? 0}
            selectedSpend={selectedDay?.expense ?? 0}
          />
        </View>
      ) : debounced ? (
        <View style={{ marginBottom: theme.spacing.xs }}>
          <Badge label={`Searching all time for "${debounced}"`} tone="brand" />
        </View>
      ) : periodSummary ? (
        <View style={{ marginBottom: theme.spacing.xs }}>
          <ActivitySummaryCard
            summary={periodSummary}
            daily={periodDailyQuery.data}
            onPeriodPress={openRangeSheet}
          />
        </View>
      ) : summaryQuery.isLoading ? (
        // Held open while the period totals load. Without it the card — and the
        // period control now on it — pops in after the rows underneath have
        // already settled, and the whole list jumps down.
        //
        // Only while it is *loading*: if the totals fail the list itself is
        // still perfectly usable, and a skeleton that never resolves is a worse
        // answer than no card at all.
        <View style={{ marginBottom: theme.spacing.xs }}>
          <Skeleton height={190} radius={theme.radius.xl} />
        </View>
      ) : (
        // The totals failed, but the period control is the only way to change
        // what the list below is showing — it cannot disappear with the card it
        // normally rides on.
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'flex-end',
            marginBottom: theme.spacing.xs,
          }}
        >
          <PillButton
            label={range.label}
            leftIcon="calendar"
            rightIcon="chevronDown"
            accessibilityLabel={`Period, ${range.label}`}
            accessibilityHint="Changes the period shown"
            onPress={openRangeSheet}
          />
        </View>
      )}
    </View>
  );

  const footer =
    list.transactions.length === 0 ? undefined : hasNextPage ? (
      <View style={{ paddingVertical: theme.spacing.xl, alignItems: 'center' }}>
        <ActivityIndicator size="small" color={theme.colors.textTertiary} />
      </View>
    ) : (
      <Text
        variant="caption"
        tone="tertiary"
        align="center"
        style={{ paddingVertical: theme.spacing.xl }}
      >
        That is everything.
      </Text>
    );

  return (
    <>
      {/* The gutter and the status-bar room live on the list's content rather
          than the screen, so the green header can run to the screen's edges. */}
      <Screen
        scroll={false}
        padded={false}
        topInset={false}
        bottomInset={0}
        testID="transactions-screen"
      >
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          renderSectionHeader={({ section }) => (
            <TransactionSectionHeader label={section.label} net={section.net} />
          )}
          renderItem={({ item, index, section }) => (
            <TransactionListItem
              transaction={item}
              category={item.categoryId ? categories.get(item.categoryId) : undefined}
              account={accounts.get(item.accountId)}
              destinationAccount={
                item.destinationAccountId ? accounts.get(item.destinationAccountId) : undefined
              }
              first={index === 0}
              last={index === section.data.length - 1}
              onPress={openTransaction}
            />
          )}
          ListHeaderComponent={header}
          ListFooterComponent={footer}
          ListEmptyComponent={
            <QueryState
              isLoading={list.isLoading}
              error={list.error}
              isEmpty
              onRetry={refresh}
              // Fills the room the header leaves rather than sitting under it
              // with a screen of dead canvas below — `flexGrow` on the content
              // container is what gives it that space to take.
              fill
              loadingFallback={
                <View>
                  {Array.from({ length: 6 }, (_, index) => (
                    <SkeletonRow key={`tx-skeleton-${index}`} />
                  ))}
                </View>
              }
              empty={
                filtered
                  ? {
                      icon: 'search',
                      title: 'Nothing matches',
                      description: debounced
                        ? `No transaction mentions "${debounced}". Check the spelling, or clear the search.`
                        : 'No transactions fit these filters. Try widening them.',
                      action: {
                        label: 'Clear all',
                        onPress: clearEverything,
                        variant: 'secondary',
                      },
                    }
                  : view === 'calendar'
                    ? {
                        icon: 'calendar',
                        title: 'Nothing on this day',
                        description: 'Pick another date, or add something for this one.',
                        action: { label: 'Add expense', onPress: () => openAddSheet('expense') },
                      }
                    : {
                        icon: 'list',
                        title: 'No transactions yet',
                        description:
                          'Record your first expense and it will show up here, grouped by day.',
                        action: { label: 'Add expense', onPress: () => openAddSheet('expense') },
                      }
              }
            >
              {null}
            </QueryState>
          }
          stickySectionHeadersEnabled
          onEndReached={loadMore}
          onEndReachedThreshold={0.6}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            flexGrow: 1,
            paddingTop: insets.top,
            paddingHorizontal: theme.layout.screenGutter,
            paddingBottom: tabBarHeight + theme.spacing.xxxl,
          }}
          // Tuned for rows of a known, uniform-ish height. The defaults render far
          // more off-screen than a ledger needs and make the first paint slower
          // than the data it is waiting on.
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews
          refreshControl={
            <RefreshControl
              refreshing={list.isRefetching && !list.isFetchingNextPage}
              onRefresh={refresh}
              tintColor={theme.colors.textTertiary}
              colors={[theme.colors.brand]}
              progressBackgroundColor={theme.colors.surface}
            />
          }
        />
      </Screen>

      <FiltersSheet
        key={`tx-filters-sheet-${filtersSession}`}
        visible={filtersOpen}
        value={filters}
        onClose={() => setFiltersOpen(false)}
        onApply={(next) => {
          setFilters(next);
          setFiltersOpen(false);
        }}
      />

      <DateRangeSheet
        key={`tx-range-sheet-${rangeSession}`}
        visible={rangeOpen}
        value={selection}
        onClose={() => setRangeOpen(false)}
        onApply={(next) => {
          setSelection(next);
          setRangeOpen(false);
        }}
      />
    </>
  );
}
