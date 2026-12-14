import { Types } from 'mongoose';

import { logger } from '../../config/logger';
import { ApiError } from '../../lib/ApiError';
import { monthKey, monthRangeFromKey, zoneOrDefault } from '../../lib/time';
import { CategoryModel } from '../categories/category.model';
import { raise } from '../notifications/notification.service';
import { TransactionModel } from '../transactions/transaction.model';
import { UserModel } from '../users/user.model';

import { BudgetModel, type BudgetScope } from './budget.model';
import type { CreateBudgetInput, UpdateBudgetInput } from './budget.schemas';

/** Over this share of the cap and under 100, a budget is "warning". */
export type BudgetState = 'on_track' | 'warning' | 'exceeded';

export type BudgetProgress = {
  id: string;
  scope: BudgetScope;
  categoryId: string | null;
  categoryName: string | null;
  categoryIcon: string | null;
  categoryColor: string | null;
  /**
   * True when the budget covers a whole group of categories. `categoryName` is
   * then the group's name ("Food") and `categoryId` only anchors it.
   */
  includeGroup: boolean;
  /** Integer paise. */
  amount: number;
  spent: number;
  /** `amount − spent`, floored at zero: "remaining" is never negative. */
  remaining: number;
  /** How far past the cap, or zero. The other half of `remaining`. */
  overBy: number;
  /** 0–100+, rounded. Can exceed 100 on purpose. */
  percent: number;
  warnAtPercent: number;
  state: BudgetState;
  isActive: boolean;
};

export type BudgetSummary = {
  /** `YYYY-MM`, in the user's zone. */
  month: string;
  from: string;
  to: string;
  overall: BudgetProgress | null;
  categories: BudgetProgress[];
  totals: {
    /** Sum of every cap, the overall one excluded so it is not double-counted. */
    budgeted: number;
    /** Everything spent in the month, budgeted or not. */
    spent: number;
    remaining: number;
    /** Spending in categories with no budget — what the caps do not cover. */
    unbudgetedSpend: number;
  };
};

function stateFor(spent: number, amount: number, warnAt: number): BudgetState {
  if (spent > amount) return 'exceeded';
  if (amount > 0 && (spent / amount) * 100 >= warnAt) return 'warning';
  return 'on_track';
}

/** A glyph for a whole group, where the first category's own icon would be too narrow. */
const GROUP_ICON: Record<string, string> = {
  Food: 'food',
  Grocery: 'grocery',
  Transport: 'transport',
  Home: 'home',
  Shopping: 'shopping',
  Entertainment: 'entertainment',
  'Alcohol & Smoking': 'glass',
  Health: 'health',
  Financial: 'bank',
  Travel: 'plane',
  Personal: 'users',
};

type AnchorCategory = { name: string; icon: string; color: string; group: string };

function progressFor(
  budget: {
    _id: Types.ObjectId;
    scope: string;
    categoryId?: Types.ObjectId | null;
    includeGroup?: boolean | null;
    amount: number;
    warnAtPercent: number;
    isActive: boolean;
  },
  spent: number,
  category?: AnchorCategory,
): BudgetProgress {
  const amount = budget.amount;
  const wholeGroup = Boolean(budget.includeGroup && category);
  return {
    id: String(budget._id),
    scope: budget.scope as BudgetScope,
    categoryId: budget.categoryId ? String(budget.categoryId) : null,
    categoryName: (wholeGroup ? category?.group : category?.name) ?? null,
    categoryIcon:
      (wholeGroup && category ? (GROUP_ICON[category.group] ?? category.icon) : category?.icon) ??
      null,
    categoryColor: category?.color ?? null,
    includeGroup: wholeGroup,
    amount,
    spent,
    remaining: Math.max(0, amount - spent),
    overBy: Math.max(0, spent - amount),
    percent: amount > 0 ? Math.round((spent / amount) * 100) : 0,
    warnAtPercent: budget.warnAtPercent,
    state: stateFor(spent, amount, budget.warnAtPercent),
    isActive: budget.isActive,
  };
}

async function timezoneOf(userId: string): Promise<string> {
  const user = await UserModel.findById(userId).select('timezone').lean();
  return zoneOrDefault(user?.timezone);
}

/**
 * Every budget for a month, with what has been spent against it.
 *
 * Two aggregations and one category read, regardless of how many budgets exist —
 * the spend is grouped by category in the database rather than queried per
 * budget, which would be a round trip per row on a screen that shows a dozen.
 *
 * Transfers are absent by construction: the `$match` is `type: 'expense'`, so
 * moving ₹10,000 from HDFC to Cash cannot consume a food budget.
 */
