import { readFileSync } from 'node:fs';
import { DOMWrapper, enableAutoUnmount } from '@vue/test-utils';
import {
  mockNuxtImport,
  mountSuspended,
  registerEndpoint,
} from '@nuxt/test-utils/runtime';
import { getQuery, readBody, setResponseStatus } from 'h3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';

import App from '~/app.vue';
import { resizeViewport } from './viewport';
import type { Account, AccountCollection } from '~/types/account';
import type { Category } from '~/types/category';
import type { OperationPage } from '~/types/operation';
import type { MonthlyFlowReport } from '~/types/report';
import type {
  CreateTransactionRequest,
  TransactionOperation,
  UpdateTransactionRequest,
} from '~/types/transaction';
import type {
  CreateTransferRequest,
  Transfer,
  TransferOperation,
  UpdateTransferRequest,
} from '~/types/transfer';

const { global: i18n } = createI18n({
  legacy: false,
  locale: 'fr',
  messages: {
    fr: JSON.parse(readFileSync('i18n/locales/fr-FR.json', 'utf8')),
    en: JSON.parse(readFileSync('i18n/locales/en-US.json', 'utf8')),
  },
});
mockNuxtImport('useI18n', () => () => i18n);

const householdId = 'household-personal';
const timestamp = '2026-09-10T12:00:00Z';
const account: Account = {
  id: 'account-checking',
  householdId,
  name: 'Checking account',
  kind: 'checking',
  currency: 'EUR',
  institutionId: null,
  latestBalance: null,
  balanceDate: null,
  calculatedBalance: '0',
  archivedAt: null,
  createdAt: timestamp,
  updatedAt: timestamp,
};
const accountSummary = {
  id: account.id,
  name: account.name,
  kind: account.kind,
  archived: false,
};
const savingsAccount = {
  ...account,
  id: 'account-savings',
  name: 'Savings account',
  kind: 'savings' as const,
};
const category: Category = {
  id: 'category-groceries',
  householdId,
  name: 'Groceries',
  kind: 'expense',
  archivedAt: null,
  createdAt: timestamp,
  updatedAt: timestamp,
};
const transaction: TransactionOperation = {
  operationType: 'transaction',
  id: 'transaction-refund',
  householdId,
  label: 'Store refund',
  bookingDate: '2026-09-10',
  nature: 'expense',
  amount: '9007199254740993.2501',
  economicAmount: '9007199254740993.2501',
  accountAmount: '9007199254740993.2501',
  effect: 'reversal',
  category: null,
  origin: 'import',
  note: 'Returned item',
  account: accountSummary,
  createdAt: timestamp,
  updatedAt: timestamp,
};
const transfer: TransferOperation = {
  operationType: 'transfer',
  id: 'transfer-savings',
  householdId,
  bookingDate: '2026-09-10',
  amount: '120.125',
  createdAt: timestamp,
  updatedAt: timestamp,
  source: {
    transactionId: 'movement-sent',
    account: accountSummary,
    bookingDate: '2026-09-10',
    label: 'Move savings',
    accountAmount: '-120.125',
    note: 'September reserve',
  },
  destination: {
    transactionId: 'movement-received',
    account: {
      id: savingsAccount.id,
      name: savingsAccount.name,
      kind: savingsAccount.kind,
      archived: false,
    },
    bookingDate: '2026-09-11',
    label: 'Receive savings',
    accountAmount: '120.125',
    note: 'Reserve credited',
  },
};
const transferDetail: Transfer = {
  id: transfer.id,
  householdId,
  amount: transfer.amount,
  createdAt: timestamp,
  updatedAt: timestamp,
  source: {
    transactionId: transfer.source.transactionId,
    accountId: account.id,
    bookingDate: transfer.source.bookingDate,
    label: transfer.source.label,
    amount: transfer.source.accountAmount,
    note: transfer.source.note,
  },
  destination: {
    transactionId: transfer.destination.transactionId,
    accountId: savingsAccount.id,
    bookingDate: transfer.destination.bookingDate,
    label: transfer.destination.label,
    amount: transfer.destination.accountAmount,
    note: transfer.destination.note,
  },
};
const income: TransactionOperation = {
  ...transaction,
  id: 'transaction-income',
  label: 'Salary deposit',
  nature: 'income',
  amount: '2500',
  economicAmount: '2500',
  accountAmount: '2500',
  effect: 'standard',
};
const olderOperation: TransactionOperation = {
  ...transaction,
  id: 'transaction-older',
  bookingDate: '2026-09-09',
  label: 'Earlier purchase',
};
const categorizedExpenses = [
  { label: 'Market purchase', bookingDate: '2026-09-10' },
  { label: 'Bakery purchase', bookingDate: '2026-09-09' },
  { label: 'Supermarket purchase', bookingDate: '2026-09-08' },
].map<TransactionOperation>((operation, index) => ({
  ...transaction,
  ...operation,
  id: `transaction-groceries-${index}`,
  amount: '24.50',
  economicAmount: '-24.50',
  accountAmount: '-24.50',
  effect: 'standard',
  category: {
    id: category.id,
    name: category.name,
    kind: category.kind,
    archived: false,
  },
  note: 'September reserve',
}));
const accounts: AccountCollection = {
  items: [account, savingsAccount],
  totals: { daily: '0', savings: '0', liabilities: '0' },
};
const archivedAccount = {
  ...account,
  id: 'archived',
  name: 'Old account',
  kind: 'loan' as const,
  archivedAt: timestamp,
};
const salary: Category = {
  ...category,
  id: 'salary',
  name: 'Salary',
  kind: 'income',
};
const writes: UpdateTransactionRequest[] = [];
const transferWrites: UpdateTransferRequest[] = [];
const deletions: string[] = [];
let currentTransfer = transferDetail;
let deletedId = '';
let rejectWrite = false;
const basePath = `/api/households/${householdId}`;
let listRequests: ReturnType<typeof getQuery>[] = [];
let transferRequests = 0;
let listUnavailable = false;
let emptyHousehold = false;
let listBarrier: Promise<void> | undefined;
let writeBarrier: Promise<void> | undefined;
let institutionsBarrier: Promise<void> | undefined;
let activeAccounts = accounts;
let accountRequests = 0;
let householdCurrency = 'EUR';
let transactionDetail = transaction;

function deferWrite() {
  let release = () => {};
  writeBarrier = new Promise((resolve) => {
    release = resolve;
  });
  return release;
}

