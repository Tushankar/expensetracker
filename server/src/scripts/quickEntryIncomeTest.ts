import assert from 'node:assert/strict';

import { parseQuickEntry } from '../modules/ai/quickEntry';
import { keywordIntent } from '../modules/ai/ai.service';

/**
 * Quick-entry phrasing for money coming in, especially from family, plus the
 * assistant's keyword fallback for balance and income questions. Pure — no
 * database, no network, no model.
 *
 *   npm run test:income
 */

const IST = 'Asia/Kolkata';
let passed = 0;
let failed = 0;

function test(name: string, run: () => void): void {
  try {
    run();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`  FAIL  ${name}\n        ${(error as Error).message.split('\n')[0]}`);
  }
}

function income(text: string, category: string, merchant?: string) {
  test(`"${text}" → income, ${category}${merchant ? `, from ${merchant}` : ''}`, () => {
    const parsed = parseQuickEntry(text, IST);
    assert.equal(parsed.obligation, null, 'filed as a loan');
    assert.equal(parsed.incomeIntent, true, 'not seen as income');
    assert.equal(parsed.categoryHint, category);
    if (merchant) assert.equal(parsed.merchant, merchant);
  });
}

function notIncome(text: string) {
  test(`"${text}" → not income`, () => {
    assert.equal(parseQuickEntry(text, IST).incomeIntent, false);
  });
}

console.log('\nMoney from family');
income('Papa gave me 2000', 'From Family', 'Papa');
income('mom sent 500', 'From Family', 'Mom');
income('2000 from dad', 'From Family', 'Dad');
income('got 1500 from bhaiya', 'From Family', 'Bhaiya');
income('pocket money 1000', 'Pocket Money');
income('pocket money from papa 3000', 'Pocket Money', 'Papa');

console.log('\nOther income');
income('salary 50000', 'Salary');
income('freelance 12000', 'Freelance');
income('bonus 10000', 'Bonus');
income('refund 499', 'Refund');
income('cashback 50', 'Cashback');
income('received 800 from Rahul', 'Received money');

console.log('\nStill expenses or loans');
notIncome('sent 2000 to mom');
notIncome('chai 40');
notIncome('gift for papa 1500');
test('"Rahul gave me 5000" is still a loan from Rahul', () => {
  const parsed = parseQuickEntry('Rahul gave me 5000', IST);
  assert.equal(parsed.obligation?.direction, 'i_owe');
});
test('"papa gave me loan 10000" is a loan, not income', () => {
  const parsed = parseQuickEntry('papa gave me loan 10000', IST);
  assert.equal(parsed.incomeIntent, false);
});

console.log('\nAssistant questions');
const intent = (q: string) => keywordIntent(q, ['Salary', 'From Family'], ['Food', 'Income']).intent;
test('"how much cash do I have" → balance', () => assert.equal(intent('how much cash do I have'), 'balance'));
test('"what is my bank balance" → balance', () => assert.equal(intent('what is my bank balance'), 'balance'));
test('"how much did I get from papa" → income', () => assert.equal(intent('how much did I get from papa'), 'income'));
test('"how much did I spend on food" → category spend', () => assert.equal(intent('how much did I spend on food'), 'category_spend'));

console.log(`\n${'='.repeat(60)}\n${passed} passed, ${failed} failed\n`);
process.exit(failed === 0 ? 0 : 1);
