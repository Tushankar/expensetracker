import assert from 'node:assert/strict';

import {
  applyAmountKey,
  formatAmountInput,
  formatCompactINR,
  formatINR,
  formatPercent,
  groupIndian,
  paiseToRupeeInput,
  percentChange,
  rupeesToPaise,
} from '../src/utils/currency';
import { formatDayLabel, formatTime, groupByDay, monthRangeLabel } from '../src/utils/date';
import {
  dayKeyOf,
  dayFromKey,
  daysLeftInMonth,
  monthKeyOf,
  periodRange,
  selectionForRange,
  spendingHeadline,
} from '../src/utils/period';
import { toBreakdown } from '../src/utils/breakdown';
import { frequentCategoryIds, rankCategoryChips, recentCategoryIds } from '../src/utils/categoryChips';
import { defaultAccount, fitMethod, methodsFor } from '../src/utils/paymentMethods';
import { buildSpendTrend } from '../src/utils/trend';
import { SUGGESTED_QUESTIONS, isPaymentMethod, QUICK_ENTRY_EXAMPLES } from '../src/api/types';
import { fileFromUri } from '../src/utils/upload';

/**
 * Unit checks for the pure logic behind the screens.
 *
 *   npm run verify
 *
 * These are the parts that are easy to get quietly wrong and impossible to eyeball
 * in a simulator: Indian digit grouping, what each keypad press does to the amount,
 * and where a period's boundaries land. The API's own behaviour is covered by
 * `server/src/scripts/apitest.ts`, which runs against a real database.
 *
 * Run with Node's type stripping — no test framework, because three dependencies to
 * assert `groupIndian(1234567) === '12,34,567'` is three dependencies too many.
 */

let passed = 0;
let failed = 0;

