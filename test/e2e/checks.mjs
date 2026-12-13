import assert, { AssertionError } from 'node:assert/strict';

export function failureDiagnostic(error) {
  return error instanceof AssertionError
    ? { label: 'FUNCTIONAL', exitCode: 1 }
    : { label: 'ENVIRONMENT', exitCode: 2 };
}

function checkObject(value, field) {
  assert.ok(
    value !== null && typeof value === 'object' && !Array.isArray(value),
    `Expected an object at ${field}`,
  );
}

function checkList(value, field, length) {
  assert.ok(Array.isArray(value), `Expected an array at ${field}`);
  assert.equal(value.length, length, field);
  value.forEach((item, index) => checkObject(item, `${field}[${index}]`));
}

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
  checkList(households, 'households', 1);
  const [household] = households;
  assert.ok(typeof household.id === 'string' && household.id.length > 0);
  assert.equal(household.name, 'Demo household');
  assert.equal(household.baseCurrency, 'EUR');
  assert.equal(household.timezone, 'Europe/Paris');
  const base = '/households/' + household.id;
  const collection = await get(base + '/accounts');
  checkObject(collection, 'accounts');
  const accounts = collection.items;
  checkList(accounts, 'accounts.items', 2);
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
  const transactions = await get(base + '/transactions');
  checkObject(transactions, 'transactions');
  assert.equal(transactions.total, 4);
  checkList(transactions.items, 'transactions.items', 4);
  const [market, transfer, rent, payroll] = transactions.items;
  assert.equal(market.label, 'Market');
  assert.equal(market.bookingDate, '2025-08-05');
  assert.equal(market.account?.name, 'Checking');
  assert.equal(market.origin, 'import');
  checkObject(market.category, 'market.category');
  assert.equal(market.category.id, categoryId);
  assert.equal(market.category.name, 'Demo groceries');
  checkAmount(market.economicAmount, '-12.50');
  assert.equal(transfer.operationType, 'transfer');
  checkObject(transfer.source, 'transfer.source');
  checkObject(transfer.destination, 'transfer.destination');
  assert.equal(transfer.source.label, 'Reserve');
  assert.equal(transfer.destination.label, 'Deposit');
  assert.equal(transfer.source.account?.name, 'Checking');
  assert.equal(transfer.destination.account?.name, 'Savings');
  checkAmount(transfer.source.accountAmount, '-125');
  checkAmount(transfer.destination.accountAmount, '125');
  assert.equal(rent.label, 'Rent');
  assert.equal(rent.category, null);
  checkAmount(rent.economicAmount, '-40.25');
  assert.equal(payroll.label, 'Payroll');
  checkAmount(payroll.economicAmount, '300');

  const summary = await get(base + '/summary');
  checkObject(summary, 'summary');
  checkAmount(summary.assets, '847.25');
  checkAmount(summary.liabilities, '0');
  checkAmount(summary.netWorth, '847.25');
  checkMonthlyReport(await get(base + '/monthly-flows/2025-08'));
}

export function checkMonthlyReport(report) {
  checkObject(report, 'monthly-flows/2025-08');
  checkObject(report.income, 'report.income');
  checkObject(report.expenses, 'report.expenses');
  checkAmount(report.income.total, '300');
  checkAmount(report.expenses.total, '52.75');
  checkAmount(report.netFlow, '247.25');
}
