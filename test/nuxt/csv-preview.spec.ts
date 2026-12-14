import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { enableAutoUnmount, type VueWrapper } from '@vue/test-utils';
import {
  mockNuxtImport,
  mountSuspended,
  registerEndpoint,
} from '@nuxt/test-utils/runtime';
import { getQuery, readBody, setResponseStatus } from 'h3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parse } from 'vue/compiler-sfc';
import { createI18n } from 'vue-i18n';

import App from '~/app.vue';
import { resizeViewport, screens } from './viewport';
import type { Household } from '~/types/household';
import type { ProblemDetail } from '~/types/api';
import type { CsvConfirmationRequest, CsvPreview } from '~/types/csv';

const { global: i18n } = createI18n({
  legacy: false,
  locale: 'fr',
  messages: {
    fr: JSON.parse(readFileSync('i18n/locales/fr-FR.json', 'utf8')),
  },
});
mockNuxtImport('useI18n', () => () => i18n);

const household: Household = {
  id: 'personal',
  name: 'Personal',
  baseCurrency: 'EUR',
  timezone: 'Europe/Paris',
  createdAt: '2026-09-10T12:00:00Z',
  updatedAt: '2026-09-10T12:00:00Z',
};
const account = {
  id: 'loan',
  householdId: household.id,
  name: 'Home loan',
  kind: 'loan',
  currency: 'EUR',
  calculatedBalance: '100.00',
  archivedAt: null,
};
const valid = {
  status: 'valid' as const,
  line: 3,
  bookingDate: '2026-08-10',
  label: 'Store; refund',
  signedAmount: '-9007199254740993.1234',
};
const header = '\uFEFF\r\nBooking;Description;Amount\r\n';
const csv = header + '10/08/2026;"Store; refund";-9007199254740993,1234\r\n';
const base = '/api/households/personal/accounts';
const route = '/transactions/import?accountId=loan';
const requests: unknown[] = [];
const confirmations: CsvConfirmationRequest[] = [];
let duplicates: number[];
let emptyResponse: boolean;
let result: CsvPreview;
let failure: ProblemDetail | undefined;
let barrier: Promise<void> | undefined;
let activeAccounts = [account];

registerEndpoint('/api/households', () => [household]);
registerEndpoint('/api/institutions', () => []);
registerEndpoint(base, (event) => ({
  items: getQuery(event).status === 'active' ? activeAccounts : [],
  totals: {
    daily: '0',
    savings: '0',
    liabilities: activeAccounts[0]?.calculatedBalance ?? '0',
  },
}));
registerEndpoint('/api/households/other/accounts', () => ({
  items: [{ ...account, householdId: 'other', id: 'new', name: 'Other loan' }],
}));
registerEndpoint(`${base}/loan/imports/csv/preview`, {
  method: 'POST',
  async handler(event) {
    requests.push(await readBody(event));
    await barrier;
    if (failure) {
      setResponseStatus(event, failure.status);
      return failure;
    }
    return result;
  },
});

registerEndpoint(`${base}/loan/imports/csv/confirm`, {
  method: 'POST',
  async handler(event) {
    const body = await readBody<CsvConfirmationRequest>(event);
    confirmations.push(body);
    await barrier;
    if (emptyResponse) return null;
    if (failure) {
      setResponseStatus(event, failure.status);
      return failure;
    }
    return {
      accountId: account.id,
      rows: body.rows.map(({ line }) => ({
        line,
        status: duplicates.includes(line) ? 'duplicate' : 'imported',
        transactionId: `transaction-${line}`,
      })),
    };
  },
});

enableAutoUnmount(afterEach);
beforeEach(() => {
  requests.length = 0;
  confirmations.length = 0;
  duplicates = [];
  emptyResponse = false;
  activeAccounts = [account];
  failure = undefined;
  barrier = undefined;
  result = { accountId: account.id, currency: 'EUR', rows: [valid] };
});

async function openPage(path = route) {
  const wrapper = await mountSuspended(App, {
    route: path,
    attachTo: document.body,
  });
  await vi.waitFor(() =>
    expect(wrapper.find('.csv-import').exists()).toBe(true),
  );
  return wrapper;
}

async function chooseFile(wrapper: VueWrapper, data: BlobPart) {
  const input = wrapper.get('input[type="file"]');
  Object.defineProperty(input.element, 'files', {
    configurable: true,
    value: [new File([data], 'bank.csv')],
  });
  await input.trigger('change');
  await vi.waitFor(() =>
    expect(wrapper.get('form').attributes('aria-busy')).not.toBe('true'),
  );
}

async function openConfiguration(data: string = csv) {
  const wrapper = await openPage();
  await vi.waitFor(() =>
    expect(wrapper.get('[name="accountId"]').element).toHaveProperty(
      'value',
      account.id,
    ),
  );
  expect(wrapper.text()).toContain('Dette');
  await chooseFile(wrapper, data);
  await wrapper.get('form').trigger('submit');
  expect(document.activeElement).toBe(wrapper.get('h2').element);
  return wrapper;
}

async function configure(data: string = csv) {
  const wrapper = await openConfiguration(data);
  for (const [field, column] of Object.entries({
    bookingDate: 'Booking',
    label: 'Description',
    amount: 'Amount',
  })) {
    await wrapper.get(`[name="${field}"]`).setValue(column);
  }
  return wrapper;
}