registerEndpoint('/api/households', () => [
  {
    id: householdId,
    name: 'Personal household',
    baseCurrency: householdCurrency,
    timezone: 'Europe/Paris',
    createdAt: timestamp,
    updatedAt: timestamp,
  },
]);
registerEndpoint('/api/institutions', async () => {
  await institutionsBarrier;
  return [];
});
registerEndpoint(`${basePath}/accounts`, (event) => {
  if (getQuery(event).status === 'archived') {
    return { ...accounts, items: [archivedAccount] };
  }
  accountRequests++;
  return activeAccounts;
});
registerEndpoint(`${basePath}/accounts/${account.id}`, () => account);
registerEndpoint(
  `${basePath}/accounts/${archivedAccount.id}`,
  () => archivedAccount,
);
registerEndpoint(
  `${basePath}/accounts/${savingsAccount.id}`,
  () => savingsAccount,
);
registerEndpoint(`${basePath}/accounts/${account.id}/balances`, () => []);
registerEndpoint(`${basePath}/monthly-flows/2025-08`, (): MonthlyFlowReport => {
  const empty = { total: '0', transactionCount: 0, categories: [] };
  const deleted = deletedId === transaction.id;
  return {
    month: '2025-08',
    dateFrom: '2025-08-01',
    dateTo: '2025-08-31',
    currency: 'EUR',
    income: empty,
    expenses: deleted
      ? empty
      : {
          total: '24.50',
          transactionCount: 1,
          categories: [
            {
              categoryId: category.id,
              categoryName: category.name,
              amount: '24.50',
              transactionCount: 1,
            },
          ],
        },
    netFlow: deleted ? '0' : '-24.50',
  };
});
registerEndpoint(`${basePath}/categories`, () => [category, salary]);
registerEndpoint(`${basePath}/transactions`, async (event) => {
  const query = getQuery(event);
  listRequests.push(query);
  await listBarrier;
  if (listUnavailable) {
    setResponseStatus(event, 400);
    return {
      type: 'urn:problem:invalid-query',
      title: 'The service rejected this query',
      status: 400,
      code: 'query_validation_failed',
    };
  }
  const page = Number(query.page);
  const noMatches = emptyHousehold || query.search === 'missing';
  const operations = noMatches
    ? []
    : query.categoryId === category.id
      ? categorizedExpenses
      : [transactionDetail, transfer, income, olderOperation].filter(
          ({ id }) => id !== deletedId,
        );
  const limit = 2;
  const response: OperationPage = {
    items: operations.slice((page - 1) * limit, page * limit),
    page,
    limit,
    total: operations.length,
  };
  return response;
});
registerEndpoint(`${basePath}/transactions/${transaction.id}`, {
  method: 'GET',
  handler: () => transactionDetail,
});
registerEndpoint(`${basePath}/transactions/created`, () => transactionDetail);
registerEndpoint(`${basePath}/transactions`, {
  method: 'POST',
  async handler(event) {
    const body = await readBody<CreateTransactionRequest>(event);
    writes.push(body);
    await writeBarrier;
    if (rejectWrite) {
      setResponseStatus(event, 422);
      return {
        type: 'urn:beehive-vault:problem:validation-error',
        title: 'Request validation failed',
        code: 'validation_error',
        status: 422,
        errors: [
          {
            location: 'body',
            pointer: '#/categoryId',
            code: 'invalid_category',
            detail: 'Internal category details',
          },
        ],
      };
    }
    const { categoryId, ...fields } = body;
    transactionDetail = {
      ...transaction,
      ...fields,
      id: 'created',
      category: categoryId ? { ...category, archived: false } : null,
      origin: 'manual',
      economicAmount: body.amount,
      accountAmount: body.amount,
    };
    return transactionDetail;
  },
});
registerEndpoint(`${basePath}/transactions/${transaction.id}`, {
  method: 'PATCH',
  async handler(event) {
    const body = await readBody<UpdateTransactionRequest>(event);
    writes.push(body);
    await writeBarrier;
    const { categoryId, ...fields } = body;
    if (
      transactionDetail.origin === 'import' &&
      fields.nature &&
      fields.nature !== transactionDetail.nature
    ) {
      // The API preserves the bank amount and adjusts the imported movement.
      fields.effect =
        transactionDetail.effect === 'reversal' ? 'standard' : 'reversal';
    }
    transactionDetail = {
      ...transactionDetail,
      ...fields,
      category: categoryId === null ? null : transactionDetail.category,
    };
    return transactionDetail;
  },
});
registerEndpoint(`${basePath}/transfers/${transfer.id}`, {
  method: 'GET',
  handler: (event) => {
    transferRequests++;
    if (deletedId === transfer.id) {
      setResponseStatus(event, 404);
      return {
        type: 'urn:beehive-vault:problem:transfer-not-found',
        title: 'Transfer not found',
        code: 'transfer_not_found',
        status: 404,
      };
    }
    return currentTransfer;
  },
});
registerEndpoint(`${basePath}/transfers`, {
  method: 'POST',
  async handler(event) {
    const body = await readBody<CreateTransferRequest>(event);
    transferWrites.push(body);
    await writeBarrier;
    if (rejectWrite) {
      setResponseStatus(event, 422);
      return {
        type: 'urn:beehive-vault:problem:validation-error',
        title: 'Request validation failed',
        code: 'validation_error',
        status: 422,
        errors: [
          {
            location: 'body',
            pointer: '#/destination/label',
            code: 'invalid_length',
            detail: 'Internal transfer details',
          },
        ],
      };
    }
    return currentTransfer;
  },
});
registerEndpoint(`${basePath}/transfers/${transfer.id}`, {
  method: 'PATCH',
  async handler(event) {
    const body = await readBody<UpdateTransferRequest>(event);
    transferWrites.push(body);
    currentTransfer = {
      ...transferDetail,
      source: { ...transferDetail.source, ...body.source },
      destination: { ...transferDetail.destination, ...body.destination },
    };
    return currentTransfer;
  },
});
for (const operation of [transaction, transfer]) {
  const path = `${basePath}/${operation.operationType}s/${operation.id}`;
  registerEndpoint(path, {
    method: 'DELETE',
    async handler(event) {
      deletions.push(path);
      await writeBarrier;
      if (rejectWrite) {
        setResponseStatus(event, 500);
        return {
          type: 'urn:beehive-vault:problem:internal-error',
          title: 'Internal deletion details',
          code: 'internal_error',
          status: 500,
        };
      }
      deletedId = operation.id;
      setResponseStatus(event, 204);
      return null;
    },
  });
}

enableAutoUnmount(afterEach);

beforeEach(() => {
  i18n.locale.value = 'fr';
  writes.length = 0;
  transferWrites.length = 0;
  deletions.length = 0;
  deletedId = '';
  currentTransfer = transferDetail;
  rejectWrite = false;
  listRequests = [];
  transferRequests = 0;
  listUnavailable = false;
  emptyHousehold = false;
  listBarrier = undefined;
  writeBarrier = undefined;
  institutionsBarrier = undefined;
  activeAccounts = accounts;
  accountRequests = 0;
  householdCurrency = 'EUR';
  transactionDetail = transaction;
  clearNuxtData();
  clearNuxtState('transaction-list-visits');
});