export async function getBudgetSummary(
  userId: string,
  month?: string,
): Promise<BudgetSummary> {
  const zone = await timezoneOf(userId);
  const key = month ?? monthKey(new Date(), zone);
  const { from, to } = monthRangeFromKey(key, zone);

  const objectId = new Types.ObjectId(userId);
  const match = { userId: objectId, type: 'expense', date: { $gte: from, $lte: to } };

  const [budgets, byCategory, totals] = await Promise.all([
    BudgetModel.find({ userId: objectId, isActive: true }).lean(),
    TransactionModel.aggregate<{ _id: Types.ObjectId | null; amount: number }>([
      { $match: match },
      { $group: { _id: '$categoryId', amount: { $sum: '$amount' } } },
    ]),
    TransactionModel.aggregate<{ _id: null; amount: number }>([
      { $match: match },
      { $group: { _id: null, amount: { $sum: '$amount' } } },
    ]),
  ]);

  const spentByCategory = new Map(
    byCategory.filter((row) => row._id).map((row) => [String(row._id), row.amount]),
  );
  const totalSpent = totals[0]?.amount ?? 0;

  const hasCategoryBudgets = budgets.some((budget) => budget.scope === 'category');

  // Every expense category this user can see, archived ones included: a group
  // budget covers spend filed under a category that has since been archived.
  const categories = hasCategoryBudgets
    ? await CategoryModel.find({ $or: [{ userId: null }, { userId: objectId }], type: 'expense' })
        .select('name icon color group')
        .lean()
    : [];
  const categoryById = new Map(categories.map((category) => [String(category._id), category]));

  /** What a group budget has consumed: the spend of every category in the group. */
  function spentInGroup(group: string): number {
    let total = 0;
    for (const [id, amount] of spentByCategory) {
      if (categoryById.get(id)?.group === group) total += amount;
    }
    return total;
  }

  const overallBudget = budgets.find((budget) => budget.scope === 'overall');
  const categoryBudgets = budgets
    .filter((budget) => budget.scope === 'category' && budget.categoryId)
    .map((budget) => {
      const id = String(budget.categoryId);
      const anchor = categoryById.get(id);
      const spent =
        budget.includeGroup && anchor ? spentInGroup(anchor.group) : (spentByCategory.get(id) ?? 0);
      return progressFor(budget, spent, anchor);
    })
    // Closest to trouble first: exceeded, then warning, then by how full it is.
    .sort((a, b) => b.percent - a.percent);

  const budgeted = categoryBudgets.reduce((total, budget) => total + budget.amount, 0);
  const budgetedCategoryIds = new Set(
    categoryBudgets.filter((budget) => !budget.includeGroup).map((budget) => budget.categoryId),
  );
  const budgetedGroups = new Set(
    categoryBudgets
      .filter((budget) => budget.includeGroup && budget.categoryId)
      .map((budget) => categoryById.get(budget.categoryId as string)?.group),
  );
  const unbudgetedSpend = [...spentByCategory.entries()]
    .filter(
      ([id]) => !budgetedCategoryIds.has(id) && !budgetedGroups.has(categoryById.get(id)?.group),
    )
    .reduce((total, [, amount]) => total + amount, 0);

  return {
    month: key,
    from: from.toISOString(),
    to: to.toISOString(),
    overall: overallBudget ? progressFor(overallBudget, totalSpent) : null,
    categories: categoryBudgets,
    totals: {
      budgeted,
      spent: totalSpent,
      remaining: Math.max(0, budgeted - categoryBudgets.reduce((t, b) => t + Math.min(b.spent, b.amount), 0)),
      unbudgetedSpend,
    },
  };
}

export async function createBudget(
  userId: string,
  input: CreateBudgetInput,
): Promise<BudgetProgress> {
  const objectId = new Types.ObjectId(userId);
  let categoryId: Types.ObjectId | null = null;
  const includeGroup = input.scope === 'category' && input.includeGroup === true;

  if (input.scope === 'category') {
    const visible = { $or: [{ userId: null }, { userId: objectId }] };
    const category = await CategoryModel.findOne({ _id: input.categoryId, ...visible }).lean();
    if (!category) throw ApiError.notFound('Category not found');
    if (category.type !== 'expense') {
      throw ApiError.badRequest('Only spending categories can have a budget', [
        { field: 'categoryId', message: 'Pick an expense category' },
      ]);
    }
    categoryId = category._id;

    if (includeGroup) {
      // One budget per group. The groups already budgeted are read off their
      // anchors, since no field on the budget names the group itself.
      const groupBudgets = await BudgetModel.find({
        userId: objectId,
        scope: 'category',
        includeGroup: true,
        isActive: true,
      })
        .select('categoryId')
        .lean();
      const anchors = await CategoryModel.find({
        _id: { $in: groupBudgets.map((budget) => budget.categoryId) },
      })
        .select('group')
        .lean();
      if (anchors.some((anchor) => anchor.group === category.group)) {
        throw ApiError.conflict(`${category.group} already has a budget. Edit that one instead.`);
      }

      // The anchor is any category in the group that does not already carry a
      // budget of its own — the unique index allows one budget per category id.
      const taken = new Set(
        (
          await BudgetModel.find({ userId: objectId, scope: 'category', isActive: true })
            .select('categoryId')
            .lean()
        ).map((budget) => String(budget.categoryId)),
      );
      const inGroup = await CategoryModel.find({
        ...visible,
        type: 'expense',
        group: category.group,
      })
        .sort({ isActive: -1, sortOrder: 1 })
        .select('_id')
        .lean();
      const free = [category, ...inGroup].find((entry) => !taken.has(String(entry._id)));
      if (!free) throw ApiError.conflict(`${category.group} already has a budget.`);
      categoryId = free._id;
    }
  }

  const duplicate = await BudgetModel.exists({
    userId: objectId,
    scope: input.scope,
    categoryId,
    isActive: true,
  });
  if (duplicate) {
    throw ApiError.conflict(
      input.scope === 'overall'
        ? 'You already have an overall budget. Edit that one instead.'
        : 'That category already has a budget.',
    );
  }

  const budget = await BudgetModel.create({
    userId: objectId,
    scope: input.scope,
    categoryId,
    includeGroup,
    amount: input.amount,
    warnAtPercent: input.warnAtPercent,
  });

  const summary = await getBudgetSummary(userId);
  const found =
    summary.overall?.id === String(budget._id)
      ? summary.overall
      : summary.categories.find((entry) => entry.id === String(budget._id));

  return found ?? progressFor(budget, 0);
}