describe('statement preview', () => {
  it('sends exact UTF-8 text and the selected format to the preview proxy only', async () => {
    const wrapper = await configure();
    await wrapper.get('form').trigger('submit');
    await vi.waitFor(() =>
      expect(wrapper.get('.csv-rows').text()).toContain(valid.label),
    );
    expect(requests).toEqual([
      {
        csv,
        format: {
          delimiter: 'semicolon',
          dateFormat: 'day_month_year',
          decimalSeparator: 'comma',
          columns: {
            bookingDate: 'Booking',
            label: 'Description',
            amount: 'Amount',
          },
        },
      },
    ]);
    expect(wrapper.get('time').attributes('datetime')).toBe('2026-08-10');
    expect(wrapper.get('.bh-currency-display').text()).toContain(
      '-9\u202f007\u202f199\u202f254\u202f740\u202f993,1234',
    );
    expect(wrapper.text()).toContain('bank.csv');
    expect(wrapper.find('input[type="checkbox"]').exists()).toBe(false);
  });

  it('keeps physical lines, all rejection reasons and filters separate from file errors', async () => {
    result.rows.push({
      line: 4,
      status: 'rejected',
      errors: [
        { code: 'invalid_date', field: 'bookingDate' },
        { code: 'invalid_amount', field: 'amount' },
      ],
    });
    const wrapper = await configure(csv + 'bad;Private;0');
    await wrapper.get('form').trigger('submit');
    await vi.waitFor(() =>
      expect(wrapper.findAll('.csv-rows > li')).toHaveLength(2),
    );
    expect(wrapper.text()).not.toContain('Private');
    expect(wrapper.text()).toContain('Ligne 3');
    await wrapper.get('[name="status"]').setValue('rejected');
    const rows = wrapper.get('.csv-rows');
    expect(rows.text()).not.toContain(valid.label);
    expect(rows.text()).toContain('Ligne 4');
    expect(rows.text()).toContain('Date bancaire');
    expect(rows.text()).toContain('Date impossible');
    expect(rows.text()).toContain('Montant signé');
    expect(rows.text()).toContain('Montant nul ou invalide');
    expect(rows.findAll('li li')).toHaveLength(2);
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    await wrapper.get('.csv-back').trigger('click');
    await wrapper.get('[name="dateFormat"]').setValue('month_day_year');
    await wrapper.get('form').trigger('submit');
    await vi.waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[1]).toMatchObject({
      csv: csv + 'bad;Private;0',
      format: { dateFormat: 'month_day_year' },
    });
  });

  it('keeps links and descriptions for unresolved mappings as each field is corrected', async () => {
    const wrapper = await openConfiguration();
    const form = wrapper.get('form');
    const links = () => wrapper.findAll('.csv-errors a');
    expect(links()).toHaveLength(0);
    await form.trigger('submit');
    expect(links()).toHaveLength(3);

    await form.get('#csv-bookingDate').setValue('Booking');
    expect(
      form.get('#csv-bookingDate').attributes('aria-invalid'),
    ).toBeUndefined();
    expect(links()).toHaveLength(2);
    for (const field of ['label', 'amount']) {
      const control = form.get(`#csv-${field}`);
      const errorId = `csv-${field}-error`;
      expect(control.attributes('aria-invalid')).toBe('true');
      expect(control.attributes('aria-describedby')).toBe(errorId);
      expect(form.get(`#${errorId}`).text()).toBe('Choisissez une colonne.');
      await wrapper.get(`a[href="#csv-${field}"]`).trigger('click');
      expect(document.activeElement).toBe(control.element);
    }

    await form.get('#csv-label').setValue('Booking');
    expect(links()).toHaveLength(3);
    await form.get('#csv-label').setValue('Description');
    expect(links().map((link) => link.attributes('href'))).toEqual([
      '#csv-amount',
    ]);
    await form.get('#csv-amount').setValue('Amount');
    expect(wrapper.find('.csv-errors').exists()).toBe(false);
    expect(requests).toEqual([]);
  });

  it('links duplicate columns and API errors and retries without losing the file', async () => {
    const wrapper = await configure();
    const form = wrapper.get('form');
    await form.get('[name="amount"]').setValue('Booking');
    await form.trigger('submit');
    expect(requests).toEqual([]);
    const summary = wrapper.get('[role="alert"][tabindex="-1"]');
    expect(document.activeElement).toBe(summary.element);
    expect(summary.findAll('a')).toHaveLength(2);
    await summary.get('a[href="#csv-amount"]').trigger('click');
    const amount = form.get('[name="amount"]');
    expect(document.activeElement).toBe(amount.element);
    await amount.setValue('Amount');
    failure = {
      type: 'urn:problem:validation-error',
      title: 'Private details',
      status: 422,
      code: 'validation_error',
      errors: [
        {
          location: 'body',
          pointer: '#/format/columns/amount',
          code: 'missing_csv_column',
          detail: 'Private details',
        },
      ],
    };
    await form.trigger('submit');
    await vi.waitFor(() => expect(requests).toHaveLength(1));
    await vi.waitFor(() =>
      expect(amount.attributes('aria-invalid')).toBe('true'),
    );
    expect(wrapper.text()).not.toContain('Private details');
    expect(wrapper.find('.csv-rows').exists()).toBe(false);
    failure = undefined;
    await form.get('[name="decimalSeparator"]').setValue('dot');
    expect(amount.attributes('aria-invalid')).toBe('true');
    expect(wrapper.get('a[href="#csv-amount"]').text()).toContain(
      'Une colonne manque',
    );
    await form.trigger('submit');
    await vi.waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[1]).toMatchObject({
      csv,
      format: { decimalSeparator: 'dot' },
    });
  });

  it('blocks empty, oversized and invalid UTF-8 files before upload', async () => {
    const wrapper = await openPage('/transactions/import?accountId=unknown');
    await vi.waitFor(() =>
      expect(wrapper.find('[name="accountId"]').exists()).toBe(true),
    );
    const select = wrapper.get('[name="accountId"]');
    expect(select.element).toHaveProperty('value', '');
    await select.setValue('loan');
    for (const [data, reason] of [
      ['', 'vide'],
      ['é'.repeat(524289), '1 Mio'],
      [new Uint8Array([255]), 'UTF-8'],
    ] as const) {
      await chooseFile(wrapper, data);
      expect(wrapper.get('[role="alert"]').text()).toContain(reason);
      expect(wrapper.get('input[type="file"]').attributes('aria-invalid')).toBe(
        'true',
      );
    }
    expect(requests).toEqual([]);
  });

  it('checks the escaped UTF-8 JSON size before posting', async () => {
    const wrapper = await configure(header + '\t'.repeat(1048500));
    await wrapper.get('form').trigger('submit');
    expect(wrapper.get('[role="alert"]').text()).toContain('envoi');
    expect(requests).toEqual([]);
  });

  it('restores an unchanged preview and invalidates it on replacement', async () => {
    const wrapper = await configure();
    const form = wrapper.get('form');
    await form.trigger('submit');
    await vi.waitFor(() =>
      expect(wrapper.find('.csv-rows').exists()).toBe(true),
    );
    await wrapper.get('.csv-back').trigger('click');
    await form.trigger('submit');
    expect(wrapper.find('.csv-rows').exists()).toBe(true);
    expect(requests).toHaveLength(1);
    await wrapper.get('.csv-back').trigger('click');
    await wrapper.get('.csv-back').trigger('click');
    await chooseFile(wrapper, 'x'.repeat(1048577));
    expect(wrapper.get('[role="alert"]').text()).toContain('1 Mio');
    const replacement = 'When,Title,Value\n2026-08-10,Other,10.45';
    await chooseFile(wrapper, replacement);
    await form.trigger('submit');
    expect(wrapper.get('[role="alert"]').text()).toContain('séparateur');
    await form.get('[name="delimiter"]').setValue('comma');
    await form.get('[name="dateFormat"]').setValue('year_month_day');
    await form.get('[name="decimalSeparator"]').setValue('dot');
    await form.get('[name="bookingDate"]').setValue('When');
    await form.get('[name="label"]').setValue('Title');
    await form.get('[name="amount"]').setValue('Value');
    await form.trigger('submit');
    await vi.waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[1]).toEqual({
      csv: replacement,
      format: {
        delimiter: 'comma',
        dateFormat: 'year_month_day',
        decimalSeparator: 'dot',
        columns: { bookingDate: 'When', label: 'Title', amount: 'Value' },
      },
    });
  });

  it('retries a server failure and allows a new account and file after account_not_found', async () => {
    activeAccounts.push({ ...account, id: 'second', name: 'Other loan' });
    const wrapper = await configure();
    failure = {
      type: 'urn:problem:server-error',
      title: 'Private details',
      status: 500,
      code: 'internal_error',
    };
    const form = wrapper.get('form');
    await form.trigger('submit');
    await vi.waitFor(() =>
      expect(form.get('[type="submit"]').text()).toBe('Réessayer'),
    );
    failure = {
      type: 'urn:problem:account-not-found',
      title: 'Private details',
      status: 404,
      code: 'account_not_found',
    };
    await form.trigger('submit');
    await vi.waitFor(() =>
      expect(wrapper.get('[role="alert"]').text()).toContain('disponible'),
    );
    expect(requests).toHaveLength(2);
    expect(requests[1]).toEqual(requests[0]);
    expect(form.get('[name="accountId"]').text()).not.toContain(account.name);
    expect(form.text()).toContain('Other loan');
    expect(form.text()).toContain('bank.csv');

    await form.get('[name="accountId"]').setValue('second');
    await chooseFile(wrapper, 'When;Title;Value\n10/08/2026;Refund;10,45');
    expect(wrapper.find('.csv-errors').exists()).toBe(false);
    await form.trigger('submit');
    expect(form.get('#csv-bookingDate').text()).toContain('When');
    expect(document.activeElement).toBe(wrapper.get('h2').element);
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    expect(requests).toHaveLength(2);
  });

  it('paginates large previews and focuses the new range', async () => {
    result.rows = Array.from({ length: 5000 }, (_, index) => ({
      ...valid,
      line: index + 3,
    }));
    const wrapper = await configure(
      header + '10/08/2026;Store;-9007199254740993,1234\n'.repeat(5000),
    );
    await wrapper.get('form').trigger('submit');
    await vi.waitFor(() =>
      expect(wrapper.findAll('.csv-rows > li')).toHaveLength(50),
    );
    await wrapper.get('.csv-next').trigger('click');
    expect(wrapper.get('.csv-rows li').text()).toContain('Ligne 53');
    expect(document.activeElement).toBe(wrapper.get('.csv-range').element);
    await wrapper.get('[name="status"]').setValue('rejected');
    expect(wrapper.get('.csv-range').text()).toContain('Aucune ligne');
    await wrapper.get('[name="status"]').setValue('all');
    expect(wrapper.get('.csv-rows li').text()).toContain('Ligne 3');
  });

  it('distinguishes no active accounts from a header without records', async () => {
    result.rows = [];
    const wrapper = await configure(header);
    await wrapper.get('form').trigger('submit');
    await vi.waitFor(() => expect(wrapper.text()).toContain('aucune donnée'));
    await wrapper.get('.csv-back').trigger('click');
    await wrapper.get('.csv-back').trigger('click');
    expect(wrapper.text()).toContain('bank.csv');
    wrapper.unmount();
    activeAccounts = [];
    const empty = await openPage();
    await vi.waitFor(() => expect(empty.text()).toContain('réactivez'));
    expect(empty.find('input[type="file"]').exists()).toBe(false);
  });

  it('prevents resubmission and discards a late preview after a household change', async () => {
    const wrapper = await configure();
    let release = () => {};
    barrier = new Promise((resolve) => {
      release = resolve;
    });
    await wrapper.get('form').trigger('submit');
    await vi.waitFor(() => expect(requests).toHaveLength(1));
    expect(wrapper.get('form').attributes('aria-busy')).toBe('true');
    expect(useHouseholdSwitchLock().value).toBe(true);
    expect(wrapper.get('.csv-import [role="status"]').text()).toContain(
      'Analyse',
    );
    await wrapper.get('form').trigger('submit');
    useActiveHousehold().activate({ ...household, id: 'other' });
    await vi.waitFor(() => expect(wrapper.text()).toContain('Other loan'));
    expect(useHouseholdSwitchLock().value).toBe(false);
    release();
    await wrapper.get('[name="accountId"]').setValue('new');
    await wrapper.get('form').trigger('submit');
    expect(wrapper.get('input[type="file"]').attributes('aria-invalid')).toBe(
      'true',
    );
    expect(wrapper.text()).not.toContain('bank.csv');
    expect(wrapper.text()).not.toContain(valid.label);
    expect(requests).toHaveLength(1);
  });
});

