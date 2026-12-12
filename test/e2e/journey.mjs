import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { checkPersisted, checkSources } from './checks.mjs';

async function createAccount(page, kind, name, balance) {
  await page.activate('.accounts-page__add');
  await page.fill('#account-kind', kind);
  await page.fill('#account-name', name);
  await page.fill('#account-initial-balance', balance);
  await page.fill('#account-balance-date', '2025-07-31');
  await page.submit();
  await page.expectText('.account-detail h1', name);
  await page.expectText(
    '.account-detail__current-balance .bh-currency-display',
    balance + ' €',
  );
}

async function createTransaction(page, nature, date, label, amount) {
  await page.activate('.transactions-page header a[href*="/transactions/new"]');
  await page.chooseRadio('nature', nature);
  await page.chooseRadio('effect', 'standard');
  await page.fill('#transaction-accountId', 'Checking');
  await page.fill('#transaction-amount', amount);
  await page.fill('#transaction-bookingDate', date);
  await page.fill('#transaction-label', label);
  await page.submit();
  await page.expectText('.transaction-detail h1', label);
  await page.activate('.transaction-back');
}

async function transfer(page) {
  await page.activate('.transactions-page header a[href*="/transactions/new"]');
  await page.chooseRadio('nature', 'transfer');
  await page.fill('#transaction-amount', '125.00');
  for (const [role, account, label] of [
    ['source', 'Checking', 'Reserve'],
    ['destination', 'Savings', 'Deposit'],
  ]) {
    await page.fill(`#transaction-${role}-accountId`, account);
    await page.fill(`#transaction-${role}-bookingDate`, '2025-08-04');
    await page.fill(`#transaction-${role}-label`, label);
  }
  await page.submit();
  await page.expectText('.transaction-movement .bh-currency-display', [
    '-125.00 €',
    '+125.00 €',
  ]);
}

async function importStatement(page) {
  await page.navigate('/transactions');
  await page.activate(
    '.transactions-page header a[href*="/transactions/import"]',
  );
  await page.fill('#csv-accountId', 'Checking');
  await page.upload('#csv-file', resolve('test/e2e/statement.csv'));
  await page.expectText('#csv-file + span', 'statement.csv');
  await page.submit();
  await page.fill('#csv-bookingDate', 'Date');
  await page.fill('#csv-label', 'Description');
  await page.fill('#csv-amount', 'Amount');
  await page.submit();
  await page.expectText('.csv-rows .bh-currency-display', '-12.50 €');
  await page.activate('#csv-line-2');
  await page.fill('#csv-nature-2', 'expense');
  await page.fill('#csv-effect-2', 'standard');
  await page.submit();
  await page.waitFor('#csv-fileName');
  await page.submit();
  await page.expectText(
    '.csv-import form > p[role="status"]',
    '1 row imported · No duplicates',
  );
  await page.activate('.csv-import form a[href*="/transactions?"]');
  await page.expectText('.transaction-row strong', [
    'Market',
    'Reserve',
    'Rent',
    'Payroll',
  ]);
  await page.activate('.transaction-row');
  await page.expectText('.transaction-detail h1', 'Market');
  await page.expectText(
    '.transaction-detail__metadata',
    'Expense · Uncategorized',
  );
  await page.activate('.transaction-detail a[href*="/edit"]');
  const categoryId = await page.fill(
    '#transaction-categoryId',
    'Demo groceries',
  );
  await page.submit();
  await page.expectText(
    '.transaction-detail__metadata',
    'Expense · Demo groceries',
  );
  return categoryId;
}

async function overview(page) {
  await page.open('');
  await page.expectText('.account-composition__details strong', [
    'Everyday accounts',
    'Savings and investments',
  ]);
  await page.expectText('.account-composition__amount', [
    '622.25 €',
    '225.00 €',
  ]);
  await page.expectText('.net-worth-summary__values dd', [
    '847.25 €',
    '847.25 €',
    '0.00 €',
  ]);
  await page.activate('.current-month-summary__report-link');
  await page.activate('.report-period');
  await page.fill('.report-picker input[name="year"]', '2025');
  await page.activate('.report-picker button[value="2025-08"]');
  await page.waitFor('.report-period time[datetime="2025-08"]');
}

async function report(page, categoryId) {
  await page.expectText('.report-totals .bh-currency-display', [
    '300.00 €',
    '52.75 €',
    '+247.25 €',
  ]);
  await page.expectText('.report-totals small', [
    '1 transaction',
    '2 transactions',
  ]);
  await page.expectText(
    '.report-row[href*="categoryId="] .bh-currency-display',
    '12.50 €',
  );
  const income = { nature: 'income' };
  const expense = { nature: 'expense' };
  const sources = [
    ['.report-metric[href*="nature=income"]', income, ['Payroll']],
    ['.report-metric[href*="nature=expense"]', expense, ['Market', 'Rent']],
    [
      '.report-row[href*="categoryId="]',
      { ...expense, categoryId },
      ['Market'],
    ],
    [
      '.report-row[href*="nature=expense"][href*="uncategorized=true"]',
      { ...expense, uncategorized: 'true' },
      ['Rent'],
    ],
    [
      '.report-row[href*="nature=income"][href*="uncategorized=true"]',
      { ...income, uncategorized: 'true' },
      ['Payroll'],
    ],
    ['.report-all', {}, ['Market', 'Reserve', 'Rent', 'Payroll']],
  ];
  for (const [index, [selector, filters, labels]] of sources.entries()) {
    if (index) await page.open('/monthly-report/2025-08');
    await page.activate(selector);
    const rows = await page.waitFor('.transaction-row strong');
    checkSources(new URL(await page.url()), rows, filters, labels);
  }
}

export async function journey(page, get) {
  console.log('Household and accounts');
  await page.open('');
  await page.waitFor('.household-creation-form h1:focus');
  await page.tab();
  await page.waitFor('#household-name:focus');
  await page.fill('#household-name', 'Demo household');
  await page.fill('#household-timezone', 'Europe/Paris');
  await page.submit();
  await page.waitFor('.overview-page__content');
  await page.navigate('/accounts');
  await createAccount(page, 'checking', 'Checking', '500.00');
  await page.activate('.account-detail__back');
  await createAccount(page, 'savings', 'Savings', '100.00');

  console.log('Income, expense and transfer');
  await page.navigate('/transactions');
  await createTransaction(page, 'income', '2025-08-01', 'Payroll', '300.00');
  await createTransaction(page, 'expense', '2025-08-03', 'Rent', '40.25');
  await transfer(page);

  console.log('Expense category and statement');
  await page.open('/categories');
  await page.activate('.categories-page__header button');
  await page.fill('#category-name', 'Demo groceries');
  await page.submit();
  await page.waitFor('button[aria-label="Rename Demo groceries"]');
  const categoryId = await importStatement(page);
  assert.ok(categoryId);

  console.log('Persisted balances and operations');
  await checkPersisted(get, categoryId);
  console.log('Overview and monthly report');
  await overview(page);
  await report(page, categoryId);
}
