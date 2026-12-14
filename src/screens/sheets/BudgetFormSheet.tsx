import { useState } from 'react';
import { Pressable, View } from 'react-native';

import {
  errorMessage,
  isApiError,
  useCategories,
  useCreateBudget,
  useDeleteBudget,
  useNotificationPreferences,
  useUpdateBudget,
  useUpdateNotificationPreferences,
  type BudgetProgress,
  type Category,
} from '@/api';
import { toIconName } from '@/components/icons/registry';
import {
  CategoryTile,
  BottomSheet,
  Button,
  Divider,
  Icon,
  Input,
  Keypad,
  SegmentedControl,
  Text,
  type SegmentOption,
} from '@/components/ui';
import { useUiStore } from '@/store/uiStore';
import { useTheme } from '@/theme';
import {
  RUPEE,
  applyAmountKey,
  formatAmountInput,
  formatINR,
  paiseToRupeeInput,
  rupeesToPaise,
} from '@/utils/currency';
import { showAlert } from '@/utils/alert';
import { errorFeedback, successFeedback, tapFeedback } from '@/utils/haptics';

type Scope = 'overall' | 'category';

const SCOPES: readonly SegmentOption<Scope>[] = [
  { value: 'overall', label: 'Whole month' },
  { value: 'category', label: 'One category' },
];

/** "Swiggy, Zomato, Restaurants & more" — what a whole-group budget counts. */
function groupSample(categories: Category[], group: string): string {
  const names = categories.filter((entry) => entry.group === group).map((entry) => entry.name);
  const shown = names.filter((name) => name !== group).slice(0, 3);
  return names.length > shown.length + 1 ? `${shown.join(', ')} & more` : shown.join(', ');
}

const NO_GROUPS = new Set<string>();

/** The thresholds worth offering. A slider for a number with three useful values is theatre. */
const WARN_OPTIONS = [70, 80, 90] as const;

export type BudgetFormSheetProps = {
  visible: boolean;
  /** Null creates; a budget edits it. */
  budget: BudgetProgress | null;
  /** Hides the "Everything" option when an overall budget already exists. */
  hasOverall: boolean;
  /** Categories that already have a budget, so the picker cannot offer a duplicate. */
  budgetedCategoryIds: Set<string>;
  /** Groups that already have a whole-group budget. */
  budgetedGroups?: Set<string>;
  onClose: () => void;
  initialScope?: Scope;
  initialCategoryId?: string;
  /** Opens on a whole group, e.g. "Food" from a starter suggestion. */
  initialGroup?: string;
  initialAmount?: string;
};

/**
 * Create or edit a budget.
 *
 * Uses the same amount keypad as the transaction sheet, because setting a cap is
 * the same gesture as recording a spend and should not feel like a different app.
 *
 * The scope and the category are fixed once created: moving a budget from Food to
 * Transport is two budgets with two different histories, and a patch that
 * silently rewrote what last month meant would be worse than making it explicit.
 */