async function preview(data = csv) {
  const wrapper = await configure(data);
  await wrapper.get('form').trigger('submit');
  await vi.waitFor(() => expect(wrapper.find('.csv-rows').exists()).toBe(true));
  return wrapper;
}

async function selectAndReview(wrapper: VueWrapper) {
  await wrapper.get('#csv-select-all').trigger('click');
  await wrapper.get('#csv-nature-bulk').setValue('expense');
  await wrapper.get('#csv-effect-bulk').setValue('standard');
  await wrapper.get('#csv-apply').trigger('click');
  await wrapper.get('form').trigger('submit');
  expect(wrapper.get('h2').text()).toBe('Confirmation');
  expect(confirmations).toHaveLength(0);
}

describe('statement confirmation', () => {
  it('announces pending, mixed and duplicate results in existing live regions', async () => {
    result.rows.push({ ...valid, line: 4 });
    const wrapper = await preview(csv + csv.slice(header.length));
    const line = wrapper.get('#csv-line-3');
    expect(line.attributes('aria-label')).toContain(valid.label);
    await line.trigger('click');
    expect(wrapper.get('form [role="status"]').text()).toContain(
      '1 ligne sélectionnée',
    );
    await selectAndReview(wrapper);
    const pending = wrapper.get('.csv-import [role="status"]');
    const status = wrapper.get('form > p[role="status"]');
    expect(status.attributes('aria-atomic')).toBe('true');
    const form = wrapper.get('form');
    duplicates = [4];
    let release!: () => void;
    barrier = new Promise<void>((resolve) => {
      release = resolve;
    });
    await form.trigger('submit');
    expect(pending.text()).toContain('Import en cours');
    expect(status.text()).toBe('');
    release();
    await vi.waitFor(() => expect(wrapper.get('h2').text()).toBe('Résultat'));
    expect(document.activeElement).toBe(wrapper.get('h2').element);
    expect(status.text()).toBe('1 ligne importée · 1 doublon');
    const toast = document.querySelector(
      '[aria-live="polite"] [data-sonner-toast]',
    );
    expect(toast?.textContent).toContain('Import terminé');
    const close = toast?.querySelector('[data-close-button]');
    expect(close?.getAttribute('aria-label')).toBe('Fermer la notification');
    expect(close?.classList.contains('!h-11')).toBe(true);
    expect(close?.classList.contains('!w-11')).toBe(true);
    await form.get('#csv-reimport').trigger('click');
    expect(status.text()).toBe('');
    duplicates = [3, 4];
    await form.trigger('submit');
    await vi.waitFor(() =>
      expect(status.text()).toBe('Aucune nouvelle ligne · 2 doublons'),
    );
    expect(status.element.isConnected).toBe(true);
  });

  it('shows stacked toast actions', async ({ onTestFinished }) => {
    // Vitest skips styles, including Sonner's opacity rules for stacked toasts.
    const sheet = document.createElement('style');
    const resolve = createRequire(import.meta.url).resolve;
    const { descriptor } = parse(
      readFileSync('src/components/atoms/BHToaster.vue', 'utf8'),
    );
    sheet.textContent =
      readFileSync(resolve('vue-sonner/style.css'), 'utf8') +
      descriptor.styles.map((style) => style.content).join('\n');
    document.head.append(sheet);
    onTestFinished(() => sheet.remove());

    const wrapper = await preview();
    await selectAndReview(wrapper);
    const form = wrapper.get('form');
    async function confirm() {
      await form.trigger('submit');
      await vi.waitFor(() => expect(wrapper.get('h2').text()).toBe('Résultat'));
    }
    await confirm();
    duplicates = [3];
    await form.get('#csv-reimport').trigger('click');
    await confirm();

    const notifications = document.querySelectorAll('[data-sonner-toast]');
    expect(notifications).toHaveLength(2);
    for (const notification of notifications) {
      const button = notification.querySelector<HTMLButtonElement>(
        '[data-close-button]',
      )!;
      button.focus();
      expect(document.activeElement).toBe(button);
      expect(getComputedStyle(notification).opacity).toBe('1');
      const { transitionProperty, transition } = getComputedStyle(notification);
      expect(transitionProperty || transition).not.toContain('opacity');
      expect(getComputedStyle(notification).visibility).not.toBe('hidden');
      expect(getComputedStyle(button).opacity).not.toBe('0');
      expect(button.classList.contains('focus-visible:!outline')).toBe(true);
    }

    // The fourth confirmation pushes the oldest beyond Sonner's visible limit.
    for (let i = 0; i < 2; i++) {
      await form.get('#csv-reimport').trigger('click');
      await confirm();
    }
    expect(getComputedStyle(notifications[1]!).visibility).toBe('hidden');
    const latest = document.querySelector('[data-sonner-toast]')!;
    latest.querySelector<HTMLButtonElement>('[data-close-button]')!.click();
    await vi.waitFor(() =>
      expect(getComputedStyle(latest).visibility).toBe('hidden'),
    );
  });

  it.each(screens)(
    'keeps a filtered selection and confirms the same statement at $width CSS pixels',
    async ({ width, height }) => {
      const resize = resizeViewport(width, height);
      const label = 'Store'.repeat(100);
      result.rows = [
        { ...valid, label },
        { ...valid, line: 4 },
      ];
      const data = csv.replace(valid.label, label) + csv.slice(header.length);
      const wrapper = await preview(data);
      await wrapper.get('#csv-line-3').trigger('click');
      await wrapper.get('[name="status"]').setValue('selected');
      await wrapper.get('#csv-nature-3').setValue('expense');
      resize(844, 390);
      await wrapper.get('#csv-effect-3').setValue('standard');
      resize(width, height);
      expect(wrapper.findAll('.csv-rows > li')).toHaveLength(1);
      expect(wrapper.get('#csv-line-3').attributes('aria-pressed')).toBe(
        'true',
      );
      await wrapper.get('form').trigger('submit');
      expect(wrapper.get('.csv-rows').text()).toContain(label);
      expect(wrapper.get('.bh-currency-display').text()).toContain(
        '-9 007 199 254 740 993,1234',
      );
      await wrapper.get('form').trigger('submit');
      await vi.waitFor(() => expect(wrapper.text()).toContain('transaction-3'));
      expect(confirmations).toMatchObject([
        {
          csv: data,
          rows: [{ line: 3, nature: 'expense', effect: 'standard' }],
        },
      ]);
    },
  );

  it('keeps keyboard focus on a neighbor or the empty range when deselecting filtered rows', async () => {
    result.rows.push({ ...valid, line: 5 }, { ...valid, line: 6 });
    const data = csv + '\n' + csv.slice(header.length).repeat(2);
    const wrapper = await preview(data);
    await wrapper.get('#csv-select-all').trigger('click');
    await wrapper.get('[name="status"]').setValue('selected');
    const line = (lineNumber: number) =>
      wrapper.get<HTMLButtonElement>(`#csv-line-${lineNumber}`);
    line(5).element.focus();
    // Keyboard activation of a native button produces a click with zero detail.
    await line(5).trigger('click', { detail: 0 });
    expect(document.activeElement).toBe(line(6).element);
    await line(6).trigger('click', { detail: 0 });
    expect(document.activeElement).toBe(line(3).element);
    await line(3).trigger('click', { detail: 0 });
    expect(document.activeElement).toBe(wrapper.get('.csv-range').element);
    expect(wrapper.get('.csv-range').text()).toContain('Aucune ligne');
  });

  it('focuses the previous selection when removing the only row on the last page', async () => {
    result.rows = Array.from({ length: 101 }, (_, index) => ({
      ...valid,
      line: index + 3,
    }));
    const data = header + csv.slice(header.length).repeat(101);
    const wrapper = await preview(data);
    await wrapper.get('#csv-select-all').trigger('click');
    await wrapper.get('[name="status"]').setValue('selected');
    await wrapper.get('.csv-next').trigger('click');
    await wrapper.get('.csv-next').trigger('click');
    const last = wrapper.get<HTMLButtonElement>('#csv-line-103');
    last.element.focus();
    await last.trigger('click', { detail: 0 });
    expect(document.activeElement).toBe(wrapper.get('#csv-line-102').element);
  });

  it('keeps the empty selection error until a row is selected', async () => {
    const wrapper = await preview();
    await wrapper.get('form').trigger('submit');
    await wrapper.get('#csv-nature-3').setValue('income');
    expect(wrapper.get('a[href="#csv-select-all"]').text()).toContain(
      'au moins une ligne',
    );
    await wrapper.get('#csv-line-3').trigger('click');
    expect(wrapper.find('.csv-errors').exists()).toBe(false);
  });

  it('reviews only explicit choices and preserves them until settings change', async () => {
    result.rows.push(
      { line: 4, status: 'rejected', errors: [{ code: 'invalid_amount' }] },
      { ...valid, line: 5, label: 'Skipped' },
      { ...valid, line: 6, label: 'Salary', signedAmount: '1200.00' },
    );
    const data =
      csv + '10/08/2026;Error;0\n10/08/2026;Skipped;-2\n10/08/2026;Salary;1200';
    const wrapper = await preview(data);
    const form = wrapper.get('form');
    expect(form.findAll('.csv-rows [aria-pressed]')).toHaveLength(3);
    expect(form.get('#csv-line-3').attributes('aria-pressed')).toBe('false');
    await form.trigger('submit');
    expect(wrapper.get('.csv-errors').text()).toContain('au moins une ligne');
    await form.get('#csv-line-6').trigger('click');
    await form.get('#csv-line-3').trigger('click');
    await form.get('[name="status"]').setValue('rejected');
    await form.trigger('submit');
    expect(document.activeElement).toBe(wrapper.get('.csv-errors').element);
    await wrapper.get('a[href="#csv-nature-3"]').trigger('click');
    expect(document.activeElement).toBe(form.get('#csv-nature-3').element);
    expect(form.get('#csv-effect-3').attributes('disabled')).toBeDefined();
    await form.get('#csv-nature-bulk').setValue('expense');
    await form.get('#csv-effect-bulk').setValue('reversal');
    await form.get('#csv-apply').trigger('click');
    await form.get('#csv-nature-bulk').setValue('income');
    expect(form.get('#csv-effect-bulk').element).toHaveProperty('value', '');
    const effect = form.get('#csv-effect-6');
    expect(effect.element).toHaveProperty('value', 'reversal');
    await form.get('#csv-nature-6').setValue('income');
    expect(effect.element).toHaveProperty('value', '');
    await form.trigger('submit');
    expect(wrapper.find('a[href="#csv-effect-6"]').exists()).toBe(true);
    await form.get('#csv-effect-6').setValue('standard');
    await form.trigger('submit');
    expect(form.get('.csv-rows').text()).toContain('Remboursement reçu');
    expect(form.get('.csv-rows').text()).toContain('Revenu reçu');
    expect(form.text()).not.toContain('Skipped');
    expect(form.findAll('.csv-rows > li')).toHaveLength(2);
    await form.get('.csv-back').trigger('click');
    await form.get('.csv-back').trigger('click');
    await form.trigger('submit');
    expect(form.get('#csv-line-6').attributes('aria-pressed')).toBe('true');
    expect(form.get('#csv-effect-6').element).toHaveProperty(
      'value',
      'standard',
    );
    await form.trigger('submit');
    expect(requests).toHaveLength(1);

    duplicates = [6];
    const refresh = vi.fn();
    const unsubscribe = useNuxtApp().hook('app:data:refresh', refresh);
    await form.trigger('submit');
    await vi.waitFor(() => expect(form.text()).toContain('transaction-6'));
    unsubscribe();
    expect(confirmations).toEqual([
      {
        ...(requests[0] as object),
        fileName: 'bank.csv',
        rows: [
          { line: 3, nature: 'expense', effect: 'reversal' },
          { line: 6, nature: 'income', effect: 'standard' },
        ],
      },
    ]);
    expect(refresh.mock.calls[0]?.[0]).toEqual(
      expect.arrayContaining([
        'balances:personal',
        'transaction-list:personal',
        'monthly-report:personal',
      ]),
    );
    const rows = form.findAll('.csv-rows > li');
    expect(rows[0]!.text()).toContain('Importée');
    expect(rows[0]!.text()).toContain('transaction-3');
    expect(rows[0]!.text()).toContain('993,1234');
    expect(rows[1]!.text()).toContain('Déjà importée');
    const link = form.find('a[href="/transactions?accountId=loan"]');
    expect(link.exists()).toBe(true);
    await form.get('#csv-reimport').trigger('click');
    expect(wrapper.get('h2').text()).toBe('Confirmation');
    await form.get('.csv-back').trigger('click');
    await form.get('.csv-back').trigger('click');
    await form.get('#csv-dateFormat').setValue('month_day_year');
    await form.trigger('submit');
    await vi.waitFor(() => expect(requests).toHaveLength(2));
    expect(form.get('#csv-line-3').attributes('aria-pressed')).toBe('false');
    expect(form.get('#csv-nature-3').element).toHaveProperty('value', '');
  });

  it('submits 5,000 rows from a 1 MiB statement in one request across pages and filters', async () => {
    result.rows = Array.from({ length: 5000 }, (_, index) => ({
      ...valid,
      line: index + 3,
    }));
    const records = csv + csv.slice(header.length).repeat(4999);
    const padding = 1048576 - new TextEncoder().encode(records).length;
    const data = records + '\n'.repeat(padding);
    const wrapper = await preview(data);
    await wrapper.get('[name="status"]').setValue('rejected');
    await selectAndReview(wrapper);
    expect(wrapper.findAll('.csv-rows > li')).toHaveLength(50);
    await wrapper.get('form').trigger('submit');
    await vi.waitFor(() => expect(wrapper.text()).toContain('transaction-3'));
    expect(confirmations).toHaveLength(1);
    expect(confirmations[0]!.csv).toBe(data);
    expect(confirmations[0]!.rows).toEqual(
      result.rows.map(({ line }) => ({
        line,
        nature: 'expense',
        effect: 'standard',
      })),
    );
    await wrapper.get('.csv-next').trigger('click');
    expect(wrapper.text()).toContain('transaction-53');
  });

  it('retries an uncertain outcome unchanged and reimports only on confirmation', async () => {
    const wrapper = await preview();
    await selectAndReview(wrapper);
    const form = wrapper.get('form');
    failure = {
      type: 'urn:problem:timeout',
      code: 'gateway_timeout',
      title: 'Private details',
      status: 504,
    };
    await form.trigger('submit');
    await vi.waitFor(() =>
      expect(wrapper.get('.csv-errors').text()).toContain('incertain'),
    );
    expect(wrapper.text()).not.toContain('Private details');
    failure = undefined;
    duplicates = [3];
    await form.trigger('submit');
    await vi.waitFor(() => expect(form.text()).toContain('Déjà importée'));
    await form.get('#csv-reimport').trigger('click');
    expect(confirmations).toHaveLength(2);
    await form.trigger('submit');
    await vi.waitFor(() => expect(form.text()).toContain('transaction-3'));
    expect(confirmations).toEqual(Array(3).fill(confirmations[0]));
    await form.get('#csv-restart').trigger('click');
    expect(wrapper.text()).not.toContain('bank.csv');
    expect(wrapper.text()).not.toContain(valid.label);
  });

  it('does not present a missing confirmation body as a successful import', async () => {
    const wrapper = await preview();
    await selectAndReview(wrapper);
    emptyResponse = true;
    await wrapper.get('form').trigger('submit');
    await vi.waitFor(() =>
      expect(wrapper.find('.csv-errors').exists()).toBe(true),
    );
    expect(wrapper.get('.csv-errors').text()).toContain('incertain');
    expect(wrapper.get('h2').text()).toBe('Confirmation');
  });

  it('links validation indices to the physical lines sent and keeps the draft', async () => {
    result.rows.push({ ...valid, line: 7 });
    const wrapper = await preview(csv + '\n\n\n' + csv.slice(header.length));
    await selectAndReview(wrapper);
    const form = wrapper.get('form');
    failure = {
      type: 'urn:problem:validation-error',
      title: 'Private details',
      status: 422,
      code: 'validation_error',
      errors: [
        {
          location: 'body',
          pointer: '#/rows/1/line',
          code: 'rejected_csv_line',
          detail: 'Private details',
        },
      ],
    };
    await form.trigger('submit');
    await vi.waitFor(() =>
      expect(wrapper.get('.csv-errors').text()).toContain('Ligne 7'),
    );
    expect(wrapper.text()).not.toContain('Private details');
    await form.get('#csv-effect-7').setValue('reversal');
    expect(form.get('#csv-line-7').attributes('aria-describedby')).toBe(
      'csv-error-7',
    );
    await form.get('#csv-nature-bulk').setValue('expense');
    await form.get('#csv-effect-bulk').setValue('standard');
    await form.get('#csv-apply').trigger('click');
    expect(form.get('#csv-error-7').text()).toContain('refusée');
    await wrapper.get('a[href="#csv-line-7"]').trigger('click');
    expect(document.activeElement).toBe(form.get('#csv-line-7').element);
    await form.get('#csv-line-7').trigger('click');
    expect(wrapper.find('.csv-errors').exists()).toBe(false);
    await form.trigger('submit');
    await form.get('#csv-fileName').setValue('   ');
    await form.trigger('submit');
    expect(form.get('#csv-fileName').attributes('aria-invalid')).toBe('true');
    expect(confirmations).toHaveLength(1);
    failure = undefined;
    await form.get('#csv-fileName').setValue('updated.csv');
    await form.trigger('submit');
    await vi.waitFor(() => expect(form.text()).toContain('transaction-3'));
    expect(confirmations[1]).toMatchObject({
      fileName: 'updated.csv',
      rows: [{ line: 3, nature: 'expense', effect: 'standard' }],
    });
  });

  it('clears only the classification errors addressed by individual and bulk edits', async () => {
    const wrapper = await preview();
    await selectAndReview(wrapper);
    failure = {
      type: 'urn:problem:validation-error',
      title: 'Private details',
      status: 422,
      code: 'validation_error',
      errors: ['nature', 'effect'].map((field) => ({
        location: 'body',
        pointer: `#/rows/0/${field}`,
        code: 'invalid_value',
        detail: 'Private details',
      })),
    };
    await wrapper.get('form').trigger('submit');
    const links = () =>
      wrapper.findAll('.csv-errors a').map((link) => link.attributes('href'));
    await vi.waitFor(() =>
      expect(links()).toEqual(['#csv-nature-3', '#csv-effect-3']),
    );
    await wrapper.get('#csv-select-all').trigger('click');
    await wrapper.get('#csv-effect-3').setValue('reversal');
    expect(links()).toEqual(['#csv-nature-3']);
    await wrapper.get('#csv-nature-bulk').setValue('expense');
    await wrapper.get('#csv-effect-bulk').setValue('standard');
    await wrapper.get('#csv-apply').trigger('click');
    expect(links()).toEqual(['#csv-nature-3']);
    await wrapper.get('#csv-nature-bulk').setValue('income');
    await wrapper.get('#csv-effect-bulk').setValue('standard');
    await wrapper.get('#csv-apply').trigger('click');
    expect(wrapper.find('.csv-errors').exists()).toBe(false);
  });

  it('reviews edits before following a file name error from another step', async () => {
    const wrapper = await preview();
    await selectAndReview(wrapper);
    failure = {
      type: 'urn:problem:validation-error',
      title: 'Private details',
      status: 422,
      code: 'validation_error',
      errors: [
        {
          location: 'body',
          pointer: '#/rows/0/effect',
          code: 'invalid_value',
          detail: 'Private details',
        },
        {
          location: 'body',
          pointer: '#/fileName',
          code: 'invalid_file_name',
          detail: 'Private details',
        },
      ],
    };
    const form = wrapper.get('form');
    await form.trigger('submit');
    await vi.waitFor(() =>
      expect(form.get('#csv-effect-3').attributes('aria-invalid')).toBe('true'),
    );
    await form.get('#csv-effect-3').setValue('reversal');
    await wrapper.get('a[href="#csv-fileName"]').trigger('click');
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(form.get('#csv-fileName').element),
    );
    failure = undefined;
    await form.get('#csv-fileName').setValue('renamed.csv');
    await form.trigger('submit');
    await vi.waitFor(() => expect(form.text()).toContain('transaction-3'));
    expect(confirmations[1]?.rows[0]?.effect).toBe('reversal');
  });

  it('refreshes balances if the user opens accounts during confirmation', async () => {
    const wrapper = await preview();
    await selectAndReview(wrapper);
    let release = () => {};
    barrier = new Promise((resolve) => {
      release = resolve;
    });
    await wrapper.get('form').trigger('submit');
    await vi.waitFor(() => expect(confirmations).toHaveLength(1));
    await useRouter().push('/accounts');
    const balance = () => wrapper.get('.account-list__amount').text();
    await vi.waitFor(() => expect(balance()).toContain('100,00'));
    activeAccounts = [{ ...account, calculatedBalance: '250.75' }];
    release();
    await vi.waitFor(() => expect(balance()).toContain('250,75'));
    expect(wrapper.text()).not.toContain('bank.csv');
  });

  it('preserves the reviewed rows on size errors and drops a missing account', async () => {
    activeAccounts.push({ ...account, id: 'second', name: 'Other loan' });
    const wrapper = await preview();
    await selectAndReview(wrapper);
    failure = {
      type: 'urn:problem:payload-too-large',
      title: 'Private details',
      status: 413,
      code: 'payload_too_large',
    };
    const form = wrapper.get('form');
    await form.trigger('submit');
    await vi.waitFor(() =>
      expect(wrapper.get('.csv-errors').text()).toContain('volumineux'),
    );
    expect(form.get('.csv-rows').text()).toContain('Paiement');
    failure = {
      type: 'urn:problem:account-not-found',
      title: 'Private details',
      status: 404,
      code: 'account_not_found',
    };
    await form.trigger('submit');
    await vi.waitFor(() =>
      expect(wrapper.get('.csv-errors').text()).toContain('disponible'),
    );
    expect(form.get('#csv-accountId').text()).not.toContain(account.name);
    expect(form.text()).toContain('bank.csv');
    expect(form.find('.csv-rows').exists()).toBe(false);
    expect(confirmations[1]).toEqual(confirmations[0]);
  });

  it('locks confirmation and ignores late results in another household', async () => {
    const wrapper = await preview();
    await selectAndReview(wrapper);
    let release = () => {};
    barrier = new Promise((resolve) => {
      release = resolve;
    });
    const form = wrapper.get('form');
    await form.trigger('submit');
    await vi.waitFor(() => expect(confirmations).toHaveLength(1));
    expect(useHouseholdSwitchLock().value).toBe(true);
    expect(form.get('[type="submit"]').attributes('disabled')).toBeDefined();
    await form.trigger('submit');
    useActiveHousehold().activate({ ...household, id: 'other' });
    await vi.waitFor(() => expect(wrapper.text()).toContain('Other loan'));
    release();
    await nextTick();
    expect(useHouseholdSwitchLock().value).toBe(false);
    expect(wrapper.text()).not.toContain('bank.csv');
    expect(wrapper.text()).not.toContain('transaction-3');
    expect(wrapper.text()).not.toContain(valid.label);
    expect(confirmations).toHaveLength(1);
  });
});
