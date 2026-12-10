import { dayKeyOf, monthKeyOf } from './period';

/**
 * The spending trend chart's bars, bucketed for the period being viewed.
 *
 * This is presentation only. The money in every bar is the server's own daily
 * total — computed in the database, in the user's zone — and all that happens
 * here is laying those days out on an axis: seven bars for a week, one per day
 * for a month, one per week for a quarter, one per month for a year. Days with no
 * spending are filled in as zero, because a missing bar reads as missing data
 * rather than as a quiet day.
 *
 * Days are keyed with the *local* calendar (`dayKeyOf`), never `toISOString()`.
 * The server buckets by local day, and in IST local midnight is 18:30 the day
 * before in UTC — keying by the UTC date shifts every bar one day to the left.
 */

export type TrendGranularity = 'day' | 'week' | 'month';

export type TrendBar = {
  /** `YYYY-MM-DD` for a day or the Monday a week starts on, `YYYY-MM` for a month. */
  key: string;
  /** Under the bar: "M", "14", "7 Sep", "Jan". */
  label: string;
  /** Spoken and shown when the bar is selected: "Mon 14 Sep", "Week of 7 Sep". */
  title: string;
  /** Paise spent. */
  value: number;
  /** Transactions behind the figure. */
  count: number;
  /** Contains today. The chart highlights it by default. */
  current: boolean;
};

export type SpendTrend = {
  granularity: TrendGranularity;
  bars: TrendBar[];
  /** The biggest bar, or null when nothing was spent at all. */
  peakIndex: number | null;
  /** Sum of every bar — the period's spending, by construction. */
  total: number;
};

/** The server's daily buckets. `AnalyticsBucket` satisfies it. */
export type DailyTotal = { key: string; expense: number; count: number };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** One letter under a seven-bar week; position disambiguates the two Ts and Ss. */
const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** Past this many days, one bar per day turns into hairlines. */
const MAX_DAILY_BARS = 31;
/** Past this many days, weekly bars do. */
const MAX_WEEKLY_DAYS = 126;

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Monday, matching the app's own week (see `periodRange`) and the server's ISO weeks. */
function startOfWeek(date: Date): Date {
  const day = date.getDay();
  const back = day === 0 ? 6 : day - 1;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - back);
}

/** Every local calendar day from `from` to `to`, inclusive. DST-proof: steps by date, not by 24h. */
function eachDay(from: Date, to: Date): Date[] {
  const days: Date[] = [];
  const cursor = startOfDay(from);
  const last = startOfDay(to).getTime();
  while (cursor.getTime() <= last) {
    days.push(new Date(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

/** Picks a bar per day, week or month from how long the period is. */
export function trendGranularityFor(dayCount: number): TrendGranularity {
  if (dayCount <= MAX_DAILY_BARS) return 'day';
  if (dayCount <= MAX_WEEKLY_DAYS) return 'week';
  return 'month';
}

export function buildSpendTrend({
  from,
  to,
  daily,
  granularity = 'auto',
  now = new Date(),
}: {
  /** The period's inclusive bounds, as the API returns them. */
  from: string;
  to: string;
  daily: readonly DailyTotal[];
  granularity?: TrendGranularity | 'auto';
  now?: Date;
}): SpendTrend {
  const start = new Date(from);
  const end = new Date(to);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return { granularity: 'day', bars: [], peakIndex: null, total: 0 };
  }

  const days = eachDay(start, end);
  const unit = granularity === 'auto' ? trendGranularityFor(days.length) : granularity;

  const byDay = new Map<string, DailyTotal>();
  for (const entry of daily) byDay.set(entry.key, entry);

  const todayKey = dayKeyOf(now);
  const bars: TrendBar[] = [];
  const index = new Map<string, TrendBar>();

  for (const day of days) {
    const dayKey = dayKeyOf(day);
    const spent = byDay.get(dayKey);

    let key: string;
    let make: () => Omit<TrendBar, 'value' | 'count' | 'current'>;

    if (unit === 'day') {
      key = dayKey;
      make = () => ({
        key,
        label: days.length <= 7 ? (WEEKDAY_LETTERS[day.getDay()] ?? '') : String(day.getDate()),
        title: `${WEEKDAYS[day.getDay()] ?? ''} ${day.getDate()} ${MONTHS[day.getMonth()] ?? ''}`,
      });
    } else if (unit === 'week') {
      const monday = startOfWeek(day);
      key = dayKeyOf(monday);
      make = () => ({
        key,
        label: `${monday.getDate()} ${MONTHS[monday.getMonth()] ?? ''}`,
        title: `Week of ${monday.getDate()} ${MONTHS[monday.getMonth()] ?? ''}`,
      });
    } else {
      key = monthKeyOf(day);
      make = () => ({
        key,
        label: MONTHS[day.getMonth()] ?? '',
        title: `${MONTHS_LONG[day.getMonth()] ?? ''} ${day.getFullYear()}`,
      });
    }

    let bar = index.get(key);
    if (!bar) {
      bar = { ...make(), value: 0, count: 0, current: false };
      index.set(key, bar);
      bars.push(bar);
    }

    bar.value += spent?.expense ?? 0;
    bar.count += spent?.count ?? 0;
    if (dayKey === todayKey) bar.current = true;
  }

  let peakIndex: number | null = null;
  let total = 0;
  bars.forEach((bar, position) => {
    total += bar.value;
    if (bar.value > 0 && (peakIndex === null || bar.value > (bars[peakIndex]?.value ?? 0))) {
      peakIndex = position;
    }
  });

  return { granularity: unit, bars, peakIndex, total };
}
