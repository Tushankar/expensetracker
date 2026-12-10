import type { DailySpend } from '@/api/types';

/** Longest window drawn day by day. A year is 366 points; past that, stop. */
const MAX_DAYS = 400;

function keyOf(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Every local calendar day from `fromIso` to `toIso`, inclusive, as the
 * `YYYY-MM-DD` keys the daily endpoint returns. The server buckets in the
 * account's zone and `useTimezoneSync` keeps that equal to the device's, so the
 * two line up.
 */
export function dayKeys(fromIso: string, toIso: string): string[] {
  const start = new Date(fromIso);
  const end = new Date(toIso);
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const keys: string[] = [];
  while (cursor <= end && keys.length < MAX_DAYS) {
    keys.push(keyOf(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return keys;
}

/** Spending per day, in paise, with zero for days the server left out. */
export function dailyExpense(days: readonly DailySpend[] | undefined, keys: readonly string[]): number[] {
  const byKey = new Map<string, number>();
  for (const day of days ?? []) byKey.set(day.date, day.expense);
  return keys.map((key) => byKey.get(key) ?? 0);
}

/** Running total of `values`, stopping after index `through` (inclusive). */
export function runningTotal(values: readonly number[], through = values.length - 1): number[] {
  const out: number[] = [];
  let sum = 0;
  for (let i = 0; i <= Math.min(through, values.length - 1); i += 1) {
    sum += values[i] ?? 0;
    out.push(sum);
  }
  return out;
}

/**
 * Where today falls in `keys`: its index while the window is current, the last
 * index once the window is over, and -1 when it has not started.
 */
export function todayIndex(keys: readonly string[], now: Date = new Date()): number {
  const today = keyOf(now);
  const index = keys.indexOf(today);
  if (index >= 0) return index;
  const last = keys[keys.length - 1];
  return last !== undefined && today > last ? keys.length - 1 : -1;
}

/** "1 Dec" from a `YYYY-MM-DD` key, without a timezone round trip. */
export function shortDayLabel(key: string | undefined): string {
  if (!key) return '';
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
  return `${date.getDate()} ${date.toLocaleString('en-IN', { month: 'short' })}`;
}