describe('transaction form', () => {
  const detailPath = `/transactions/transaction/${transaction.id}`;
  const filteredList = `/transactions?nature=expense&accountId=${account.id}`;

  async function openCreationFromSecondPage(route: string) {
    const wrapper = await mountSuspended(App, { route });
    await vi.waitFor(() =>
      expect(wrapper.findAll('.transaction-row')).toHaveLength(2),
    );
    await wrapper.get('.transactions-load-more').trigger('click');
    await vi.waitFor(() =>
      expect(wrapper.findAll('.transaction-row')).toHaveLength(4),
    );
    await wrapper.get('a[href^="/transactions/new"]').trigger('click');
    await vi.waitFor(() =>
      expect(wrapper.find('.transaction-form').exists()).toBe(true),
    );
    return wrapper;
  }

  it('validates both accounts and creates one transfer after a field rejection', async () => {
    const route = `/transactions?accountId=${account.id}&nature=transfer`;
    const wrapper = await openCreationFromSecondPage(route);
    const form = wrapper.get('.transaction-form');
    await form.get('[value="transfer"]').setValue();
    for (const role of ['source', 'destination']) {
      const date = form.get(`#transaction-${role}-bookingDate`);
      expect(date.attributes('required')).toBeDefined();
      const label = form.get(`label[for="${date.attributes('id')}"]`);
      expect(label.text()).toContain('Date');
    }
    expect(form.find('[name="effect"]').exists()).toBe(false);
    expect(form.find('[name="categoryId"]').exists()).toBe(false);
    expect(form.text()).not.toContain(archivedAccount.name);
    expect(form.text()).toContain('EUR');
    const amount = form.get('[name="amount"]');
    await amount.setValue('0,0000');
    await form.get('#transaction-source-label').setValue(transfer.source.label);
    await form.get('#transaction-source-bookingDate').setValue('2026-09-10');
    await form.get('#transaction-source-note').setValue('September reserve');
    const destination = form.get('#transaction-destination-accountId');
    await destination.setValue(account.id);
    const label = form.get('#transaction-destination-label');
    await label.setValue('Invalid label');
    await form
      .get('#transaction-destination-bookingDate')
      .setValue('2026-09-11');
    await form.trigger('submit');
    expect(amount.attributes('aria-invalid')).toBe('true');
    await amount.setValue('120,1250');
    await form.trigger('submit');
    expect(amount.attributes('aria-invalid')).toBeUndefined();
    expect(destination.attributes('aria-invalid')).toBe('true');
    expect(form.text()).toContain('différent');
    expect(transferWrites).toEqual([]);
    await destination.setValue(savingsAccount.id);
    rejectWrite = true;
    await form.trigger('submit');
    await vi.waitFor(() =>
      expect(label.attributes('aria-invalid')).toBe('true'),
    );
    expect(form.text()).not.toContain('Internal transfer details');
    expect(label.element).toHaveProperty('value', 'Invalid label');
    rejectWrite = false;
    await label.setValue(transfer.destination.label);
    await form.trigger('submit');
    await vi.waitFor(() =>
      expect(wrapper.findAll('.transaction-movement')).toHaveLength(2),
    );
    expect(writes).toEqual([]);
    expect(transferWrites).toHaveLength(2);
    expect(transferWrites[1]).toEqual({
      amount: '120.1250',
      source: {
        accountId: account.id,
        label: transfer.source.label,
        bookingDate: '2026-09-10',
        note: 'September reserve',
      },
      destination: {
        accountId: savingsAccount.id,
        label: transfer.destination.label,
        bookingDate: '2026-09-11',
        note: null,
      },
    });
    expect(useRouter().currentRoute.value.path).toBe(
      `/transactions/transfer/${transfer.id}`,
    );
    const count = listRequests.length;
    await wrapper.get('.transaction-back').trigger('click');
    await vi.waitFor(() =>
      expect(wrapper.findAll('.transaction-row')).toHaveLength(4),
    );
    expect(listRequests.slice(count)).toMatchObject([
      { nature: 'transfer', accountId: account.id, page: '1' },
      { nature: 'transfer', accountId: account.id, page: '2' },
    ]);
    expect(useRouter().currentRoute.value.fullPath).toBe(route);
  });

  it('reloads balances when a transfer completes during the first accounts load', async () => {
    const wrapper = await mountSuspended(App, {
      route: `/transactions/new?accountId=${account.id}`,
    });
    await vi.waitFor(() =>
      expect(wrapper.find('.transaction-form').exists()).toBe(true),
    );
    const form = wrapper.get('.transaction-form');
    await form.get('[value="transfer"]').setValue();
    await form.get('[name="amount"]').setValue(transfer.amount);
    await form.get('#transaction-source-label').setValue(transfer.source.label);
    await form
      .get('#transaction-destination-accountId')
      .setValue(savingsAccount.id);
    await form
      .get('#transaction-destination-label')
      .setValue(transfer.destination.label);
    const releaseTransfer = deferWrite();
    await form.trigger('submit');
    await vi.waitFor(() => expect(transferWrites).toHaveLength(1));

    let releaseInstitutions = () => {};
    institutionsBarrier = new Promise((resolve) => {
      releaseInstitutions = resolve;
    });
    const before = accountRequests;
    await useRouter().push('/accounts');
    await vi.waitFor(() => expect(accountRequests).toBe(before + 1));
    expect(wrapper.find('.accounts-page__loading').exists()).toBe(true);
    activeAccounts = {
      items: [
        { ...account, calculatedBalance: '-120.1250' },
        { ...savingsAccount, calculatedBalance: '120.1250' },
      ],
      totals: { daily: '-120.1250', savings: '120.1250', liabilities: '0' },
    };
    releaseTransfer();
    try {
      await vi.waitFor(() => expect(accountRequests).toBe(before + 2));
    } finally {
      releaseInstitutions();
    }
    await vi.waitFor(() =>
      expect(
        wrapper.findAll('.account-list__amount').map((row) => row.text()),
      ).toEqual(['-120,13 €', '120,13 €']),
    );
    expect(useRouter().currentRoute.value.path).toBe('/accounts');
  });

  it('edits both transfer movements together and reloads the detail', async () => {
    const path = `/transactions/transfer/${transfer.id}`;
    const route = `${path}?search=reserve`;
    const wrapper = await mountSuspended(App, { route });
    await vi.waitFor(() =>
      expect(wrapper.find('.transaction-movement').exists()).toBe(true),
    );
    await useRouter().push(wrapper.get('a[href*="/edit"]').attributes('href'));
    await vi.waitFor(() =>
      expect(wrapper.find('.transaction-form').exists()).toBe(true),
    );
    const form = wrapper.get('.transaction-form');
    expect(form.find('[value="expense"]').exists()).toBe(false);
    expect(form.find('[value="income"]').exists()).toBe(false);
    expect(form.get('#transaction-source-label').element).toHaveProperty(
      'value',
      transfer.source.label,
    );
    const note = form.get('#transaction-destination-note');
    expect(note.element).toHaveProperty('value', transfer.destination.note);
    await note.setValue('');
    await form.get('#transaction-source-label').setValue('Updated reserve');
    await form.trigger('submit');
    await vi.waitFor(() =>
      expect(wrapper.get('.transaction-movement').text()).toContain(
        'Updated reserve',
      ),
    );
    expect(transferWrites).toEqual([
      { source: { label: 'Updated reserve' }, destination: { note: null } },
    ]);
    expect(writes).toEqual([]);
    expect(wrapper.text()).not.toContain(transfer.destination.note);
    expect(useRouter().currentRoute.value.fullPath).toBe(route);
    expect(wrapper.get('.transaction-back').attributes('href')).toBe(
      '/transactions?search=reserve',
    );
  });

  it('keeps API movement signs when a transfer is made from a debt account', async () => {
    currentTransfer = {
      ...transferDetail,
      source: {
        ...transferDetail.source,
        accountId: archivedAccount.id,
        amount: '120.125',
      },
    };
    const path = `/transactions/transfer/${transfer.id}`;
    const wrapper = await mountSuspended(App, { route: `${path}/edit` });
    await vi.waitFor(() =>
      expect(wrapper.find('.transaction-form').exists()).toBe(true),
    );
    const form = wrapper.get('.transaction-form');
    expect(form.get('#transaction-source-accountId').element).toHaveProperty(
      'value',
      archivedAccount.id,
    );
    expect(form.get('#transaction-destination-accountId').text()).not.toContain(
      archivedAccount.name,
    );
    await form.get('button[type="button"]').trigger('click');
    await vi.waitFor(() =>
      expect(wrapper.findAll('.transaction-movement')).toHaveLength(2),
    );
    expect(wrapper.get('.transaction-movement').text()).toContain('+120,125');
    expect(transferWrites).toEqual([]);
    expect(useRouter().currentRoute.value.path).toBe(path);
  });

  it('restores both pages on cancel regardless of filter order', async () => {
    const wrapper = await openCreationFromSecondPage(filteredList);
    const requestCount = listRequests.length;
    await wrapper
      .get('.transaction-form button[type="button"]')
      .trigger('click');
    await vi.waitFor(() =>
      expect(useRouter().currentRoute.value.fullPath).toBe(filteredList),
    );
    await vi.waitFor(() =>
      expect(wrapper.findAll('.transaction-row')).toHaveLength(4),
    );
    expect(listRequests).toHaveLength(requestCount);
    expect(writes).toEqual([]);
  });

  it('reloads both filtered pages when a POST finishes after going back', async () => {
    const wrapper = await openCreationFromSecondPage(filteredList);
    const form = wrapper.get('.transaction-form');
    await form.get('[name="amount"]').setValue('12.34');
    await form.get('[name="label"]').setValue('Late refund');
    await form.get('[value="reversal"]').setValue();
    const release = deferWrite();
    await form.trigger('submit');
    await vi.waitFor(() => expect(writes).toHaveLength(1));
    useRouter().back();
    await vi.waitFor(() =>
      expect(wrapper.findAll('.transaction-row')).toHaveLength(4),
    );
    const requestCount = listRequests.length;
    release();
    await vi.waitFor(() => {
      expect(wrapper.get('.transaction-row').text()).toContain('Late refund');
      expect(wrapper.findAll('.transaction-row')).toHaveLength(4);
    });
    expect(useRouter().currentRoute.value.fullPath).toBe(filteredList);
    expect(listRequests.slice(requestCount)).toMatchObject([
      { accountId: account.id, nature: 'expense', page: '1' },
      { accountId: account.id, nature: 'expense', page: '2' },
    ]);
  });

  it('refreshes an open detail when a PATCH finishes after going back', async () => {
    transactionDetail = { ...transaction, origin: 'manual' };
    const wrapper = await mountSuspended(App, { route: detailPath });
    await vi.waitFor(() =>
      expect(wrapper.get('h1').text()).toBe(transaction.label),
    );
    await useRouter().push(`${detailPath}/edit`);
    await vi.waitFor(() =>
      expect(wrapper.find('.transaction-form').exists()).toBe(true),
    );
    const form = wrapper.get('.transaction-form');
    await form.get('[name="label"]').setValue('Updated after return');
    const release = deferWrite();
    await form.trigger('submit');
    await vi.waitFor(() => expect(writes).toHaveLength(1));
    useRouter().back();
    await vi.waitFor(() =>
      expect(wrapper.get('h1').text()).toBe(transaction.label),
    );
    release();
    await vi.waitFor(() =>
      expect(wrapper.get('h1').text()).toBe('Updated after return'),
    );
    expect(useRouter().currentRoute.value.path).toBe(detailPath);
  });

  it('only allows received income when reclassifying an imported refund', async () => {
    transactionDetail = {
      ...transaction,
      amount: '12.3456',
      economicAmount: '12.3456',
      accountAmount: '12.3456',
      category: { ...category, archived: false },
    };
    const wrapper = await mountSuspended(App, {
      route: `${detailPath}/edit`,
      attachTo: document.body,
    });
    await vi.waitFor(() =>
      expect(wrapper.find('.transaction-form').exists()).toBe(true),
    );
    const form = wrapper.get('.transaction-form');
    const standard = form.get('[value="standard"]');
    const reversal = form.get('[value="reversal"]');
    expect(standard.element).toHaveProperty('disabled', true);
    await form.get('[value="income"]').setValue();
    expect(reversal.element).toHaveProperty('disabled', true);
    expect(standard.element).toHaveProperty('disabled', false);
    expect(standard.element).toHaveProperty('checked', false);
    await form.trigger('submit');
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(standard.element),
    );
    expect(writes).toEqual([]);
    await standard.setValue();
    expect(standard.element).toHaveProperty('checked', true);
    await form.get('[value="expense"]').setValue();
    expect(standard.element).toHaveProperty('disabled', true);
    expect(reversal.element).toHaveProperty('disabled', false);
    expect(reversal.element).toHaveProperty('checked', false);
    await form.get('[value="income"]').setValue();
    await standard.setValue();
    await form.trigger('submit');
    await vi.waitFor(() =>
      expect(wrapper.get('.transaction-detail__metadata').text()).toBe(
        'Revenu · Non catégorisé',
      ),
    );
    expect(writes).toEqual([{ nature: 'income', categoryId: null }]);
    expect(useRouter().currentRoute.value.path).toBe(detailPath);
    expect(wrapper.get('.transaction-detail').text()).toContain(
      'Effet standard',
    );
    expect(
      wrapper
        .findAll('.bh-currency-display')
        .map((amount) => amount.text().split(' ')[0]),
    ).toEqual(['+12,3456', '12,3456', '+12,3456']);
  });

  it('creates a refund from a filtered list and reloads all visited pages', async () => {
    vi.setSystemTime(new Date('2026-09-30T22:00:00Z'));
    try {
      const route = `/transactions?accountId=${account.id}&nature=expense`;
      const wrapper = await openCreationFromSecondPage(route);
      const form = wrapper.get('.transaction-form');
      expect(form.get('[name="accountId"]').element).toHaveProperty(
        'value',
        account.id,
      );
      expect(form.text()).not.toContain(archivedAccount.name);
      expect(form.text()).toContain('EUR');
      expect(form.get('input[type="date"]').element).toHaveProperty(
        'value',
        '2026-10-01',
      );
      expect(form.get('[value="standard"]').element).toHaveProperty(
        'checked',
        true,
      );
      await form.get('[name="amount"]').setValue('20,50');
      await form.get('[name="label"]').setValue('Refund');
      await form.get('textarea').setValue('Returned');
      await form.get('[name="categoryId"]').setValue(category.id);
      await form.get('[value="reversal"]').setValue();
      expect(form.get('[name="categoryId"]').element).toHaveProperty(
        'value',
        category.id,
      );
      expect(form.get('[role="status"]').text()).toContain('vos dépenses');
      await form.trigger('submit');
      await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe('Refund'));
      expect(writes).toEqual([
        {
          accountId: account.id,
          amount: '20.50',
          bookingDate: '2026-10-01',
          nature: 'expense',
          effect: 'reversal',
          categoryId: category.id,
          label: 'Refund',
          note: 'Returned',
        },
      ]);
      expect(wrapper.text()).toContain('+20,50');
      expect(useRouter().currentRoute.value.path).toBe(
        '/transactions/transaction/created',
      );
      await wrapper.get('.transaction-back').trigger('click');
      await vi.waitFor(() =>
        expect(wrapper.findAll('.transaction-row')).toHaveLength(4),
      );
      expect(wrapper.get('.transaction-row').text()).toContain('Refund');
      expect(useRouter().currentRoute.value.fullPath).toBe(route);
    } finally {
      vi.useRealTimers();
    }
  });

  it('requires a new effect on nature change and preserves income fields on rejection', async () => {
    rejectWrite = true;
    const wrapper = await mountSuspended(App, {
      attachTo: document.body,
      route: '/transactions/new?accountId=archived',
    });
    await vi.waitFor(() =>
      expect(wrapper.find('.transaction-form').exists()).toBe(true),
    );
    const form = wrapper.get('.transaction-form');
    const accountField = form.get('[name="accountId"]');
    expect(accountField.element).toHaveProperty('value', '');
    await accountField.setValue(account.id);
    const amount = form.get('[name="amount"]');
    await amount.trigger('focus');
    await amount.setValue('9007199254740993.2501');
    await amount.trigger('blur');
    expect(amount.element).toHaveProperty(
      'value',
      '9\u202f007\u202f199\u202f254\u202f740\u202f993,2501',
    );
    await form.get('[name="label"]').setValue('Deposit');
    await form.get('input[type="date"]').setValue('2026-01-02');
    await form.get('textarea').setValue('January');
    const categories = form.get('[name="categoryId"]');
    expect(categories.text()).not.toContain(salary.name);
    await categories.setValue(category.id);
    await form.get('[name="nature"][value="income"]').setValue();
    expect(categories.element).toHaveProperty('value', '');
    expect(categories.text()).not.toContain(category.name);
    expect(categories.text()).toContain(salary.name);
    expect(form.text()).toContain('Remboursement versé');
    await form.trigger('submit');
    expect(writes).toEqual([]);
    const standard = form.get('[value="standard"]');
    expect(standard.element).toHaveProperty('checked', false);
    expect(standard.attributes('aria-invalid')).toBe('true');
    await standard.setValue();
    await categories.setValue(salary.id);
    await form.trigger('submit');
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(categories.element),
    );
    expect(categories.attributes('aria-describedby')).toContain(
      form.get('[role="alert"]').attributes('id'),
    );
    expect(form.text()).not.toContain('Internal category details');
    expect(categories.element).toHaveProperty('value', salary.id);
    expect(standard.element).toHaveProperty('checked', true);
    expect(writes).toEqual([
      {
        accountId: account.id,
        amount: '9007199254740993.2501',
        bookingDate: '2026-01-02',
        categoryId: salary.id,
        effect: 'standard',
        label: 'Deposit',
        nature: 'income',
        note: 'January',
      },
    ]);
    rejectWrite = false;
    await categories.setValue('');
    await form.trigger('submit');
    await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe('Deposit'));
    expect(writes[1]).toEqual({ ...writes[0], categoryId: null });
  });

  it('links multiple errors to their fields and cancels without writing', async () => {
    const wrapper = await mountSuspended(App, {
      attachTo: document.body,
      route: '/transactions/new?uncategorized=true',
    });
    await vi.waitFor(() =>
      expect(wrapper.find('.transaction-form').exists()).toBe(true),
    );
    const form = wrapper.get('.transaction-form');
    await form.trigger('submit');
    const summary = form.get('[role="alert"][tabindex="-1"]');
    expect(form.get('#transaction-bookingDate').attributes()).toHaveProperty(
      'required',
    );
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(summary.element),
    );
    expect(summary.findAll('a')).toHaveLength(3);
    await summary.get('a[href="#transaction-label"]').trigger('click');
    expect(document.activeElement).toBe(form.get('[name="label"]').element);
    await form.get('button[type="button"]').trigger('click');
    await vi.waitFor(() =>
      expect(useRouter().currentRoute.value.fullPath).toBe(
        '/transactions?uncategorized=true',
      ),
    );
    expect(writes).toEqual([]);
  });

  it('edits a manual refund and refreshes the detail and filtered list', async () => {
    transactionDetail = { ...transaction, origin: 'manual' };
    const route = '/transactions?search=refund';
    const wrapper = await mountSuspended(App, { route });
    await vi.waitFor(() =>
      expect(wrapper.find('.transaction-row').exists()).toBe(true),
    );
    await wrapper.get('.transaction-row').trigger('click');
    const edit = `${detailPath}/edit?search=refund`;
    await vi.waitFor(() =>
      expect(wrapper.find(`a[href="${edit}"]`).exists()).toBe(true),
    );
    await useRouter().push(edit);
    await vi.waitFor(() =>
      expect(wrapper.find('.transaction-form').exists()).toBe(true),
    );
    const form = wrapper.get('.transaction-form');
    expect(form.find('[value="transfer"]').exists()).toBe(false);
    expect(form.get('[value="reversal"]').element).toHaveProperty(
      'checked',
      true,
    );
    const amount = form.get('[name="amount"]');
    for (const invalid of ['-2', '0,0000', '1.23456', '1e5']) {
      await amount.setValue(invalid);
      await form.trigger('submit');
      expect(amount.attributes('aria-invalid')).toBe('true');
      expect(writes).toHaveLength(0);
    }
    await amount.setValue('12.3400');
    await form.get('[name="label"]').setValue('Updated refund');
    await form.get('textarea').setValue('');
    await form.trigger('submit');
    await vi.waitFor(() =>
      expect(wrapper.get('h1').text()).toBe('Updated refund'),
    );
    expect(writes).toEqual([
      { amount: '12.3400', label: 'Updated refund', note: null },
    ]);
    expect(wrapper.text()).toContain('Effet inversé');
    await wrapper.get('.transaction-back').trigger('click');
    await vi.waitFor(() =>
      expect(wrapper.get('.transaction-row').text()).toContain(
        'Updated refund',
      ),
    );
    expect(useRouter().currentRoute.value.fullPath).toBe(route);
  });

  it('updates only the note of an imported refund with an archived account', async () => {
    transactionDetail = {
      ...transaction,
      account: { ...accountSummary, id: archivedAccount.id, archived: true },
    };
    const wrapper = await mountSuspended(App, { route: `${detailPath}/edit` });
    await vi.waitFor(() =>
      expect(wrapper.find('.transaction-form').exists()).toBe(true),
    );
    const form = wrapper.get('.transaction-form');
    expect(form.get('[name="accountId"]').element).toHaveProperty(
      'value',
      archivedAccount.id,
    );
    expect(form.get('[value="reversal"]').element).toHaveProperty(
      'checked',
      true,
    );
    expect(form.get('[name="amount"]').attributes('readonly')).toBeDefined();
    await form.get('textarea').setValue('Corrected note');
    await form.trigger('submit');
    await vi.waitFor(() =>
      expect(writes).toEqual([{ note: 'Corrected note' }]),
    );
    await vi.waitFor(() =>
      expect(wrapper.get('.transaction-detail').text()).toContain(
        'Corrected note',
      ),
    );
  });

  it('clears an incompatible category and changes the effect when editing', async () => {
    transactionDetail = {
      ...transaction,
      origin: 'manual',
      category: { ...category, archived: false },
    };
    const wrapper = await mountSuspended(App, { route: `${detailPath}/edit` });
    await vi.waitFor(() =>
      expect(wrapper.find('.transaction-form').exists()).toBe(true),
    );
    const form = wrapper.get('.transaction-form');
    expect(form.get('[name="categoryId"]').element).toHaveProperty(
      'value',
      category.id,
    );
    await form.get('[value="income"]').setValue();
    expect(form.get('[value="reversal"]').element).toHaveProperty(
      'checked',
      false,
    );
    await form.get('[value="standard"]').setValue();
    await form.trigger('submit');
    await vi.waitFor(() =>
      expect(writes).toEqual([
        { categoryId: null, nature: 'income', effect: 'standard' },
      ]),
    );
    await vi.waitFor(() =>
      expect(wrapper.get('.transaction-detail__metadata').text()).toContain(
        'Revenu · Non catégorisé',
      ),
    );
  });
});