export function BudgetFormSheet({
  visible,
  budget,
  hasOverall,
  budgetedCategoryIds,
  budgetedGroups = NO_GROUPS,
  onClose,
  initialScope,
  initialCategoryId,
  initialGroup,
  initialAmount,
}: BudgetFormSheetProps) {
  const theme = useTheme();
  const showToast = useUiStore((state) => state.showToast);
  const editing = budget !== null;

  const [step, setStep] = useState<'form' | 'category'>('form');
  const [scope, setScope] = useState<Scope>(
    budget?.scope ?? initialScope ?? (hasOverall ? 'category' : 'overall'),
  );
  const [categoryId, setCategoryId] = useState<string | undefined>(
    budget?.categoryId ?? initialCategoryId ?? undefined,
  );
  /**
   * A whole group ("Food") rather than one category. Most people mean the group
   * when they say "my food budget": Swiggy, Zomato and Restaurants all count.
   */
  const [group, setGroup] = useState<string | undefined>(initialGroup);
  const [amount, setAmount] = useState(
    budget ? paiseToRupeeInput(budget.amount) : (initialAmount ?? ''),
  );
  const [warnAt, setWarnAt] = useState(budget?.warnAtPercent ?? 80);
  const [error, setError] = useState<string | undefined>();

  const categoriesQuery = useCategories('expense');
  const prefsQuery = useNotificationPreferences();
  const updatePrefs = useUpdateNotificationPreferences();
  const alertsOn = prefsQuery.data?.budgetAlerts ?? true;
  const create = useCreateBudget();
  const update = useUpdateBudget();
  const remove = useDeleteBudget();
  const saving = create.isPending || update.isPending;

  const allCategories = categoriesQuery.data?.categories ?? [];
  // A category that already has a budget would only ever produce a 409.
  const available = allCategories.filter(
    (category) => category.id === categoryId || !budgetedCategoryIds.has(category.id),
  );
  const category = allCategories.find((entry) => entry.id === categoryId);
  // The group's first category anchors a whole-group budget; the server moves the
  // anchor along if that one already has a budget of its own.
  const groupAnchor = group ? allCategories.find((entry) => entry.group === group) : undefined;
  const targetName = group ?? category?.name;

  const paise = rupeesToPaise(amount);

  async function handleSubmit() {
    if (paise <= 0) {
      setError('Enter an amount greater than zero');
      errorFeedback();
      return;
    }
    if (scope === 'category' && !categoryId && !groupAnchor) {
      setError('Pick what this budget is for');
      errorFeedback();
      return;
    }

    try {
      if (editing && budget) {
        await update.mutateAsync({
          id: budget.id,
          patch: { amount: paise, warnAtPercent: warnAt },
        });
      } else {
        await create.mutateAsync(
          scope === 'overall'
            ? { scope: 'overall', amount: paise, warnAtPercent: warnAt }
            : groupAnchor
              ? {
                  scope: 'category',
                  categoryId: groupAnchor.id,
                  includeGroup: true,
                  amount: paise,
                  warnAtPercent: warnAt,
                }
              : {
                  scope: 'category',
                  categoryId: categoryId as string,
                  amount: paise,
                  warnAtPercent: warnAt,
                },
        );
      }
      successFeedback();
      showToast({
        message: editing ? 'Budget updated' : 'Budget set',
        detail: `${scope === 'overall' ? 'All spending' : (budget?.categoryName ?? targetName ?? 'Category')}  ·  ${formatINR(paise)} a month`,
      });
      onClose();
    } catch (cause) {
      errorFeedback();
      setError(
        isApiError(cause) && cause.issues.length > 0
          ? (cause.issues[0]?.message ?? cause.message)
          : errorMessage(cause),
      );
    }
  }

  function confirmDelete() {
    if (!budget) return;
    showAlert(
      'Remove this budget?',
      'Your transactions stay exactly as they are. Only the budget goes.',
      [
        { text: 'Keep it', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () =>
            remove.mutate(budget.id, {
              onSuccess() {
                successFeedback();
                showToast({ message: 'Budget removed', tone: 'neutral' });
                onClose();
              },
              onError(cause) {
                errorFeedback();
                setError(errorMessage(cause));
              },
            }),
        },
      ],
    );
  }

  if (step === 'category') {
    return (
      <BottomSheet
        visible={visible}
        onClose={() => setStep('form')}
        title="Budget for what?"
        maxHeightRatio={0.9}
      >
        <CategoryList
          categories={available}
          allCategories={allCategories}
          budgetedGroups={budgetedGroups}
          selectedId={group ? undefined : categoryId}
          selectedGroup={group}
          onSelectGroup={(picked) => {
            setGroup(picked);
            setCategoryId(undefined);
            setError(undefined);
            setStep('form');
          }}
          onSelect={(picked) => {
            setCategoryId(picked.id);
            setGroup(undefined);
            setError(undefined);
            setStep('form');
          }}
        />
        <View style={{ height: theme.spacing.xl }} />
      </BottomSheet>
    );
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={editing ? 'Edit budget' : 'New budget'}
      subtitle={editing && budget ? `${formatINR(budget.spent)} spent so far` : undefined}
      maxHeightRatio={0.92}
      footer={
        <View style={{ gap: theme.spacing.sm }}>
          {error ? (
            <View
              accessibilityLiveRegion="polite"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: theme.spacing.sm,
                paddingHorizontal: theme.spacing.md,
                paddingVertical: theme.spacing.sm,
                borderRadius: theme.radius.sm,
                backgroundColor: theme.colors.negativeSurface,
              }}
            >
              <Icon name="alertCircle" size={16} color={theme.colors.negative} />
              <Text variant="caption" tone="negative" style={{ flex: 1 }}>
                {error}
              </Text>
            </View>
          ) : null}
          <Button
            label={editing ? 'Save budget' : 'Create budget'}
            onPress={() => void handleSubmit()}
            variant="brand"
            size="lg"
            fullWidth
            loading={saving}
          />
        </View>
      }
    >
      {editing || hasOverall ? null : (
        <SegmentedControl
          options={SCOPES}
          value={scope}
          onChange={(next) => {
            setScope(next);
            setError(undefined);
          }}
          accessibilityLabel="What the budget covers"
        />
      )}

      <View style={{ alignItems: 'center', paddingVertical: theme.spacing.xl }}>
        <Text variant="caption" tone="tertiary" style={{ marginBottom: theme.spacing.xs }}>
          {scope === 'overall' ? 'How much for the whole month?' : 'How much per month?'}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 4 }}>
          <Text variant="h2" tone="tertiary" style={{ marginTop: 6 }} maxFontSizeMultiplier={1.2}>
            {RUPEE}
          </Text>
          <Text
            variant="displayLg"
            tone={amount === '' ? 'tertiary' : 'primary'}
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.15}
            accessibilityLabel={`Budget ${formatAmountInput(amount)} rupees`}
          >
            {formatAmountInput(amount)}
          </Text>
        </View>
        {scope === 'overall' ? (
          <Text variant="caption" tone="tertiary" align="center" style={{ marginTop: theme.spacing.xs }}>
            Every expense this month counts: food, bills, shopping, everything.
          </Text>
        ) : null}
      </View>

      {scope === 'category' && !editing ? (
        <Pressable
          onPress={() => {
            tapFeedback();
            setStep('category');
          }}
          accessibilityRole="button"
          accessibilityLabel={`Budget for, ${targetName ?? 'not chosen'}`}
          accessibilityHint="Opens the category picker"
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: theme.spacing.sm,
            minHeight: 56,
            paddingHorizontal: theme.spacing.md,
            borderRadius: theme.radius.md,
            backgroundColor: pressed ? theme.colors.surfaceStrong : theme.colors.surfaceMuted,
          })}
        >
          <CategoryTile
            icon={toIconName((groupAnchor ?? category)?.icon)}
            hue={(groupAnchor ?? category)?.color}
            size="sm"
          />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text variant="caption" tone="tertiary">
              Budget for
            </Text>
            <Text variant="labelSm" numberOfLines={1}>
              {targetName ?? 'Pick a category'}
            </Text>
            {group ? (
              <Text variant="caption" tone="tertiary" numberOfLines={1}>
                {`Includes ${groupSample(allCategories, group)}`}
              </Text>
            ) : null}
          </View>
          <Icon name="chevronDown" size={14} color={theme.colors.textTertiary} />
        </Pressable>
      ) : null}

      {editing && budget?.categoryName ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: theme.spacing.sm,
            minHeight: 56,
            paddingHorizontal: theme.spacing.md,
            borderRadius: theme.radius.md,
            backgroundColor: theme.colors.surfaceMuted,
          }}
        >
          <CategoryTile
            icon={toIconName(budget.categoryIcon ?? 'circle')}
            hue={budget.categoryColor}
            size="sm"
          />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text variant="labelSm" numberOfLines={1}>
              {budget.categoryName}
            </Text>
            {budget.includeGroup ? (
              <Text variant="caption" tone="tertiary" numberOfLines={1}>
                {`Includes ${groupSample(allCategories, budget.categoryName)}`}
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}

      <Text
        variant="labelSm"
        tone="secondary"
        style={{ marginTop: theme.spacing.xl, marginBottom: theme.spacing.sm }}
      >
        Alert me when I have used
      </Text>
      <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
        {WARN_OPTIONS.map((option) => {
          const active = option === warnAt;
          return (
            <Pressable
              key={option}
              onPress={() => {
                tapFeedback();
                setWarnAt(option);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Warn at ${option} percent`}
              accessibilityState={{ selected: active }}
              style={{
                flex: 1,
                height: 44,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: theme.radius.md,
                backgroundColor: active ? theme.colors.brandSurface : theme.colors.surfaceMuted,
                borderWidth: theme.layout.hairline,
                borderColor: active ? theme.colors.brand : 'transparent',
              }}
            >
              <Text
                variant="labelSm"
                color={active ? theme.colors.brandText : theme.colors.textSecondary}
              >
                {`${option}%`}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text variant="caption" tone="tertiary" style={{ marginTop: 6 }}>
        {paise > 0
          ? `You get a notification when you have spent ${formatINR(Math.round((paise * warnAt) / 100))} of ${formatINR(paise)}, and one more if you go over.`
          : 'You get a notification when you are close, and one more if you go over.'}
      </Text>

      {/* The switch that decides whether any of the above actually arrives. It
          lives in Settings too, but someone setting up an alert should not have
          to go looking for it — or find out a month later that it was off. */}
      <Pressable
        onPress={() => {
          tapFeedback();
          updatePrefs.mutate({ budgetAlerts: !alertsOn });
        }}
        disabled={updatePrefs.isPending}
        accessibilityRole="switch"
        accessibilityState={{ checked: alertsOn, busy: updatePrefs.isPending }}
        accessibilityLabel="Budget notifications"
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.spacing.md,
          minHeight: 52,
          marginTop: theme.spacing.md,
          paddingHorizontal: theme.spacing.md,
          borderRadius: theme.radius.md,
          backgroundColor: pressed ? theme.colors.surfaceStrong : theme.colors.surfaceMuted,
        })}
      >
        <Icon
          name="bellAlert"
          size={17}
          color={alertsOn ? theme.colors.brandText : theme.colors.textTertiary}
        />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="labelSm">Budget notifications</Text>
          <Text variant="caption" tone={alertsOn ? 'tertiary' : 'negative'} numberOfLines={2}>
            {alertsOn ? 'On for all your budgets' : 'Off. You will not get these alerts.'}
          </Text>
        </View>
        <View
          style={{
            width: 44,
            height: 26,
            borderRadius: 13,
            padding: 3,
            justifyContent: 'center',
            alignItems: alertsOn ? 'flex-end' : 'flex-start',
            backgroundColor: alertsOn ? theme.colors.brand : theme.colors.surfaceStrong,
          }}
        >
          <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: '#FFFFFF' }} />
        </View>
      </Pressable>

      <Keypad
        onKey={(key) => {
          setAmount((current) => applyAmountKey(current, key));
          if (error) setError(undefined);
        }}
        onLongBackspace={() => setAmount('')}
        style={{ marginTop: theme.spacing.lg }}
      />

      {editing ? (
        <Button
          label="Remove budget"
          variant="ghost"
          size="md"
          loading={remove.isPending}
          onPress={confirmDelete}
          style={{ alignSelf: 'center', marginTop: theme.spacing.md }}
        />
      ) : null}
    </BottomSheet>
  );
}

function CategoryList({
  categories,
  allCategories,
  budgetedGroups,
  selectedId,
  selectedGroup,
  onSelectGroup,
  onSelect,
}: {
  /** The single categories that can still take a budget. */
  categories: Category[];
  /** Every expense category, for the groups and their samples. */
  allCategories: Category[];
  budgetedGroups: Set<string>;
  selectedId?: string;
  selectedGroup?: string;
  onSelectGroup: (group: string) => void;
  onSelect: (category: Category) => void;
}) {
  const theme = useTheme();
  const [query, setQuery] = useState('');

  const needle = query.trim().toLowerCase();
  const matching = needle
    ? categories.filter(
        (category) =>
          category.name.toLowerCase().includes(needle) ||
          category.group.toLowerCase().includes(needle),
      )
    : categories;

  // Whole groups first: "Food" is what most people mean by a food budget.
  const groups = [...new Set(allCategories.map((category) => category.group))].filter(
    (group) =>
      (!budgetedGroups.has(group) || group === selectedGroup) &&
      (!needle || group.toLowerCase().includes(needle)),
  );

  return (
    <View>
      <Input
        placeholder="Search categories"
        value={query}
        onChangeText={setQuery}
        leftIcon="search"
        autoCorrect={false}
        autoCapitalize="none"
        containerStyle={{ marginBottom: theme.spacing.lg }}
      />

      {groups.length > 0 ? (
        <View style={{ marginBottom: theme.spacing.lg }}>
          <Text
            variant="overline"
            tone="tertiary"
            style={{ marginBottom: 6, paddingHorizontal: theme.spacing.sm }}
          >
            Whole area (recommended)
          </Text>
          {groups.map((group, index) => {
            const first = allCategories.find((category) => category.group === group);
            return (
              <View key={group}>
                {index > 0 ? <Divider inset={36 + theme.spacing.md} /> : null}
                <Pressable
                  onPress={() => {
                    tapFeedback();
                    onSelectGroup(group);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${group}, includes ${groupSample(allCategories, group)}`}
                  accessibilityState={{ selected: group === selectedGroup }}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: theme.spacing.md,
                    minHeight: 56,
                    paddingHorizontal: theme.spacing.sm,
                    borderRadius: theme.radius.md,
                    backgroundColor: pressed ? theme.colors.surfaceMuted : 'transparent',
                  })}
                >
                  <CategoryTile icon={toIconName(first?.icon)} hue={first?.color} size="sm" />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text variant="label" numberOfLines={1}>
                      {group}
                    </Text>
                    <Text variant="caption" tone="tertiary" numberOfLines={1}>
                      {groupSample(allCategories, group)}
                    </Text>
                  </View>
                  {group === selectedGroup ? (
                    <Icon name="check" size={18} color={theme.colors.brandText} />
                  ) : null}
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}

      <Text
        variant="overline"
        tone="tertiary"
        style={{ marginBottom: 6, paddingHorizontal: theme.spacing.sm }}
      >
        Or one exact category
      </Text>

      {matching.length === 0 ? (
        <Text variant="bodySm" tone="tertiary" align="center" style={{ paddingVertical: theme.spacing.xxl }}>
          Every category matching that already has a budget.
        </Text>
      ) : (
        matching.map((category, index) => (
          <View key={category.id}>
            {index > 0 ? <Divider inset={36 + theme.spacing.md} /> : null}
            <Pressable
              onPress={() => {
                tapFeedback();
                onSelect(category);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${category.name}, ${category.group}`}
              accessibilityState={{ selected: category.id === selectedId }}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: theme.spacing.md,
                minHeight: 56,
                paddingHorizontal: theme.spacing.sm,
                borderRadius: theme.radius.md,
                backgroundColor: pressed ? theme.colors.surfaceMuted : 'transparent',
              })}
            >
              <CategoryTile icon={toIconName(category.icon)} hue={category.color} size="sm" />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text variant="label" numberOfLines={1}>
                  {category.name}
                </Text>
                <Text variant="caption" tone="tertiary" numberOfLines={1}>
                  {category.group}
                </Text>
              </View>
              {category.id === selectedId ? (
                <Icon name="check" size={18} color={theme.colors.brandText} />
              ) : null}
            </Pressable>
          </View>
        ))
      )}
    </View>
  );
}
