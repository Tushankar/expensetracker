import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';

/**
 * End-to-end checks for the money-flow fixes of December 2026:
 *
 *   - the payment method always agrees with the account (no "UPI from Cash")
 *   - a new account starts with the bank first, and quick entry follows the method
 *   - balances can be corrected by hand
 *   - a whole-group budget counts every category in the group
 *   - new income categories reach older accounts through the backfill
 *   - "Reset all data" clears everything, re-seeds, and checks the password
 *
 * It boots the API in this process against a throwaway database and refuses to
 * run against anything but localhost, so it can never touch real data:
 *
 *   MONGODB_URI=mongodb://127.0.0.1:27999/paisa_uxtest npm run test:ux
 */

const uri = process.env.MONGODB_URI ?? '';
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)[:/]/.test(uri)) {
  console.error('Refusing to run: MONGODB_URI must point at a local throwaway database.');
  process.exit(1);
}
process.env.GROQ_API_KEY = '';
process.env.RECURRING_ENABLED = 'false';
process.env.LOG_LEVEL = 'silent';

let passed = 0;
let failed = 0;

async function test(name: string, run: () => Promise<void>): Promise<void> {
  try {
    await run();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`  FAIL  ${name}`);
    console.log(error);
  }
}

async function main(): Promise<void> {
  const { default: mongoose } = await import('mongoose');
  const { connectDatabase, disconnectDatabase } = await import('../config/db');
  const { createApp } = await import('../app');
  const { hashPassword } = await import('../lib/password');
  const { UserModel } = await import('../modules/users/user.model');
  const { CategoryModel } = await import('../modules/categories/category.model');
  const { seedUserDefaults } = await import('../seed/seedUser');
  const { backfillNewCategories } = await import('../seed/backfillCategories');

  await connectDatabase();
  await mongoose.connection.db?.dropDatabase();

  const server = createApp().listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;

  let token = '';
  async function call<T = Record<string, unknown>>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<{ status: number; data: T }> {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = (await response.json().catch(() => ({}))) as { data?: T };
    return { status: response.status, data: json.data as T };
  }

  const PASSWORD = 'correct horse battery 42';
  const user = await UserModel.create({
    name: 'Test',
    email: `ux-${Date.now()}@paisa.test`,
    passwordHash: await hashPassword(PASSWORD),
  });
  await seedUserDefaults(user._id, 'INR');

  const login = await call<{ accessToken: string }>('POST', '/auth/login', {
    email: user.email,
    password: PASSWORD,
  });
  token = login.data.accessToken;
  assert.ok(token, 'login failed');

  type Account = { id: string; name: string; type: string; balance: number };
  type Category = { id: string; name: string; group: string; type: string };
  const accounts = async () => (await call<{ accounts: Account[] }>('GET', '/accounts')).data.accounts;
  const categories = async (type: string) =>
    (await call<{ categories: Category[] }>('GET', `/categories?type=${type}`)).data.categories;

  const list = await accounts();
  const bank = list.find((a) => a.type === 'bank') as Account;
  const cash = list.find((a) => a.type === 'cash') as Account;
  const expense = await categories('expense');
  const swiggy = expense.find((c) => c.name === 'Swiggy') as Category;
  const restaurants = expense.find((c) => c.name === 'Restaurants') as Category;
  const petrol = expense.find((c) => c.name === 'Petrol') as Category;

  console.log('\nAccounts and payment methods');

  await test('a new account lists the bank first, then cash, both at zero', async () => {
    assert.equal(list[0]?.type, 'bank');
    assert.equal(list[1]?.type, 'cash');
    assert.equal(bank.balance, 0);
  });

  await test('"UPI" against the Cash account is stored as cash', async () => {
    const { status, data } = await call<{ transaction: { paymentMethod: string } }>(
      'POST',
      '/transactions',
      {
        type: 'expense',
        amount: 4000,
        accountId: cash.id,
        categoryId: swiggy.id,
        paymentMethod: 'upi',
        date: new Date().toISOString(),
      },
    );
    assert.equal(status, 201);
    assert.equal(data.transaction.paymentMethod, 'cash');
  });

  await test('"Cash" against the bank becomes UPI; debit card is kept', async () => {
    const asCash = await call<{ transaction: { paymentMethod: string } }>('POST', '/transactions', {
      type: 'expense',
      amount: 10000,
      accountId: bank.id,
      categoryId: restaurants.id,
      paymentMethod: 'cash',
      date: new Date().toISOString(),
    });
    assert.equal(asCash.data.transaction.paymentMethod, 'upi');
    const asCard = await call<{ transaction: { paymentMethod: string; id: string } }>(
      'POST',
      '/transactions',
      {
        type: 'expense',
        amount: 5000,
        accountId: bank.id,
        categoryId: petrol.id,
        paymentMethod: 'debit_card',
        date: new Date().toISOString(),
      },
    );
    assert.equal(asCard.data.transaction.paymentMethod, 'debit_card');

    // Moving it to Cash on edit brings the method along.
    const moved = await call<{ transaction: { paymentMethod: string } }>(
      'PATCH',
      `/transactions/${asCard.data.transaction.id}`,
      { accountId: cash.id },
    );
    assert.equal(moved.data.transaction.paymentMethod, 'cash');
  });

  await test('quick entry "chai 40 cash" lands on the Cash account', async () => {
    const { data } = await call<{ proposal: { accountId: string; paymentMethod: string } }>(
      'POST',
      '/ai/parse',
      { text: 'chai 40 cash' },
    );
    const proposal = (data as unknown as { proposal?: typeof data.proposal }).proposal ?? (data as never);
    assert.equal(proposal.paymentMethod, 'cash');
    assert.equal(proposal.accountId, cash.id);
  });

  await test('quick entry "Papa gave me 2000" is income from family, not a loan', async () => {
    const { data } = await call<{
      proposal?: { type: string; categoryName: string; merchant: string; obligation: unknown };
    }>('POST', '/ai/parse', { text: 'Papa gave me 2000' });
    const proposal = data.proposal ?? (data as never as NonNullable<typeof data.proposal>);
    assert.equal(proposal.type, 'income');
    assert.equal(proposal.categoryName, 'From Family');
    assert.equal(proposal.merchant, 'Papa');
    assert.ok(!proposal.obligation, 'filed as a loan');
  });

  await test('the balance can be set to what was counted', async () => {
    const { status, data } = await call<{ account: Account }>('PUT', `/accounts/${cash.id}/balance`, {
      balance: 250000,
    });
    assert.equal(status, 200);
    assert.equal(data.account.balance, 250000);
    const after = (await accounts()).find((a) => a.id === cash.id);
    assert.equal(after?.balance, 250000);
  });

  console.log('\nBudgets');

  await test('a whole-group Food budget counts Swiggy and Restaurants', async () => {
    const created = await call<{ budget: { includeGroup: boolean; categoryName: string; spent: number } }>(
      'POST',
      '/budgets',
      { scope: 'category', categoryId: swiggy.id, includeGroup: true, amount: 100000 },
    );
    assert.equal(created.status, 201);
    assert.equal(created.data.budget.includeGroup, true);
    assert.equal(created.data.budget.categoryName, 'Food');
    assert.equal(created.data.budget.spent, 4000 + 10000);
  });

  await test('a second Food group budget is refused, but one exact category is fine', async () => {
    const again = await call('POST', '/budgets', {
      scope: 'category',
      categoryId: restaurants.id,
      includeGroup: true,
      amount: 5000,
    });
    assert.equal(again.status, 409);
    const exact = await call('POST', '/budgets', {
      scope: 'category',
      categoryId: petrol.id,
      amount: 5000,
    });
    assert.equal(exact.status, 201);
  });

  await test('group spend is not reported as "outside any budget"', async () => {
    const { data } = await call<{
      summary?: { totals: { unbudgetedSpend: number } };
      totals?: { unbudgetedSpend: number };
    }>('GET', '/budgets');
    const totals = data.summary?.totals ?? data.totals;
    assert.equal(totals?.unbudgetedSpend, 0);
  });

  console.log('\nIncome categories');

  await test('a new account gets From Family and Pocket Money', async () => {
    const names = (await categories('income')).map((c) => c.name);
    assert.ok(names.includes('From Family'));
    assert.ok(names.includes('Pocket Money'));
  });

  await test('the backfill gives them to an older account, once', async () => {
    await CategoryModel.deleteMany({ userId: user._id, name: { $in: ['From Family', 'Pocket Money'] } });
    const added = await backfillNewCategories(true);
    assert.equal(added['From Family'], 1);
    const again = await backfillNewCategories(true);
    assert.equal(again['From Family'], undefined);
  });

  console.log('\nReset all data');

  await test('a wrong password resets nothing', async () => {
    const { status } = await call('POST', '/users/me/reset', { password: 'nope', confirm: 'RESET' });
    assert.equal(status, 401);
    const { data } = await call<{ transactions: unknown[] }>('GET', '/transactions');
    assert.ok(data.transactions.length > 0);
  });

  await test('the right password clears everything and re-seeds the starter set', async () => {
    const { status, data } = await call<{ reset: { transactions: number; budgets: number } }>(
      'POST',
      '/users/me/reset',
      { password: PASSWORD, confirm: 'RESET' },
    );
    assert.equal(status, 200);
    assert.ok(data.reset.transactions >= 3);
    assert.equal(data.reset.budgets, 2);

    const tx = await call<{ transactions: unknown[] }>('GET', '/transactions');
    assert.equal(tx.data.transactions.length, 0);
    const fresh = await accounts();
    assert.deepEqual(
      fresh.map((a) => [a.type, a.balance]),
      [
        ['bank', 0],
        ['cash', 0],
      ],
    );
    assert.ok((await categories('expense')).length > 50);
  });

  await test('the session survives the reset', async () => {
    const { status } = await call('GET', '/users/me');
    assert.equal(status, 200);
  });

  console.log('\nClosing the account');

  await test('closing the account also removes people', async () => {
    const { PersonModel } = await import('../modules/people/person.model');
    const person = await call('POST', '/people', { name: 'Papa' });
    assert.equal(person.status, 201);
    const { status } = await call('DELETE', '/users/me', { password: PASSWORD, confirm: 'DELETE' });
    assert.equal(status, 200);
    assert.equal(await PersonModel.countDocuments({ userId: user._id }), 0);
    assert.equal(await UserModel.countDocuments({ _id: user._id }), 0);
  });

  server.close();
  await mongoose.connection.db?.dropDatabase();
  await disconnectDatabase();

  console.log(`\n${'='.repeat(60)}\n${passed} passed, ${failed} failed\n`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