describe('individual operation deletion', () => {
  const dialog = () => document.querySelector('[role="alertdialog"]');
  const confirm = () =>
    dialog()?.querySelector<HTMLButtonElement>('button[type="submit"]');

  const transactionEffect =
    'Cette transaction sera retirée des rapports concernés. Le solde actuel ne peut changer que si la transaction est postérieure à la date du dernier rapprochement.';

  it.each([
    {
      locale: 'fr',
      operation: transaction,
      title: 'Supprimer cette transaction ?',
      effect: transactionEffect,
      warning: 'Cette action ne peut pas être annulée dans Beehive Vault.',
      action: 'Supprimer la transaction',
      cancel: 'Annuler',
    },
    {
      locale: 'en',
      operation: transaction,
      title: 'Delete this transaction?',
      effect:
        'This transaction will be removed from the affected reports. The current balance can change only if the transaction date is later than the last reconciliation date.',
      warning: 'This action cannot be undone in Beehive Vault.',
      action: 'Delete transaction',
      cancel: 'Cancel',
    },
    {
      locale: 'en',
      operation: transfer,
      title: 'Delete this transfer?',
      effect:
        'Both movements will be deleted together from the affected accounts.',
      warning: 'This action cannot be undone in Beehive Vault.',
      action: 'Delete transfer',
      cancel: 'Cancel',
    },
  ] as const)(
    'describes $operation.operationType deletion in $locale and cancels without writing',
    async ({ locale, operation, title, effect, warning, action, cancel }) => {
      i18n.locale.value = locale;
      const wrapper = await mountSuspended(App, {
        route: `/transactions/${operation.operationType}/${operation.id}`,
        attachTo: document.body,
      });
      const trigger = '.transaction-detail button[aria-haspopup="dialog"]';
      await vi.waitFor(() => expect(wrapper.find(trigger).exists()).toBe(true));
      const button = wrapper.get(trigger);
      await button.trigger('click');
      const label = document.getElementById(
        dialog()?.getAttribute('aria-labelledby') ?? '',
      );
      const description = document.getElementById(
        dialog()?.getAttribute('aria-describedby') ?? '',
      );
      expect(label?.textContent).toBe(title);
      expect(description?.textContent).toContain(effect);
      expect(description?.textContent).toContain(warning);
      expect(confirm()?.textContent?.trim()).toBe(action);
      const cancelButton = dialog()?.querySelector<HTMLButtonElement>(
        'form button[type="button"]',
      );
      expect(cancelButton?.textContent?.trim()).toBe(cancel);
      cancelButton?.click();
      await vi.waitFor(() => {
        expect(dialog()).toBeNull();
        expect(document.activeElement).toBe(button.element);
      });
      await button.trigger('click');
      await vi.waitFor(() =>
        expect(dialog()?.contains(document.activeElement)).toBe(true),
      );
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
      await vi.waitFor(() => {
        expect(dialog()).toBeNull();
        expect(document.activeElement).toBe(button.element);
      });
      expect(deletions).toEqual([]);
      expect(writes).toEqual([]);
      expect(transferWrites).toEqual([]);
    },
  );

  function reconciledAccounts(calculatedBalance: string): AccountCollection {
    return {
      items: [
        {
          ...account,
          balanceDate: '2025-08-10',
          latestBalance: '100.0000',
          calculatedBalance,
        },
      ],
      totals: {
        daily: calculatedBalance,
        savings: '0.0000',
        liabilities: '0.0000',
      },
    };
  }

  it.each([
    ['2025-08-09', '100.0000', '100,00 €'],
    ['2025-08-10', '100.0000', '100,00 €'],
    ['2025-08-11', '75.5000', '75,50 €'],
  ])(
    'shows the reported balance and expenses before and after deleting a purchase dated %s',
    async (bookingDate, balanceBefore, displayedBalance) => {
      transactionDetail = {
        ...categorizedExpenses[0]!,
        id: transaction.id,
        bookingDate,
      };
      activeAccounts = reconciledAccounts(balanceBefore);
      const wrapper = await mountSuspended(App, {
        route: '/accounts',
        attachTo: document.body,
      });
      const router = useRouter();
      const balance = () => wrapper.get('.account-list__amount').text();
      await vi.waitFor(() => expect(balance()).toBe(displayedBalance));
      await router.push('/monthly-report/2025-08');
      await vi.waitFor(() =>
        expect(wrapper.get('.report-row .bh-currency-display').text()).toBe(
          '24,50 €',
        ),
      );
      await router.push(`/transactions/transaction/${transaction.id}`);
      const trigger = '.transaction-detail button[aria-haspopup="dialog"]';
      await vi.waitFor(() => expect(wrapper.find(trigger).exists()).toBe(true));
      await wrapper.get(trigger).trigger('click');
      expect(dialog()?.querySelector('time')?.dateTime).toBe(bookingDate);
      expect(dialog()?.textContent).toContain(transactionEffect);
      confirm()?.click();
      await vi.waitFor(() =>
        expect(router.currentRoute.value.path).toBe('/transactions'),
      );
      expect(deletions).toEqual([`${basePath}/transactions/${transaction.id}`]);
      activeAccounts = reconciledAccounts('100.0000');
      await router.push('/accounts');
      await vi.waitFor(() => expect(balance()).toBe('100,00 €'));
      await router.push('/monthly-report/2025-08');
      await vi.waitFor(() =>
        expect(wrapper.get('.report-content').text()).toContain(
          i18n.t('monthly_report.empty'),
        ),
      );
      expect(wrapper.find('.report-row').exists()).toBe(false);
    },
  );

  it('shows a missing transfer when its detail reopens before DELETE completes', async () => {
    const wrapper = await mountSuspended(App, {
      route: '/transactions?search=reserve',
      attachTo: document.body,
    });
    const path = `/transactions/transfer/${transfer.id}`;
    const row = `.transaction-row[href^="${path}"]`;
    const trigger = '.transaction-detail button[aria-haspopup="dialog"]';
    await vi.waitFor(() => expect(wrapper.find(row).exists()).toBe(true));
    await wrapper.get(row).trigger('click');
    await vi.waitFor(() => expect(wrapper.find(trigger).exists()).toBe(true));
    await wrapper.get(trigger).trigger('click');
    const release = deferWrite();
    confirm()?.click();
    await vi.waitFor(() => expect(deletions).toHaveLength(1));

    useRouter().back();
    await vi.waitFor(() => expect(wrapper.find(row).exists()).toBe(true));
    await wrapper.get(row).trigger('click');
    await vi.waitFor(() =>
      expect(wrapper.findAll('.transaction-movement')).toHaveLength(2),
    );
    const readsBeforeDeletion = transferRequests;
    release();
    await vi.waitFor(() =>
      expect(wrapper.get('.transaction-detail [role="alert"]').text()).toBe(
        i18n.t('transactions.detail.not_found'),
      ),
    );
    expect(transferRequests).toBe(readsBeforeDeletion + 1);
    expect(wrapper.find(trigger).exists()).toBe(false);
    expect(useRouter().currentRoute.value.fullPath).toBe(
      `${path}?search=reserve`,
    );
    await wrapper.get('.transaction-back').trigger('click');
    await vi.waitFor(() =>
      expect(wrapper.find('.transaction-row').exists()).toBe(true),
    );
    expect(wrapper.find(row).exists()).toBe(false);
    expect(useRouter().currentRoute.value.fullPath).toBe(
      '/transactions?search=reserve',
    );
  });

  it('returns to the filtered list after deleting income from a direct link', async () => {
    transactionDetail = { ...income, id: transaction.id, origin: 'manual' };
    const wrapper = await mountSuspended(App, {
      route: `/transactions/transaction/${transaction.id}?nature=income`,
      attachTo: document.body,
    });
    const trigger = '.transaction-detail button[aria-haspopup="dialog"]';
    await vi.waitFor(() => expect(wrapper.find(trigger).exists()).toBe(true));
    await wrapper.get(trigger).trigger('click');
    expect(dialog()?.textContent).toContain(income.label);
    expect(dialog()?.textContent).toContain('rapports');
    confirm()?.click();
    await vi.waitFor(() =>
      expect(useRouter().currentRoute.value.fullPath).toBe(
        '/transactions?nature=income',
      ),
    );
    expect(deletions).toEqual([`${basePath}/transactions/${transaction.id}`]);
    expect(listRequests.at(-1)).toMatchObject({ nature: 'income', page: '1' });
  });

  it.each([transaction, transfer])(
    'confirms and deletes one $operationType then reloads the filtered list',
    async (operation) => {
      const route = `/transactions?accountId=${account.id}`;
      const wrapper = await mountSuspended(App, {
        route,
        attachTo: document.body,
      });
      const path = `/${operation.operationType}/${operation.id}`;
      const row = `.transaction-row[href*="${path}"]`;
      await vi.waitFor(() => expect(wrapper.find(row).exists()).toBe(true));
      await wrapper.get('.transactions-load-more').trigger('click');
      await vi.waitFor(() =>
        expect(wrapper.findAll('.transaction-row')).toHaveLength(4),
      );
      await wrapper.get(row).trigger('click');
      const trigger = '.transaction-detail button[aria-haspopup="dialog"]';
      await vi.waitFor(() => expect(wrapper.find(trigger).exists()).toBe(true));
      const button = wrapper.get<HTMLButtonElement>(trigger);
      button.element.focus();
      await button.trigger('click');
      expect(dialog()?.textContent).toContain('ne peut pas être annulée');
      expect(dialog()?.textContent).toContain(account.name);
      expect(dialog()?.querySelector('time')?.getAttribute('datetime')).toBe(
        operation.bookingDate,
      );
      if (operation.operationType === 'transfer') {
        expect(dialog()?.textContent).toContain(savingsAccount.name);
        expect(dialog()?.textContent).toContain('deux mouvements');
        expect(dialog()?.textContent).toContain('ensemble');
      } else {
        expect(dialog()?.textContent).toContain('solde');
        expect(dialog()?.textContent).toContain('rapports');
      }
      dialog()?.querySelector<HTMLButtonElement>('.bh-modal__close')?.click();
      await vi.waitFor(() =>
        expect(document.activeElement).toBe(button.element),
      );
      expect(deletions).toEqual([]);
      await button.trigger('click');
      rejectWrite = true;
      confirm()?.click();
      await vi.waitFor(() =>
        expect(dialog()?.querySelector('[role="alert"]')).toBeTruthy(),
      );
      expect(dialog()?.textContent).not.toContain('Internal deletion details');
      expect(document.activeElement).toBe(
        dialog()?.querySelector('[role="alert"]'),
      );
      expect(useRouter().currentRoute.value.path).toBe(`/transactions${path}`);
      rejectWrite = false;
      const release = deferWrite();
      confirm()?.click();
      await vi.waitFor(() => expect(confirm()?.disabled).toBe(true));
      expect(dialog()?.querySelector('[role="status"]')?.textContent).toContain(
        'Suppression',
      );
      release();
      await vi.waitFor(() =>
        expect(wrapper.findAll('.transaction-row')).toHaveLength(3),
      );
      expect(wrapper.find(row).exists()).toBe(false);
      expect(useRouter().currentRoute.value.fullPath).toBe(route);
      const target = `${basePath}/${operation.operationType}s/${operation.id}`;
      expect(deletions).toEqual([target, target]);
      if (operation.operationType === 'transfer') {
        expect(transferRequests).toBe(1);
      }
    },
  );
});