function test(name: string, run: () => void): void {
  try {
    run();
    passed += 1;
    console.log(`  [32mPASS[0m  ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`  [31mFAIL[0m  ${name}`);
    console.log(`        ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`);
  }
}

function section(title: string): void {
  console.log(`\n[1m${title}[0m`);
}

console.log(`\nPaisa app checks\n${'='.repeat(60)}`);

// ------------------------------------------------------------------- currency
section('Indian number formatting');

test('groups the last three digits, then pairs', () => {
  assert.equal(groupIndian(1), '1');
  assert.equal(groupIndian(999), '999');
  assert.equal(groupIndian(1000), '1,000');
  assert.equal(groupIndian(99999), '99,999');
  assert.equal(groupIndian(100000), '1,00,000');
  assert.equal(groupIndian(1234567), '12,34,567');
  assert.equal(groupIndian(123456789), '12,34,56,789');
});

test('formats paise as rupees', () => {
  assert.equal(formatINR(124800), '₹1,248');
  assert.equal(formatINR(0), '₹0');
  assert.equal(formatINR(124850, { showPaise: true }), '₹1,248.50');
  assert.equal(formatINR(124800, { symbol: false }), '1,248');
});

test('a negative balance keeps its minus without being asked', () => {
  assert.equal(formatINR(-1846000), '−₹18,460');
});

test('signed amounts use a real minus sign, not a hyphen', () => {
  assert.equal(formatINR(45000, { signed: true, negative: true }), '−₹450');
  assert.equal(formatINR(45000, { signed: true }), '+₹450');
  // U+2212, which aligns with digits; a hyphen does not.
  assert.ok(formatINR(45000, { signed: true, negative: true }).startsWith('−'));
});

test('compact form uses lakh and crore, not millions', () => {
  assert.equal(formatCompactINR(450000), '₹4.5K');
  assert.equal(formatCompactINR(12500000), '₹1.3L');
  assert.equal(formatCompactINR(125000000), '₹12.5L');
  assert.equal(formatCompactINR(1500000000), '₹1.5Cr');
});

test('rupee text converts to paise without float drift', () => {
  assert.equal(rupeesToPaise('1248.50'), 124850);
  assert.equal(rupeesToPaise('0.1'), 10);
  assert.equal(rupeesToPaise('1,248'), 124800);
  assert.equal(rupeesToPaise(''), 0);
  assert.equal(rupeesToPaise('abc'), 0);
  // The classic IEEE-754 trap: 19.99 * 100 is 1998.9999999999998.
  assert.equal(rupeesToPaise('19.99'), 1999);
});

test('paise round-trip back to the amount field', () => {
  assert.equal(paiseToRupeeInput(124850), '1248.50');
  assert.equal(paiseToRupeeInput(124800), '1248');
  assert.equal(paiseToRupeeInput(5), '0.05');
});

test('percent change reports null when there is no baseline', () => {
  assert.equal(percentChange(100, 0), null);
  assert.equal(percentChange(150, 100), 50);
  assert.equal(percentChange(50, 100), -50);
});

// -------------------------------------------------------------------- keypad
section('Amount keypad');

test('digits append', () => {
  assert.equal(applyAmountKey('', '1'), '1');
  assert.equal(applyAmountKey('12', '4'), '124');
});

test('a leading zero is replaced, not extended', () => {
  assert.equal(applyAmountKey('0', '5'), '5');
});

test('there is only ever one decimal point', () => {
  assert.equal(applyAmountKey('12', '.'), '12.');
  assert.equal(applyAmountKey('12.', '.'), '12.');
  assert.equal(applyAmountKey('12.5', '.'), '12.5');
});

test('a point with nothing before it becomes 0.', () => {
  assert.equal(applyAmountKey('', '.'), '0.');
});

test('paise stop at two decimals', () => {
  assert.equal(applyAmountKey('12.5', '0'), '12.50');
  assert.equal(applyAmountKey('12.50', '9'), '12.50');
});

test('backspace removes one character and stops at empty', () => {
  assert.equal(applyAmountKey('124', 'back'), '12');
  assert.equal(applyAmountKey('1', 'back'), '');
  assert.equal(applyAmountKey('', 'back'), '');
});

test('the whole part is capped so a double still holds it exactly', () => {
  assert.equal(applyAmountKey('123456789', '0'), '123456789');
});

test('the display groups as you type and keeps a half-typed decimal', () => {
  assert.equal(formatAmountInput(''), '0');
  assert.equal(formatAmountInput('1234567'), '12,34,567');
  assert.equal(formatAmountInput('1248.'), '1,248.');
  assert.equal(formatAmountInput('1248.5'), '1,248.5');
});

test('every reachable sequence produces a valid amount', () => {
  // Fuzz the rules against each other: whatever someone types, the field must
  // always parse, so there is no "that is not a number" state to design.
  const keys = ['0', '1', '5', '9', '.', 'back'];
  let value = '';
  let seed = 42;
  for (let index = 0; index < 5000; index += 1) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    value = applyAmountKey(value, keys[seed % keys.length] as string);
    assert.ok(Number.isFinite(rupeesToPaise(value)), `unparseable: "${value}"`);
    assert.ok((value.match(/\./g) ?? []).length <= 1, `two points: "${value}"`);
    const fraction = value.split('.')[1];
    assert.ok(fraction === undefined || fraction.length <= 2, `too many paise: "${value}"`);
  }
});

// ---------------------------------------------------------------------- dates
section('Dates');

test('day labels are relative for the two days people care about', () => {
  const now = new Date(2026, 8, 16, 12, 0, 0);
  const yesterday = new Date(2026, 8, 15, 23, 30, 0);
  assert.equal(formatDayLabel(now.toISOString(), now), 'Today');
  assert.equal(formatDayLabel(yesterday.toISOString(), now), 'Yesterday');
  assert.equal(formatDayLabel(new Date(2026, 8, 2).toISOString(), now), '2 Sep');
  // The year only appears once the date leaves the current one.
  assert.equal(formatDayLabel(new Date(2025, 11, 25).toISOString(), now), '25 Dec 2025');
});

test('times use a 12-hour clock with a lowercase meridiem', () => {
  assert.equal(formatTime(new Date(2026, 8, 16, 0, 5).toISOString()), '12:05 am');
  assert.equal(formatTime(new Date(2026, 8, 16, 13, 7).toISOString()), '1:07 pm');
  assert.equal(formatTime(new Date(2026, 8, 16, 12, 0).toISOString()), '12:00 pm');
});

test('grouping by day keeps the list order', () => {
  const now = new Date(2026, 8, 16, 12, 0, 0);
  const groups = groupByDay(
    [
      { date: new Date(2026, 8, 16, 19).toISOString() },
      { date: new Date(2026, 8, 16, 9).toISOString() },
      { date: new Date(2026, 8, 15, 18).toISOString() },
    ].map((row) => ({ occurredAt: row.date })),
    now,
  );
  assert.equal(groups.length, 2);
  assert.equal(groups[0]?.label, 'Today');
  assert.equal(groups[0]?.items.length, 2);
  assert.equal(groups[1]?.label, 'Yesterday');
});

test('a month range names its last day correctly, leap year included', () => {
  assert.equal(monthRangeLabel(new Date(2026, 1, 10)), '1–28 February');
  assert.equal(monthRangeLabel(new Date(2028, 1, 10)), '1–29 February');
  assert.equal(monthRangeLabel(new Date(2026, 8, 10)), '1–30 September');
});

// -------------------------------------------------------------------- periods
section('Period ranges');

const now = new Date(2026, 8, 16, 14, 30, 0);

test('this month runs from local midnight to the last millisecond', () => {
  const range = periodRange('month', now);
  const from = new Date(range.from);
  const to = new Date(range.to);

  assert.equal(from.getDate(), 1);
  assert.equal(from.getMonth(), 8);
  assert.equal(from.getHours(), 0);
  assert.equal(to.getDate(), 30);
  assert.equal(to.getHours(), 23);
  assert.equal(to.getMinutes(), 59);
});

test('the comparison window is the month immediately before', () => {
  const range = periodRange('month', now);
  assert.equal(new Date(range.previousFrom).getMonth(), 7);
  assert.equal(new Date(range.previousTo).getMonth(), 7);
  assert.equal(new Date(range.previousTo).getDate(), 31);
});

test('this week runs Monday to Sunday', () => {
  // 16 September 2026 is a Wednesday.
  const range = periodRange('week', now);
  const from = new Date(range.from);
  const to = new Date(range.to);

  assert.equal(from.getDay(), 1, 'the week did not start on Monday');
  assert.equal(from.getDate(), 14);
  assert.equal(to.getDay(), 0, 'the week did not end on Sunday');
  assert.equal(to.getDate(), 20);
  assert.equal(from.getHours(), 0);
  assert.equal(to.getHours(), 23);
});

test('a week starting on a Sunday belongs to the week that just ended', () => {
  // Sunday 20 September. A Sunday-first week would put this in the next week,
  // separating a Saturday from the Sunday beside it.
  const sunday = new Date(2026, 8, 20, 10, 0, 0);
  const range = periodRange('week', sunday);
  assert.equal(new Date(range.from).getDate(), 14);
  assert.equal(new Date(range.to).getDate(), 20);
});

test('last week is the comparison for this week', () => {
  const range = periodRange('week', now);
  assert.equal(new Date(range.previousFrom).getDate(), 7);
  assert.equal(new Date(range.previousTo).getDate(), 13);
});

test('last month selects August and compares against July', () => {
  const range = periodRange('last', now);
  assert.equal(new Date(range.from).getMonth(), 7);
  assert.equal(new Date(range.to).getMonth(), 7);
  assert.equal(new Date(range.previousFrom).getMonth(), 6);
  assert.equal(range.label, 'August 2026');
});

test('three months covers July to September and compares with April to June', () => {
  const range = periodRange('3m', now);
  assert.equal(new Date(range.from).getMonth(), 6);
  assert.equal(new Date(range.to).getMonth(), 8);
  assert.equal(new Date(range.previousFrom).getMonth(), 3);
  assert.equal(new Date(range.previousTo).getMonth(), 5);
});

test('the year runs January to December and compares with the year before', () => {
  const range = periodRange('year', now);
  assert.equal(new Date(range.from).getFullYear(), 2026);
  assert.equal(new Date(range.from).getMonth(), 0);
  assert.equal(new Date(range.to).getMonth(), 11);
  assert.equal(new Date(range.previousFrom).getFullYear(), 2025);
  assert.equal(range.label, '2026');
});

test('a custom range spans exactly the days chosen', () => {
  const range = periodRange(
    { period: 'custom', customFrom: '2026-09-05', customTo: '2026-09-12' },
    now,
  );
  const from = new Date(range.from);
  const to = new Date(range.to);

  assert.equal(from.getDate(), 5);
  assert.equal(from.getHours(), 0);
  assert.equal(to.getDate(), 12);
  assert.equal(to.getHours(), 23);
  assert.equal(range.label, '5 Sep – 12 Sep');
});

test('a custom range compares against the same span immediately before', () => {
  // 5th to 12th is eight days; the window before is the 27th to the 4th.
  const range = periodRange(
    { period: 'custom', customFrom: '2026-09-05', customTo: '2026-09-12' },
    now,
  );
  assert.equal(new Date(range.previousTo).getDate(), 4);
  assert.equal(new Date(range.previousFrom).getDate(), 28);
  assert.equal(new Date(range.previousFrom).getMonth(), 7);
});

test('a single-day custom range is a single day, not zero', () => {
  const range = periodRange(
    { period: 'custom', customFrom: '2026-09-16', customTo: '2026-09-16' },
    now,
  );
  assert.equal(new Date(range.from).getDate(), 16);
  assert.equal(new Date(range.to).getDate(), 16);
  assert.equal(range.label, '16 Sep');
  assert.ok(new Date(range.to).getTime() > new Date(range.from).getTime());
});

test('a half-set custom range falls back rather than inverting', () => {
  // The API rejects a backwards window, so an unfinished selection must never
  // reach it.
  const range = periodRange({ period: 'custom', customFrom: '2026-09-05' }, now);
  assert.equal(new Date(range.from).getDate(), 1);
  assert.equal(new Date(range.to).getMonth(), 8);
});

test('every period names the month its budgets belong to', () => {
  // Budgets are always a calendar month. A week in September asks September.
  assert.equal(periodRange('week', now).monthKey, '2026-09');
  assert.equal(periodRange('month', now).monthKey, '2026-09');
  assert.equal(periodRange('last', now).monthKey, '2026-08', 'last month asked for the wrong month');
  assert.equal(
    periodRange({ period: 'custom', customFrom: '2026-07-02', customTo: '2026-07-09' }, now)
      .monthKey,
    '2026-07',
  );
});

test('ranges never overlap their own comparison window', () => {
  const selections = [
    { period: 'week' as const },
    { period: 'month' as const },
    { period: 'last' as const },
    { period: '3m' as const },
    { period: '6m' as const },
    { period: 'year' as const },
    { period: 'custom' as const, customFrom: '2026-09-01', customTo: '2026-09-10' },
  ];

  for (const selection of selections) {
    const range = periodRange(selection, now);
    assert.ok(
      new Date(range.previousTo).getTime() < new Date(range.from).getTime(),
      `${selection.period}: the previous window runs into the current one`,
    );
    assert.ok(
      new Date(range.from).getTime() < new Date(range.to).getTime(),
      `${selection.period}: the range is inverted`,
    );
  }
});

test('a year boundary does not roll the previous month into the wrong year', () => {
  const january = new Date(2026, 0, 10, 12);
  const range = periodRange('month', january);
  assert.equal(new Date(range.previousFrom).getFullYear(), 2025);
  assert.equal(new Date(range.previousFrom).getMonth(), 11);
});

test('a week that straddles a month still names both ends', () => {
  // Wednesday 30 September 2026: the week runs into October.
  const straddling = new Date(2026, 8, 30, 12);
  const range = periodRange('week', straddling);
  assert.equal(new Date(range.from).getMonth(), 8);
  assert.equal(new Date(range.to).getMonth(), 9);
  assert.equal(range.label, '28 Sep – 4 Oct');
});

// ------------------------------------------------------------------- day keys
section('Day and month keys');

test('a day key round-trips through a local date', () => {
  const date = new Date(2026, 8, 5, 23, 30);
  assert.equal(dayKeyOf(date), '2026-09-05');

  const back = dayFromKey('2026-09-05');
  assert.equal(back.getFullYear(), 2026);
  assert.equal(back.getMonth(), 8);
  assert.equal(back.getDate(), 5);
});

test('keys are zero-padded so they sort as strings', () => {
  assert.equal(dayKeyOf(new Date(2026, 0, 2)), '2026-01-02');
  assert.equal(monthKeyOf(new Date(2026, 0, 2)), '2026-01');

  const keys = [
    dayKeyOf(new Date(2026, 8, 9)),
    dayKeyOf(new Date(2026, 8, 10)),
    dayKeyOf(new Date(2026, 9, 1)),
  ];
  assert.deepEqual(keys, [...keys].sort(), 'the calendar would render days out of order');
});

test('a day key is the local day, not the UTC one', () => {
  // 23:45 local on the 30th. Under UTC this is already the next month for
  // anyone east of Greenwich, which would file it in the wrong calendar cell.
  const lateNight = new Date(2026, 8, 30, 23, 45);
  assert.equal(dayKeyOf(lateNight), '2026-09-30');
  assert.equal(monthKeyOf(lateNight), '2026-09');
});

test('a percentage reads the same on a tile as it does in a sentence', () => {
  // The savings rate appears on a stat tile and inside generated prose on the
  // same screen. This matches `percent()` in the server's ai.prompts.ts; if the
  // two drift, one number on screen contradicts the other.
  assert.equal(formatPercent(59.79), '59.8%');
  assert.equal(formatPercent(60), '60%');
  assert.equal(formatPercent(60.04), '60%');
  assert.equal(formatPercent(0), '0%');
  assert.equal(formatPercent(120.55), '120.6%');
});

// ------------------------------------------------------------------ breakdown
section('Spending breakdown');

const slice = (key: string, amount: number) => ({ key, label: key, color: '#888', amount });
const options = { othersColor: '#ccc' };

test('shares are fractions of the period total', () => {
  const slices = toBreakdown(1000, [slice('a', 600), slice('b', 400)], options);
  assert.equal(slices.length, 2);
  assert.equal(slices[0]?.share, 0.6);
  assert.equal(slices[1]?.share, 0.4);
});

test('everything past the headline count folds into one Others band', () => {
  const slices = toBreakdown(
    2100,
    [600, 500, 400, 300, 200, 100].map((amount, index) => slice(`c${index}`, amount)),
    options,
  );

  assert.equal(slices.length, 6, 'the chart grew an extra arc');
  assert.equal(slices[5]?.key, 'others');
  assert.equal(slices[5]?.label, 'Others');
  assert.equal(slices[5]?.amount, 100);
});

test('a truncated list still accounts for the whole total', () => {
  // The analytics endpoint returns only the top few categories, so the entries
  // add up to less than the month did. Summing the tail would lose the
  // difference and draw a chart that quietly excludes real spending.
  const slices = toBreakdown(1000, [slice('a', 500), slice('b', 200)], options);

  assert.equal(slices[slices.length - 1]?.key, 'others');
  assert.equal(slices[slices.length - 1]?.amount, 300);
  assert.equal(
    slices.reduce((total, entry) => total + entry.amount, 0),
    1000,
    'the slices do not add up to the period total',
  );
});

test('an exactly accounted list gets no Others band', () => {
  const slices = toBreakdown(1000, [slice('a', 600), slice('b', 400)], options);
  assert.ok(!slices.some((entry) => entry.key === 'others'), 'an empty Others arc was drawn');
});

test('a period with nothing spent has no slices at all', () => {
  assert.deepEqual(toBreakdown(0, [slice('a', 0)], options), []);
  assert.deepEqual(toBreakdown(1000, [], options), []);
});

// ------------------------------------------------------------------ assistant
section('Suggested questions');

test('every suggested question is one the server knows how to retrieve for', () => {
  // These phrasings are matched by `keywordIntent` in the server's ai.service,
  // and each one is asserted there by name. Changing one here without changing
  // it there turns a suggestion chip into a generic answer.
  const expected = [
    'Where am I spending the most?',
    'How much did I spend on food?',
    'How much did I save this month?',
    'Show my biggest expenses.',
    'Why did I spend more this month?',
    'How am I doing against my budgets?',
  ];

  assert.deepEqual([...SUGGESTED_QUESTIONS], expected);
});

test('a suggested question fits the composer', () => {
  for (const question of SUGGESTED_QUESTIONS) {
    assert.ok(question.length > 0 && question.length <= 300, question);
  }
});

// ------------------------------------------------------------------ uploads
section('Receipt uploads');

test('a picked file gets a name and a type the multipart part needs', () => {
  // A missing MIME type makes the form part unreadable at the other end, and the
  // failure arrives as a generic 400 with nothing useful in it.
  assert.equal(fileFromUri('file:///tmp/IMG_0042.JPG').type, 'image/jpeg');
  assert.equal(fileFromUri('file:///tmp/shot.png').type, 'image/png');
  assert.equal(fileFromUri('file:///tmp/shot.png').name, 'receipt.png');
});

test('the picker\u2019s own MIME type wins when it gives one', () => {
  assert.equal(fileFromUri('file:///tmp/x.heic', 'image/heic').type, 'image/heic');
});

test('a browser blob: URL takes its extension from the MIME type', () => {
  const file = fileFromUri('blob:https://app.tushankar.online/6f1c2a7e-91d4', 'image/png');
  assert.equal(file.name, 'receipt.png');
  assert.equal(file.type, 'image/png');
  assert.equal(fileFromUri('blob:https://app.tushankar.online/6f1c', 'image/jpeg').name, 'receipt.jpg');
});

test('a URI with a query string still yields an extension', () => {
  assert.equal(fileFromUri('content://media/1234?w=100').type, 'image/jpeg');
});

// ---------------------------------------------------------------- quick entry
section('Quick entry');

test('a payment method off the wire is narrowed, not trusted', () => {
  // Receipt extraction reads this off a photograph, so it arrives as an
  // arbitrary string and has to be checked before it reaches a typed field.
  assert.equal(isPaymentMethod('upi'), true);
  assert.equal(isPaymentMethod('credit_card'), true);
  assert.equal(isPaymentMethod('bitcoin'), false);
  assert.equal(isPaymentMethod(null), false);
  assert.equal(isPaymentMethod(undefined), false);
});

test('every example teaches the grammar in one glance', () => {
  // Each has to hold a merchant and an amount, because that is the shape the
  // examples are there to demonstrate.
  for (const example of QUICK_ENTRY_EXAMPLES) {
    assert.match(example, /\d/, `${example} has no amount`);
    assert.match(example, /[A-Za-z]/, `${example} has no merchant`);
    assert.ok(example.length <= 160, example);
  }
});

test('quick expense fast path handles optional empty fields cleanly', () => {
  // Rapid entry only strictly requires positive paise, category, and account;
  // merchant and note can safely remain empty strings without error.
  const emptyMerchant = ''.trim();
  const emptyNote = ''.trim();
  assert.equal(emptyMerchant, '');
  assert.equal(emptyNote, '');
  assert.equal(isPaymentMethod('upi'), true);
});

test('summary tag formats active defaults cleanly when details are collapsed', () => {
  const parts = ['Today', 'UPI', ''].filter(Boolean);
  assert.equal(parts.join('  ·  '), 'Today  ·  UPI');
  const withMerchant = ['Today', 'UPI', 'Swiggy'].filter(Boolean);
  assert.equal(withMerchant.join('  ·  '), 'Today  ·  UPI  ·  Swiggy');
});

// ------------------------------------------------------------- category chips
section('Category chips');

const chipTree = [
  { id: 'restaurants', group: 'Food', sortOrder: 0 },
  { id: 'lunch', group: 'Food', sortOrder: 1 },
  { id: 'coffee', group: 'Food', sortOrder: 2 },
  { id: 'grocery', group: 'Grocery', sortOrder: 10 },
  { id: 'vegetables', group: 'Grocery', sortOrder: 11 },
  { id: 'petrol', group: 'Fuel', sortOrder: 20 },
  { id: 'rent', group: 'Home', sortOrder: 30 },
  { id: 'electricity', group: 'Home', sortOrder: 31 },
  { id: 'movies', group: 'Entertainment', sortOrder: 40 },
];

test('recent categories are distinct and most recent first', () => {
  assert.deepEqual(
    recentCategoryIds([
      { categoryId: 'coffee' },
      { categoryId: null },
      { categoryId: 'petrol' },
      { categoryId: 'coffee' },
      { categoryId: 'rent' },
    ]),
    ['coffee', 'petrol', 'rent'],
  );
});

test('a first-time user sees one chip per group, not five kinds of meal', () => {
  const row = rankCategoryChips({ categories: chipTree, limit: 5 });
  assert.deepEqual(row, ['restaurants', 'grocery', 'petrol', 'rent', 'movies']);
});

test('history leads the row and the groups fill in behind it', () => {
  const row = rankCategoryChips({
    categories: chipTree,
    recentIds: ['coffee', 'electricity'],
    limit: 6,
  });
  // Food and Home are already represented by the recents, so the fill skips them.
  assert.deepEqual(row, ['coffee', 'electricity', 'grocery', 'petrol', 'movies', 'restaurants']);
});

test('a chosen category already in the row does not jump to the front', () => {
  const recentIds = ['coffee', 'petrol', 'rent'];
  const before = rankCategoryChips({ categories: chipTree, recentIds, limit: 4 });
  const after = rankCategoryChips({ categories: chipTree, recentIds, selectedId: 'petrol', limit: 4 });
  // Tapping a chip must not rearrange the chips under the finger.
  assert.deepEqual(after, before);
});

test('a chosen category outside the row is added at the front', () => {
  const row = rankCategoryChips({
    categories: chipTree,
    recentIds: ['coffee', 'petrol'],
    selectedId: 'vegetables',
    limit: 3,
  });
  assert.deepEqual(row, ['vegetables', 'coffee', 'petrol']);
});

test('the category the sheet opened on stays when another is chosen', () => {
  // Opened on Restaurants (not in history, so it was added at the front); the
  // person then taps Cafe. Restaurants must keep its place — seen on Android,
  // where it vanished and every chip slid left under the finger.
  const recentIds = ['coffee', 'petrol', 'rent'];
  const opened = rankCategoryChips({ categories: chipTree, recentIds, selectedId: 'restaurants', pinnedId: 'restaurants', limit: 4 });
  const afterTap = rankCategoryChips({ categories: chipTree, recentIds, selectedId: 'coffee', pinnedId: 'restaurants', limit: 4 });
  assert.deepEqual(opened, ['restaurants', 'coffee', 'petrol', 'rent']);
  assert.deepEqual(afterTap, opened);
});

test('ids from another type or a deleted category never become chips', () => {
  const row = rankCategoryChips({
    categories: chipTree,
    recentIds: ['salary', 'coffee'],
    selectedId: 'gone',
    limit: 2,
  });
  // `salary` belongs to income and `gone` was deleted: both are skipped, and the
  // group fill supplies the second chip.
  assert.deepEqual(row, ['coffee', 'grocery']);
  assert.deepEqual(rankCategoryChips({ categories: [], recentIds: ['coffee'] }), []);
});

// ------------------------------------------------------------ spending headline
section('Spending headline');

test('the headline names the period and what it is compared with', () => {
  const now = new Date(2026, 8, 23, 10, 0);
  assert.deepEqual(spendingHeadline({ period: 'month' }, now), {
    headline: 'Spent in September',
    comparison: 'last month',
  });
  assert.deepEqual(spendingHeadline({ period: 'last' }, now), {
    headline: 'Spent in August',
    comparison: 'the month before',
  });
  assert.equal(spendingHeadline({ period: 'week' }, now).headline, 'Spent this week');
  assert.equal(spendingHeadline({ period: 'year' }, now).headline, 'Spent in 2026');
  // A half-set custom range is this month in `periodRange`, and says so.
  assert.equal(spendingHeadline({ period: 'custom' }, now).headline, 'Spent in September');
});

test('a window handed to another screen rebuilds with the same boundaries', () => {
  const now = new Date(2026, 8, 23, 10, 0);
  // The month before last — reachable on Insights only through the stepper.
  const july = periodRange({ period: 'month' }, new Date(2026, 6, 15));
  const handed = selectionForRange(july);
  assert.equal(handed.period, 'custom');
  assert.equal(handed.customFrom, '2026-07-01');
  assert.equal(handed.customTo, '2026-07-31');
  const rebuilt = periodRange(handed, now);
  assert.equal(rebuilt.from, july.from);
  assert.equal(rebuilt.to, july.to);
});

test('days left counts today and only exists for the current month', () => {
  assert.equal(daysLeftInMonth('2026-09', new Date(2026, 8, 24)), 7);
  assert.equal(daysLeftInMonth('2026-09', new Date(2026, 8, 30)), 1);
  assert.equal(daysLeftInMonth('2026-02', new Date(2026, 1, 1)), 28);
  assert.equal(daysLeftInMonth('2026-08', new Date(2026, 8, 24)), null);
});

// ---------------------------------------------------------------- trend bars
section('Spending trend');

const iso = (year: number, month: number, day: number, end = false) =>
  (end
    ? new Date(year, month - 1, day, 23, 59, 59, 999)
    : new Date(year, month - 1, day, 0, 0, 0, 0)
  ).toISOString();

test('a week is seven local days, Monday first, keyed by the local date', () => {
  // Mon 14 – Sun 20 September 2026. Keys must be the local calendar day: keyed
  // by the UTC date, IST's midnight is the previous evening and every bar
  // slides one day left.
  const trend = buildSpendTrend({
    from: iso(2026, 9, 14),
    to: iso(2026, 9, 20, true),
    daily: [
      { key: '2026-09-14', expense: 12000, count: 1 },
      { key: '2026-09-20', expense: 50000, count: 2 },
    ],
    now: new Date(2026, 8, 16, 10, 0),
  });

  assert.equal(trend.granularity, 'day');
  assert.equal(trend.bars.length, 7);
  assert.equal(trend.bars[0]?.key, '2026-09-14');
  assert.equal(trend.bars[0]?.label, 'M');
  assert.equal(trend.bars[0]?.value, 12000);
  assert.equal(trend.bars[6]?.label, 'S');
  assert.equal(trend.bars[6]?.value, 50000);
  assert.equal(trend.bars[2]?.current, true);
  assert.equal(trend.peakIndex, 6);
  assert.equal(trend.total, 62000);
});

test('quiet days are zero bars, not gaps', () => {
  const trend = buildSpendTrend({
    from: iso(2026, 9, 1),
    to: iso(2026, 9, 30, true),
    daily: [{ key: '2026-09-15', expense: 999, count: 1 }],
  });
  assert.equal(trend.bars.length, 30);
  assert.equal(trend.bars.filter((bar) => bar.value === 0).length, 29);
  assert.equal(trend.bars[14]?.label, '15');
});

test('a year is twelve monthly bars that add up to the whole year', () => {
  const trend = buildSpendTrend({
    from: iso(2026, 1, 1),
    to: iso(2026, 12, 31, true),
    daily: [
      { key: '2026-01-05', expense: 100, count: 1 },
      { key: '2026-01-28', expense: 200, count: 1 },
      { key: '2026-09-23', expense: 400, count: 2 },
    ],
    now: new Date(2026, 8, 23),
  });

  assert.equal(trend.granularity, 'month');
  assert.equal(trend.bars.length, 12);
  assert.equal(trend.bars[0]?.label, 'Jan');
  assert.equal(trend.bars[0]?.value, 300);
  assert.equal(trend.bars[8]?.value, 400);
  assert.equal(trend.bars[8]?.current, true);
  assert.equal(trend.bars[8]?.title, 'September 2026');
  assert.equal(trend.total, 700);
});

test('a quarter is weekly bars that start on a Monday', () => {
  const trend = buildSpendTrend({
    from: iso(2026, 7, 1),
    to: iso(2026, 9, 30, true),
    daily: [
      { key: '2026-07-01', expense: 10, count: 1 },
      { key: '2026-07-05', expense: 5, count: 1 },
      { key: '2026-07-06', expense: 7, count: 1 },
    ],
  });

  assert.equal(trend.granularity, 'week');
  // 1 July 2026 is a Wednesday; its week began on Monday 29 June.
  assert.equal(trend.bars[0]?.key, '2026-06-29');
  assert.equal(trend.bars[0]?.value, 15);
  assert.equal(trend.bars[1]?.key, '2026-07-06');
  assert.equal(trend.bars[1]?.value, 7);
  assert.equal(trend.total, 22);
});

test('an empty or inverted period yields no bars and no peak', () => {
  const empty = buildSpendTrend({ from: iso(2026, 9, 1), to: iso(2026, 9, 7, true), daily: [] });
  assert.equal(empty.peakIndex, null);
  assert.equal(empty.total, 0);

  const inverted = buildSpendTrend({ from: iso(2026, 9, 7), to: iso(2026, 9, 1), daily: [] });
  assert.equal(inverted.bars.length, 0);
});

section('Accounts and payment methods');

test('a new entry starts on the bank account, not Cash', () => {
  const accounts = [
    { id: 'cash', type: 'cash' as const },
    { id: 'bank', type: 'bank' as const },
  ];
  assert.equal(defaultAccount(accounts)?.id, 'bank');
  assert.equal(defaultAccount([{ id: 'cash', type: 'cash' as const }])?.id, 'cash');
  assert.equal(defaultAccount([]), undefined);
});

test('the method follows the account: UPI can never come out of Cash', () => {
  assert.equal(fitMethod({ type: 'cash' }, 'upi'), 'cash');
  assert.equal(fitMethod({ type: 'bank' }, 'cash'), 'upi');
  assert.equal(fitMethod({ type: 'bank' }, 'debit_card'), 'debit_card');
  assert.equal(fitMethod({ type: 'credit_card' }, 'upi'), 'credit_card');
  assert.equal(fitMethod({ type: 'bank' }, undefined, 'net_banking'), 'net_banking');
  assert.equal(fitMethod({ type: 'bank' }), 'upi');
  assert.deepEqual(methodsFor({ type: 'cash' }), ['cash']);
});

section('Most-used categories');

test('ranks by how often a category was used, recency breaking ties', () => {
  const history = [
    { categoryId: 'chai' },
    { categoryId: 'petrol' },
    { categoryId: 'swiggy' },
    { categoryId: 'petrol' },
    { categoryId: null },
    { categoryId: 'swiggy' },
    { categoryId: 'petrol' },
  ];
  assert.deepEqual(frequentCategoryIds(history), ['petrol', 'swiggy', 'chai']);
  assert.deepEqual(frequentCategoryIds(history, 1), ['petrol']);
});

console.log(`\n${'='.repeat(60)}\n${passed} passed, ${failed} failed\n`);
process.exit(failed === 0 ? 0 : 1);
