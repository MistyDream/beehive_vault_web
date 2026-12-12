import assert from 'node:assert/strict';

export function checkAmount(actual, expected) {
  function decimal(value) {
    assert.equal(typeof value, 'string');
    // Match a signed decimal with up to four fractional digits. No captures.
    assert.match(value, /^-?\d+(?:\.\d{1,4})?$/);
    const [whole, fraction = ''] = value.split('.');
    return whole + '.' + fraction.padEnd(4, '0');
  }
  assert.equal(decimal(actual), decimal(expected));
}

export function checkSources(url, rows, filters, expected) {
  assert.equal(url.pathname, '/en/transactions');
  const query = {
    dateFrom: '2025-08-01',
    dateTo: '2025-08-31',
    ...filters,
  };
  assert.deepEqual([...url.searchParams].sort(), Object.entries(query).sort());
  assert.deepEqual(rows, expected);
}

export async function checkPersisted(get, categoryId) {
  const households = await get('/households');
  assert.equal(households.length, 1);
  assert.equal(households[0].name, 'Demo household');
  assert.equal(households[0].baseCurrency, 'EUR');
  assert.equal(households[0].timezone, 'Europe/Paris');
  const base = '/households/' + households[0].id;
  const { items: accounts } = await get(base + '/accounts');
  assert.equal(accounts?.length, 2);
  for (const [name, initial, current] of [
    ['Checking', '500', '622.25'],
    ['Savings', '100', '225'],
  ]) {
    const account = accounts.find((item) => item.name === name);
    assert.ok(account, name);
    assert.equal(account.balanceDate, '2025-07-31');
    checkAmount(account.latestBalance, initial);
    checkAmount(account.calculatedBalance, current);
  }
  const { total, items } = await get(base + '/transactions');
  assert.equal(total, 4);
  assert.equal(items?.length, 4);
  const [market, transfer, rent, payroll] = items;
  assert.equal(market.label, 'Market');
  assert.equal(market.bookingDate, '2025-08-05');
  assert.equal(market.account?.name, 'Checking');
  assert.equal(market.origin, 'import');
  assert.equal(market.category?.id, categoryId);
  assert.equal(market.category.name, 'Demo groceries');
  checkAmount(market.economicAmount, '-12.50');
  assert.equal(transfer.operationType, 'transfer');
  assert.equal(transfer.source?.label, 'Reserve');
  assert.equal(transfer.destination?.label, 'Deposit');
  assert.equal(transfer.source?.account?.name, 'Checking');
  assert.equal(transfer.destination?.account?.name, 'Savings');
  checkAmount(transfer.source.accountAmount, '-125');
  checkAmount(transfer.destination.accountAmount, '125');
  assert.equal(rent.label, 'Rent');
  assert.equal(rent.category, null);
  checkAmount(rent.economicAmount, '-40.25');
  assert.equal(payroll.label, 'Payroll');
  checkAmount(payroll.economicAmount, '300');

  const summary = await get(base + '/summary');
  checkAmount(summary.assets, '847.25');
  checkAmount(summary.liabilities, '0');
  checkAmount(summary.netWorth, '847.25');
  const report = await get(base + '/monthly-flows/2025-08');
  checkAmount(report.income?.total, '300');
  checkAmount(report.expenses?.total, '52.75');
  checkAmount(report.netFlow, '247.25');
}