export async function updateBudget(
  userId: string,
  budgetId: string,
  patch: UpdateBudgetInput,
): Promise<BudgetProgress> {
  const budget = await BudgetModel.findOne({ _id: budgetId, userId: new Types.ObjectId(userId) });
  if (!budget) throw ApiError.notFound('Budget not found');

  Object.assign(budget, patch);
  await budget.save();

  const summary = await getBudgetSummary(userId);
  const found =
    summary.overall?.id === budgetId
      ? summary.overall
      : summary.categories.find((entry) => entry.id === budgetId);

  return found ?? progressFor(budget, 0);
}

export async function deleteBudget(userId: string, budgetId: string): Promise<void> {
  const result = await BudgetModel.deleteOne({
    _id: budgetId,
    userId: new Types.ObjectId(userId),
  });
  if (result.deletedCount === 0) throw ApiError.notFound('Budget not found');
}

/**
 * Raises budget alerts for the month a transaction landed in.
 *
 * Called after a transaction is written, outside its database transaction and
 * without being awaited: a notification that fails must never roll back the
 * expense that triggered it, and the user should not wait on an aggregation to
 * see their own transaction saved.
 *
 * Every alert carries a dedupe key naming the budget and the month, so the
 * hundredth expense of September cannot re-announce something the first one
 * already said. Crossing from warning into exceeded *does* produce a second
 * alert, because the two keys differ — which is right: those are different
 * pieces of news.
 */
export async function evaluateBudgets(userId: string, at: Date): Promise<void> {
  try {
    const zone = await timezoneOf(userId);
    const key = monthKey(at, zone);
    const summary = await getBudgetSummary(userId, key);
    const objectId = new Types.ObjectId(userId);

    const all = [...(summary.overall ? [summary.overall] : []), ...summary.categories];

    for (const budget of all) {
      const label = budget.scope === 'overall' ? 'Your monthly budget' : budget.categoryName;
      if (!label) continue;

      if (budget.state === 'exceeded') {
        await raise({
          userId: objectId,
          type: 'budget_exceeded',
          title: `${label} is over budget`,
          body: `${formatRupees(budget.spent)} spent of ${formatRupees(budget.amount)} — ${formatRupees(budget.overBy)} over.`,
          dedupeKey: `budget:${budget.id}:${key}:exceeded`,
          data: { budgetId: budget.id, categoryId: budget.categoryId, month: key },
        });
      } else if (budget.state === 'warning') {
        await raise({
          userId: objectId,
          type: 'budget_warning',
          title: `${label} is ${budget.percent}% used`,
          body: `${formatRupees(budget.remaining)} left of ${formatRupees(budget.amount)} for the rest of the month.`,
          dedupeKey: `budget:${budget.id}:${key}:warn`,
          data: { budgetId: budget.id, categoryId: budget.categoryId, month: key },
        });
      }
    }
  } catch (error) {
    logger.warn({ err: error, userId }, 'budget evaluation failed');
  }
}

/**
 * Rupees for notification copy, grouped the Indian way.
 *
 * Duplicated from the client rather than shared, because the two are different
 * products: a notification body is plain text assembled on a server with no
 * design tokens, and coupling it to the app's formatter would mean a styling
 * change could alter what a push says.
 */
function formatRupees(paise: number): string {
  const rupees = Math.round(Math.abs(paise) / 100);
  const whole = String(rupees);
  if (whole.length <= 3) return `₹${whole}`;
  const last3 = whole.slice(-3);
  const rest = whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `₹${rest},${last3}`;
}
