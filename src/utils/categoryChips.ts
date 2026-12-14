/**
 * Which categories the entry sheet offers as one-tap chips.
 *
 * The full tree is ninety-odd categories across a dozen groups, which is a picker,
 * not a row of chips. The row is a shortcut to the handful someone actually
 * uses, and it is built from their own history rather than a fixed list: the last
 * few categories they filed under, then one from each group so a first-time user
 * still sees Food, Grocery, Fuel and Bills rather than twelve kinds of meal.
 *
 * Pure, so it can be tested under Node without a device.
 */

/** The fields the ranking reads. `Category` from the API satisfies it. */
export type ChipCategory = {
  id: string;
  group: string;
  sortOrder: number;
};

/** The fields read off a recent transaction. `Transaction` satisfies it. */
export type ChipHistoryEntry = {
  categoryId: string | null;
};

/** How many chips fit before the row stops being a glance. */
export const CATEGORY_CHIP_LIMIT = 8;

/**
 * Distinct categories from recent transactions, most recent first.
 *
 * Transfers carry no category and anything already seen is skipped, so ten
 * coffees in a row count once.
 */
export function recentCategoryIds(history: readonly ChipHistoryEntry[]): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];

  for (const entry of history) {
    const id = entry.categoryId;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ordered.push(id);
  }

  return ordered;
}

/**
 * Categories ranked by how often they were used, most first; ties go to the more
 * recent. What the full picker shows at the top as "Your categories".
 */
export function frequentCategoryIds(
  history: readonly ChipHistoryEntry[],
  limit = CATEGORY_CHIP_LIMIT,
): string[] {
  const counts = new Map<string, { count: number; firstSeen: number }>();

  history.forEach((entry, index) => {
    const id = entry.categoryId;
    if (!id) return;
    const current = counts.get(id);
    if (current) current.count += 1;
    else counts.set(id, { count: 1, firstSeen: index });
  });

  return [...counts.entries()]
    .sort((a, b) => b[1].count - a[1].count || a[1].firstSeen - b[1].firstSeen)
    .slice(0, limit)
    .map(([id]) => id);
}

/**
 * The chip row, as category ids in display order.
 *
 * Recent first, then the first category of each group not yet represented, then
 * whatever sorts earliest — deduplicated and capped. The selected category is
 * guaranteed a place: if it is not already in the row it goes at the front,
 * pushing the last chip off.
 *
 * The order is deliberately *not* "selected first" when the selection is already
 * present. Chips that jump to the front when tapped rearrange under the finger,
 * and the second tap lands on the wrong one.
 */
export function rankCategoryChips({
  categories,
  recentIds = [],
  selectedId,
  pinnedId,
  limit = CATEGORY_CHIP_LIMIT,
}: {
  /** Already narrowed to the transaction type being entered. */
  categories: readonly ChipCategory[];
  recentIds?: readonly string[];
  selectedId?: string;
  /**
   * The category the sheet opened on. It keeps its place for the whole session,
   * so choosing a different chip never removes the one that was there — the row
   * would otherwise shift left under the finger that is about to tap again.
   */
  pinnedId?: string;
  limit?: number;
}): string[] {
  if (limit <= 0 || categories.length === 0) return [];

  const known = new Set(categories.map((category) => category.id));
  const row: string[] = [];
  const placed = new Set<string>();

  const place = (id: string) => {
    if (row.length >= limit || placed.has(id) || !known.has(id)) return;
    placed.add(id);
    row.push(id);
  };

  // Stable: equal sort orders keep the order the server returned them in.
  const sorted = categories
    .map((category, index) => ({ category, index }))
    .sort((a, b) => a.category.sortOrder - b.category.sortOrder || a.index - b.index)
    .map((entry) => entry.category);

  for (const id of recentIds) place(id);

  const groupsPlaced = new Set(
    sorted.filter((category) => placed.has(category.id)).map((category) => category.group),
  );
  for (const category of sorted) {
    if (groupsPlaced.has(category.group)) continue;
    groupsPlaced.add(category.group);
    place(category.id);
  }

  for (const category of sorted) place(category.id);

  let result = row;
  for (const id of [pinnedId, selectedId]) {
    if (id && known.has(id) && !result.includes(id)) result = [id, ...result].slice(0, limit);
  }

  return result;
}