describe('transaction browsing', () => {
  it('uses the account link, appends the API page in order and restores it after a transfer detail', async () => {
    const wrapper = await mountSuspended(App, {
      route: `/accounts/${account.id}`,
      attachTo: document.body,
    });
    const accountListUrl = `/transactions?accountId=${account.id}`;
    const accountLink = () => wrapper.find(`a[href="${accountListUrl}"]`);
    await vi.waitFor(() => expect(accountLink().exists()).toBe(true));
    expect(
      wrapper
        .find(`a[href="/transactions/import?accountId=${account.id}"]`)
        .exists(),
    ).toBe(true);
    // Nuxt's mount helper stubs RouterLink, so follow its rendered href with the real router.
    const router = useRouter();
    await router.push(accountLink().attributes('href'));
    await vi.waitFor(() =>
      expect(wrapper.findAll('.transaction-row')).toHaveLength(2),
    );
    expect(listRequests.at(-1)).toEqual({
      accountId: account.id,
      page: '1',
      limit: '50',
    });
    expect(
      wrapper.findAll('.transaction-row').map((row) => row.text()),
    ).toEqual([
      expect.stringContaining(transaction.label),
      expect.stringContaining(transfer.source.label),
    ]);
    expect(wrapper.text()).toContain('Non catégorisé');
    expect(wrapper.text()).toContain(',2501');

    await wrapper.get('.transactions-load-more').trigger('click');
    await vi.waitFor(() =>
      expect(wrapper.findAll('.transaction-row')).toHaveLength(4),
    );
    expect(listRequests.at(-1)).toEqual({
      accountId: account.id,
      page: '2',
      limit: '2',
    });
    expect(
      wrapper.findAll('.transaction-day li').map((row) => row.text()),
    ).toEqual([
      expect.stringContaining(transaction.label),
      expect.stringContaining(transfer.source.label),
      expect.stringContaining(income.label),
      expect.stringContaining(olderOperation.label),
    ]);
    expect(wrapper.findAll('.transaction-day')).toHaveLength(2);
    expect(wrapper.find('a[href="/transactions/import"]').exists()).toBe(true);
    expect(wrapper.find('.transactions-load-more').exists()).toBe(false);
    const listRequestCount = listRequests.length;

    const transferLink = wrapper.get(
      'a.transaction-row[href*="/transfer/transfer-savings"]',
    );
    await transferLink.trigger('click');
    await vi.waitFor(() =>
      expect(wrapper.text()).toContain(transfer.destination.note),
    );
    expect(transferRequests).toBe(1);
    expect(wrapper.get('a[href*="/edit"]').attributes('href')).toBe(
      `/transactions/transfer/${transfer.id}/edit?accountId=${account.id}`,
    );
    const movements = wrapper.findAll('.transaction-movement');
    expect(movements).toHaveLength(2);
    expect(movements[0]?.text()).toContain(transfer.source.account.name);
    expect(movements[0]?.text()).toContain('-120,125');
    expect(movements[1]?.text()).toContain(transfer.destination.account.name);
    expect(movements[1]?.text()).toContain('+120,125');
    await wrapper.get('.transaction-back').trigger('click');
    await vi.waitFor(() =>
      expect(wrapper.findAll('.transaction-row')).toHaveLength(4),
    );
    expect(router.currentRoute.value.fullPath).toBe(accountListUrl);
    expect(listRequests).toHaveLength(listRequestCount);
    expect(document.activeElement).toBe(wrapper.get('h1').element);
  });

  it('sends URL filters, resets pagination after searching and prevents incompatible category choices', async () => {
    const wrapper = await mountSuspended(App, {
      route: `/transactions?accountId=${account.id}&dateFrom=2026-09-01&dateTo=2026-09-30&nature=expense&categoryId=${category.id}&search=reserve`,
    });
    await vi.waitFor(() =>
      expect(wrapper.findAll('.transaction-row')).toHaveLength(2),
    );
    expect(listRequests.at(-1)).toEqual({
      accountId: account.id,
      dateFrom: '2026-09-01',
      dateTo: '2026-09-30',
      nature: 'expense',
      categoryId: category.id,
      search: 'reserve',
      page: '1',
      limit: '50',
    });
    expect(
      wrapper.findAll('.transaction-row strong').map((row) => row.text()),
    ).toEqual(categorizedExpenses.slice(0, 2).map(({ label }) => label));
    expect(
      wrapper
        .findAll('.transaction-row')
        .every((row) => row.text().includes(category.name)),
    ).toBe(true);
    await wrapper.get('.transactions-load-more').trigger('click');
    await vi.waitFor(() =>
      expect(
        wrapper.findAll('.transaction-row strong').map((row) => row.text()),
      ).toEqual(categorizedExpenses.map(({ label }) => label)),
    );
    await wrapper.get('input[type="search"]').setValue('missing');
    await wrapper.get('form[role="search"]').trigger('submit');
    await vi.waitFor(() => expect(wrapper.text()).toContain('Aucun résultat'));
    expect(listRequests.at(-1)).toMatchObject({
      search: 'missing',
      page: '1',
      limit: '50',
    });
    expect(useRouter().currentRoute.value.query.search).toBe('missing');
    expect(wrapper.findAll('.transaction-row')).toHaveLength(0);

    await wrapper.get('select[name="category"]').setValue('uncategorized');
    await wrapper.get('.transaction-filters form').trigger('submit');
    await vi.waitFor(() =>
      expect(listRequests.at(-1)?.uncategorized).toBe('true'),
    );
    expect(listRequests.at(-1)?.categoryId).toBeUndefined();
    await wrapper.get('select[name="nature"]').setValue('transfer');
    expect(
      wrapper.get('select[name="category"]').attributes('disabled'),
    ).toBeDefined();
    await wrapper.get('.transaction-filters form').trigger('submit');
    await vi.waitFor(() =>
      expect(listRequests.at(-1)?.nature).toBe('transfer'),
    );
    expect(listRequests.at(-1)?.uncategorized).toBeUndefined();
    expect(useRouter().currentRoute.value.query.uncategorized).toBeUndefined();
  });

  it('restores the first list visit after navigating back through another detail and list', async () => {
    const accountPath = `/accounts/${account.id}`;
    const firstList = `/transactions?accountId=${account.id}`;
    const wrapper = await mountSuspended(App, { route: accountPath });
    const router = useRouter();
    const firstDetail = `/transactions/transfer/${transfer.id}`;
    const secondDetail = `/transactions/transaction/${transaction.id}`;
    await router.push(firstList);
    await vi.waitFor(() =>
      expect(wrapper.findAll('.transaction-row')).toHaveLength(2),
    );
    await wrapper.get('.transactions-load-more').trigger('click');
    await vi.waitFor(() =>
      expect(wrapper.findAll('.transaction-row')).toHaveLength(4),
    );

    const firstLink = wrapper.get(`a.transaction-row[href^="${firstDetail}?"]`);
    await firstLink.trigger('click');
    await vi.waitFor(() =>
      expect(wrapper.findAll('.transaction-movement')).toHaveLength(2),
    );

    await router.push(
      wrapper
        .get('.bh-desktop-sidebar a[href="/transactions"]')
        .attributes('href'),
    );
    await vi.waitFor(() =>
      expect(wrapper.findAll('.transaction-row')).toHaveLength(2),
    );
    const secondLink = wrapper.get(`a.transaction-row[href="${secondDetail}"]`);
    await secondLink.trigger('click');
    await vi.waitFor(() =>
      expect(wrapper.get('h1').text()).toBe(transaction.label),
    );

    router.go(-2);
    await vi.waitFor(() =>
      expect(wrapper.findAll('.transaction-movement')).toHaveLength(2),
    );
    const requestCount = listRequests.length;
    await wrapper.get('.transaction-back').trigger('click');
    await vi.waitFor(() =>
      expect(router.currentRoute.value.fullPath).toBe(firstList),
    );
    await vi.waitFor(() =>
      expect(wrapper.findAll('.transaction-row')).toHaveLength(4),
    );
    expect(listRequests).toHaveLength(requestCount);

    router.back();
    await vi.waitFor(() =>
      expect(router.currentRoute.value.fullPath).toBe(accountPath),
    );
    const accountListRequests = () =>
      listRequests.filter(({ accountId }) => accountId === account.id);
    const accountRequestCount = accountListRequests().length;
    await router.push(firstList);
    await vi.waitFor(() =>
      expect(wrapper.findAll('.transaction-row')).toHaveLength(2),
    );
    expect(accountListRequests().slice(accountRequestCount)).toEqual([
      { accountId: account.id, page: '1', limit: '50' },
    ]);
  });

  it.each([
    ['current', '2026-10-01', '2026-10-31'],
    ['previous', '2026-09-01', '2026-09-30'],
  ])(
    'applies the %s month in the household time zone after midnight while the list stays open',
    async (period, dateFrom, dateTo) => {
      vi.setSystemTime(new Date('2026-09-30T21:59:59Z'));
      try {
        const wrapper = await mountSuspended(App, { route: '/transactions' });
        await vi.waitFor(() =>
          expect(wrapper.findAll('.transaction-row')).toHaveLength(2),
        );
        await wrapper.get('select[name="period"]').setValue(period);

        // Midnight in Paris, while the UTC date is still September 30.
        vi.setSystemTime(new Date('2026-09-30T22:00:00Z'));
        await wrapper.get('.transaction-filters form').trigger('submit');
        await vi.waitFor(() =>
          expect(listRequests.at(-1)).toMatchObject({
            dateFrom,
            dateTo,
            page: '1',
          }),
        );
        expect(useRouter().currentRoute.value.query).toMatchObject({
          dateFrom,
          dateTo,
        });
        const form = wrapper.get('.transaction-filters form');
        expect(form.get('select[name="period"]').element).toHaveProperty(
          'value',
          'custom',
        );
        expect(
          form
            .findAll<HTMLInputElement>('input[type="date"]')
            .map(({ element }) => element.value),
        ).toEqual([dateFrom, dateTo]);
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it('opens a full month as a fixed range and lets the user select the new current month directly', async () => {
    const september = { dateFrom: '2026-09-01', dateTo: '2026-09-30' };
    const october = { dateFrom: '2026-10-01', dateTo: '2026-10-31' };
    vi.setSystemTime(new Date('2026-09-30T21:59:59Z'));
    try {
      const wrapper = await mountSuspended(App, {
        route: '/transactions?dateFrom=2026-09-01&dateTo=2026-09-30',
      });
      await vi.waitFor(() =>
        expect(wrapper.findAll('.transaction-row')).toHaveLength(2),
      );
      expect(listRequests.at(-1)).toMatchObject({ ...september, page: '1' });
      const form = wrapper.get('.transaction-filters form');
      const period = form.get('select[name="period"]');
      const dates = () =>
        form
          .findAll<HTMLInputElement>('input[type="date"]')
          .map(({ element }) => element.value);
      expect(period.element).toHaveProperty('value', 'custom');
      expect(period.get('option[value="custom"]').text()).toBe(
        'Plage de dates',
      );
      expect(dates()).toEqual([september.dateFrom, september.dateTo]);

      // Midnight in Paris, while the UTC date is still September 30.
      vi.setSystemTime(new Date('2026-09-30T22:00:00Z'));
      expect(dates()).toEqual([september.dateFrom, september.dateTo]);
      await period.setValue('current');
      await form.trigger('submit');
      await vi.waitFor(() =>
        expect(listRequests.at(-1)).toMatchObject({ ...october, page: '1' }),
      );
      expect(useRouter().currentRoute.value.query).toEqual(october);
      expect(dates()).toEqual([october.dateFrom, october.dateTo]);

      const requestCount = listRequests.length;
      await period.setValue('current');
      await form.trigger('submit');
      expect(period.element).toHaveProperty('value', 'custom');
      expect(dates()).toEqual([october.dateFrom, october.dateTo]);
      expect(listRequests).toHaveLength(requestCount);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps an applied custom month when changing only the account after household midnight', async () => {
    const dateFrom = '2026-09-01';
    const dateTo = '2026-09-30';
    vi.setSystemTime(new Date('2026-09-30T21:59:59Z'));
    try {
      const wrapper = await mountSuspended(App, { route: '/transactions' });
      await vi.waitFor(() =>
        expect(wrapper.findAll('.transaction-row')).toHaveLength(2),
      );
      const form = wrapper.get('.transaction-filters form');
      await form.get('select[name="period"]').setValue('custom');
      const [fromInput, toInput] = form.findAll('input[type="date"]');
      await fromInput!.setValue(dateFrom);
      await toInput!.setValue(dateTo);
      await form.trigger('submit');
      await vi.waitFor(() =>
        expect(listRequests.at(-1)).toMatchObject({ dateFrom, dateTo }),
      );

      // Midnight in Paris, while the UTC date is still September 30.
      vi.setSystemTime(new Date('2026-09-30T22:00:00Z'));
      await form.get('select[name="accountId"]').setValue(account.id);
      await form.trigger('submit');
      await vi.waitFor(() =>
        expect(listRequests.at(-1)?.accountId).toBe(account.id),
      );
      expect(listRequests.at(-1)).toEqual({
        accountId: account.id,
        dateFrom,
        dateTo,
        page: '1',
        limit: '50',
      });
      expect(useRouter().currentRoute.value.query).toEqual({
        accountId: account.id,
        dateFrom,
        dateTo,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('shares an unapplied draft with the narrow filter dialog and preserves cancellation', async () => {
    const resize = resizeViewport(1440, 900);
    const wrapper = await mountSuspended(App, {
      route: '/transactions?search=Store',
      attachTo: document.body,
    });
    await vi.waitFor(() =>
      expect(wrapper.get('[name="category"]').text()).toContain(category.name),
    );
    await wrapper.get('[name="accountId"]').setValue(account.id);
    await wrapper.get('[name="nature"]').setValue('expense');
    await wrapper.get('[name="category"]').setValue(category.id);
    await wrapper.get('[name="period"]').setValue('custom');
    await wrapper.get('[type="date"]').setValue('2026-01-01');
    resize(320, 640);
    const open = async () => {
      await wrapper.get('.transactions-toolbar__mobile').trigger('click');
      return new DOMWrapper(
        document.querySelector<HTMLElement>('[role="dialog"]')!,
      );
    };
    const dialog = await open();
    expect(dialog.get('[name="accountId"]').element).toHaveProperty(
      'value',
      account.id,
    );
    await dialog.get('[name="nature"]').setValue('income');
    await dialog.get('.bh-modal__close').trigger('click');
    const reopened = await open();
    expect(reopened.get('[name="category"]').element).toHaveProperty(
      'value',
      category.id,
    );
    resize(1440, 900);
    await reopened.get('form').trigger('submit');
    await vi.waitFor(() =>
      expect(listRequests.at(-1)).toMatchObject({
        accountId: account.id,
        nature: 'expense',
        categoryId: category.id,
        dateFrom: '2026-01-01',
        search: 'Store',
      }),
    );
    expect(document.activeElement).toBe(wrapper.get('[name="period"]').element);
  });

  it('uses the large close target in the transaction filter dialog', async () => {
    const wrapper = await mountSuspended(App, {
      route: '/transactions',
      attachTo: document.body,
    });
    await vi.waitFor(() =>
      expect(wrapper.find('.transactions-toolbar__mobile').exists()).toBe(true),
    );
    await wrapper.get('.transactions-toolbar__mobile').trigger('click');
    const dialog = document.body.querySelector('[role="dialog"]');
    const close = dialog?.querySelector<HTMLButtonElement>('.bh-modal__close');
    expect(close?.getAttribute('aria-label')).toBe('Fermer');
    expect(close?.classList.contains('bh-modal__close--large')).toBe(true);
    close?.click();
    await vi.waitFor(() =>
      expect(
        wrapper
          .get('.transactions-toolbar__mobile')
          .attributes('aria-expanded'),
      ).toBe('false'),
    );
  });

  it('announces loading and list errors, then retries with the current filters', async () => {
    let release = () => {};
    listBarrier = new Promise((resolve) => {
      release = resolve;
    });
    listUnavailable = true;
    const wrapper = await mountSuspended(App, {
      route: '/transactions?search=reserve',
    });
    await vi.waitFor(() =>
      expect(wrapper.get('.transactions-loading').attributes('role')).toBe(
        'status',
      ),
    );
    release();
    await vi.waitFor(() =>
      expect(wrapper.find('.transactions-error').exists()).toBe(true),
    );
    expect(wrapper.get('.transactions-error [role="alert"]').text()).toContain(
      'transactions',
    );
    listUnavailable = false;
    await wrapper.get('.transactions-error button').trigger('click');
    await vi.waitFor(() =>
      expect(wrapper.findAll('.transaction-row')).toHaveLength(2),
    );
    expect(listRequests.at(-1)).toMatchObject({ search: 'reserve', page: '1' });
  });

  it('opens a regular transaction directly and shows the supplied effect, origin and note', async () => {
    const wrapper = await mountSuspended(App, {
      route: `/transactions/transaction/${transaction.id}`,
    });
    await vi.waitFor(() =>
      expect(wrapper.get('h1').text()).toBe(transaction.label),
    );
    expect(wrapper.text()).toContain('Effet inversé');
    expect(wrapper.text()).toContain('Import');
    expect(wrapper.text()).toContain(transaction.note);
    expect(wrapper.text()).toContain(',2501');
    expect(wrapper.get(`a[href="/accounts/${account.id}"]`).text()).toBe(
      account.name,
    );
    expect(wrapper.get('.transaction-back').attributes('href')).toBe(
      '/transactions',
    );
  });

  it.each([
    ['BHD', '42,000'],
    ['JPY', '42'],
  ])(
    'uses the customary decimal digits of %s in transaction details',
    async (currency, expectedAmount) => {
      householdCurrency = currency;
      transactionDetail = {
        ...transaction,
        amount: '42.0000',
        economicAmount: '42.0000',
        accountAmount: '42.0000',
      };
      const wrapper = await mountSuspended(App, {
        route: `/transactions/transaction/${transaction.id}`,
      });
      await vi.waitFor(() =>
        expect(wrapper.get('h1').text()).toBe(transaction.label),
      );
      expect(
        wrapper
          .findAll('.bh-currency-display')
          .map((amount) => amount.text().split(' ')[0]),
      ).toEqual([`+${expectedAmount}`, expectedAmount, `+${expectedAmount}`]);
    },
  );

  it('opens an unfiltered collection from navigation and distinguishes an empty household', async () => {
    emptyHousehold = true;
    const wrapper = await mountSuspended(App, {
      route: `/accounts/${account.id}`,
    });
    const navigationLink = () =>
      wrapper.find('.bh-desktop-sidebar a[href="/transactions"]');
    await vi.waitFor(() => expect(navigationLink().exists()).toBe(true));
    await useRouter().push(navigationLink().attributes('href'));
    await vi.waitFor(() =>
      expect(wrapper.get('.transactions-empty h2').text()).toBe(
        'Aucune transaction',
      ),
    );
    expect(listRequests.at(-1)).toEqual({ page: '1', limit: '50' });
    expect(wrapper.find('.transactions-empty button').exists()).toBe(false);
  });

  it('keeps the first page when loading the next page fails and retries the same page', async () => {
    const wrapper = await mountSuspended(App, { route: '/transactions' });
    await vi.waitFor(() =>
      expect(wrapper.findAll('.transaction-row')).toHaveLength(2),
    );
    listUnavailable = true;
    await wrapper.get('.transactions-load-more').trigger('click');
    await vi.waitFor(() =>
      expect(
        wrapper.get('.transactions-pagination [role="alert"]').text(),
      ).toContain('transactions'),
    );
    expect(wrapper.findAll('.transaction-row')).toHaveLength(2);
    listUnavailable = false;
    await wrapper.get('.transactions-load-more').trigger('click');
    await vi.waitFor(() =>
      expect(wrapper.findAll('.transaction-row')).toHaveLength(4),
    );
    expect(listRequests.slice(-2)).toEqual([
      { page: '2', limit: '2' },
      { page: '2', limit: '2' },
    ]);
  });
});
