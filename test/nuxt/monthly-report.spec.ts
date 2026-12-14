import { readFileSync } from 'node:fs';
import { enableAutoUnmount } from '@vue/test-utils';
import {
  mockNuxtImport,
  mountSuspended,
  registerEndpoint,
} from '@nuxt/test-utils/runtime';
import { getQuery, setResponseStatus } from 'h3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';

import App from '~/app.vue';
import type { MonthlyFlowReport } from '~/types/report';
import { focusReportLink } from '../e2e/browser.mjs';

const { global: i18n } = createI18n({
  legacy: false,
  locale: 'fr',
  messages: {
    fr: JSON.parse(readFileSync('i18n/locales/fr-FR.json', 'utf8')),
  },
});
mockNuxtImport('useI18n', () => () => i18n);

const household = {
  id: 'household-personal',
  name: 'Personal household',
  baseCurrency: 'EUR',
  timezone: 'America/New_York',
  createdAt: '2025-01-01T00:00:00Z',
  updatedAt: '2025-01-01T00:00:00Z',
};
const base = `/api/households/${household.id}`;
const period = { dateFrom: '2026-01-01', dateTo: '2026-01-31' };
const january: MonthlyFlowReport = {
  ...period,
  month: '2026-01',
  currency: 'EUR',
  income: {
    total: '9007199254740993.2501',
    transactionCount: 1,
    categories: [
      {
        categoryId: 'salary',
        categoryName: 'Salary',
        amount: '9007199254740993.2501',
        transactionCount: 1,
      },
    ],
  },
  expenses: {
    total: '100.125',
    transactionCount: 3,
    categories: [
      {
        categoryId: 'food',
        categoryName: 'Food',
        amount: '80.125',
        transactionCount: 2,
      },
      {
        categoryId: null,
        categoryName: null,
        amount: '20',
        transactionCount: 1,
      },
    ],
  },
  netFlow: '9007199254740893.1251',
};
const december: MonthlyFlowReport = {
  month: '2025-12',
  dateFrom: '2025-12-01',
  dateTo: '2025-12-31',
  currency: 'EUR',
  income: { total: '0', transactionCount: 0, categories: [] },
  expenses: { total: '0', transactionCount: 0, categories: [] },
  netFlow: '0',
};

let report: MonthlyFlowReport;
let requestBarrier: Promise<void> | undefined;
let unavailable: boolean;
let query: ReturnType<typeof getQuery> | undefined;
registerEndpoint('/api/households', () => [household]);
registerEndpoint(`${base}/summary`, () => ({
  assets: '0',
  liabilities: '0',
  netWorth: '0',
  currency: 'EUR',
}));
registerEndpoint(`${base}/accounts`, () => ({
  items: [],
  totals: { daily: '0', savings: '0', liabilities: '0' },
}));
registerEndpoint(`${base}/categories`, () => []);
registerEndpoint(`${base}/transactions`, (event) => {
  query = getQuery(event);
  return { items: [], total: 0, page: 1, limit: 50 };
});
registerEndpoint(`${base}/monthly-flows/2025-12`, () => december);
registerEndpoint(`${base}/monthly-flows/2026-01`, async (event) => {
  await requestBarrier;
  if (unavailable) {
    setResponseStatus(event, 400);
    return { title: 'Unavailable', code: 'invalid_query' };
  }
  return report;
});

enableAutoUnmount(afterEach);
beforeEach(() => {
  clearNuxtData();
  vi.setSystemTime(new Date('2026-02-01T02:00:00Z'));
  report = structuredClone(january);
  requestBarrier = undefined;
  unavailable = false;
  query = undefined;
});
afterEach(() => {
  vi.restoreAllMocks();
  window.scrollTo(0, 0);
  vi.useRealTimers();
});

async function openReport(month = '2026-01') {
  const wrapper = await mountSuspended(App, {
    route: `/monthly-report/${month}`,
    attachTo: document.body,
  });
  await vi.waitFor(() =>
    expect(wrapper.find('.report-all').exists()).toBe(true),
  );
  return wrapper;
}

describe('monthly report', () => {
  it('opens the household month from the overview and navigates across years', async () => {
    const wrapper = await mountSuspended(App, { route: '/' });
    const router = useRouter();
    await vi.waitFor(() =>
      expect(wrapper.find('a[href="/monthly-report/2026-01"]').exists()).toBe(
        true,
      ),
    );
    // mountSuspended stubs RouterLink. Follow the rendered href with Nuxt.
    const link = wrapper.get('a[href="/monthly-report/2026-01"]');
    await router.push(link.attributes('href'));
    await vi.waitFor(() =>
      expect(wrapper.get('h1').text()).toBe('Rapport mensuel'),
    );
    expect(
      wrapper.get('button[aria-label="Mois suivant"]').attributes('disabled'),
    ).toBeDefined();
    await wrapper.get('button[aria-label="Mois précédent"]').trigger('click');
    await vi.waitFor(() =>
      expect(router.currentRoute.value.path).toBe('/monthly-report/2025-12'),
    );
    await vi.waitFor(() => expect(wrapper.text()).toContain('décembre 2025'));
    await wrapper.get('.report-current').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('janvier 2026'));
    expect(wrapper.find('.report-current').exists()).toBe(false);
    await wrapper.get('.report-period').trigger('click');
    expect(
      wrapper.get('button[value="2026-02"]').attributes('disabled'),
    ).toBeDefined();
    await wrapper.get('input[name="year"]').setValue('2025');
    await wrapper.get('button[value="2025-12"]').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('décembre 2025'));
    await wrapper.get('button[aria-label="Mois suivant"]').trigger('click');
    await vi.waitFor(() =>
      expect(router.currentRoute.value.path).toBe('/monthly-report/2026-01'),
    );
  });

  it.each(['2026-02', '2025-13'])(
    'rejects unavailable month %s',
    async (month) => {
      const wrapper = await mountSuspended(App, {
        route: `/monthly-report/${month}`,
      });
      await vi.waitFor(() =>
        expect(wrapper.get('.report-current').attributes('href')).toBe(
          '/monthly-report/2026-01',
        ),
      );
      expect(wrapper.find('.report-totals').exists()).toBe(false);
    },
  );

  it('disables every month in a future year and restores focus on Escape', async () => {
    const wrapper = await openReport();
    const trigger = wrapper.get('.report-period');
    await trigger.trigger('click');
    const year = wrapper.get('input[name="year"]');
    expect(document.activeElement).toBe(year.element);
    await year.setValue('2027');
    const options = wrapper.findAll('button[value^="2027-"]:disabled');
    expect(options).toHaveLength(12);
    await year.trigger('keydown', { key: 'Escape' });
    expect(trigger.attributes('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger.element);
  });

  it('shows exact strings, counts, positive net and a labelled diagram alongside the lists', async () => {
    const wrapper = await openReport();
    const totals = wrapper.get('.report-totals');
    expect(totals.text()).toContain('9 007 199 254 740 993,2501');
    expect(totals.text()).toContain('100,125');
    expect(totals.text()).toContain('+9 007 199 254 740 893,1251');
    expect(totals.text()).toContain('3 transactions');
    const chart = wrapper.get('figure');
    expect(chart.get('figcaption').text()).toContain('Répartition');
    expect(chart.text()).toContain('Flux net');
    expect(chart.findAll('path')).toHaveLength(4);
    expect(chart.get('svg').attributes('aria-hidden')).toBe('true');
    expect(chart.findAll('a')).toHaveLength(3);
    for (const node of chart.findAll('a')) {
      const row = wrapper.get(`.report-row[href="${node.attributes('href')}"]`);
      expect(row.get('strong').text()).toBe(node.get('strong').text());
      expect(row.get('.bh-currency-display').text()).toBe(
        node.get('.bh-currency-display').text(),
      );
    }
    expect(wrapper.findAll('.report-row')).toHaveLength(3);
    expect(wrapper.get('.report-row').text()).toContain('2 transactions');
    expect(wrapper.get('.report-row').text()).toContain('80,125');
  });

  it('keeps negative corrections and zero totals visible without a diagram', async () => {
    report.expenses.categories[1]!.amount = '-80.125';
    report.expenses.total = '0';
    report.netFlow = report.income.total;
    const wrapper = await openReport();
    expect(wrapper.find('figure').exists()).toBe(false);
    expect(wrapper.findAll('.report-row')).toHaveLength(3);
    const correction = wrapper.get('.report-row[href*="uncategorized"]');
    expect(correction.text()).toContain('-80,125');
    expect(correction.text()).toContain('Non catégorisé');
    expect(correction.text()).toContain('À catégoriser');
    const bar = correction.get('.report-bar--negative');
    expect(bar.attributes('style')).toContain('100%');
  });

  it('balances a deficit with a virtual source', async () => {
    report.income = december.income;
    report.netFlow = '-100.125';
    const wrapper = await openReport();
    expect(wrapper.get('figure').text()).toContain('Déficit du mois');
    expect(wrapper.get('.report-totals').text()).toContain('-100,125');
    expect(wrapper.findAll('figure path')).toHaveLength(3);
  });

  it('falls back for a correction even when the section total stays positive', async () => {
    report.expenses.categories[1]!.amount = '-10';
    report.expenses.total = '70.125';
    report.netFlow = '9007199254740923.1251';
    const wrapper = await openReport();
    expect(wrapper.find('figure').exists()).toBe(false);
    expect(wrapper.get('.report-totals').text()).toContain('70,125');
    expect(wrapper.get('.report-bar').attributes('style')).toContain('100%');
    const correction = wrapper.get('.report-bar--negative');
    expect(correction.attributes('style')).toContain('12.48');
  });

  it('draws proportional ribbons without an extra node for a zero net', async () => {
    report.income.total = '100.125';
    report.income.categories[0]!.amount = '100.125';
    report.netFlow = '0.0000';
    const wrapper = await openReport();
    expect(wrapper.findAll('figure path')).toHaveLength(3);
    expect(wrapper.get('figure').text()).not.toContain('Déficit du mois');
    expect(wrapper.get('.report-bar').attributes('style')).toContain('80.024');
    const widths = wrapper
      .findAll('figure g rect')
      .map((rect) => Number(rect.attributes('height')));
    expect(widths[1]! / widths[0]!).toBeCloseTo(0.80025, 5);
  });

  it('shows a dedicated empty month with zero metrics and only a period on the all link', async () => {
    const wrapper = await openReport('2025-12');
    expect(wrapper.text()).toContain('Aucun flux enregistré pour ce mois');
    expect(wrapper.find('figure, .report-row').exists()).toBe(false);
    const metrics = wrapper.findAll('.report-totals .bh-currency-display');
    expect(metrics.map((item) => item.text())).toEqual(['0 €', '0 €', '0 €']);
    expect(wrapper.get('.report-all').attributes('href')).toBe(
      '/transactions?dateFrom=2025-12-01&dateTo=2025-12-31',
    );
  });

  it('links totals and categories to the transaction filters and returns to the selected month', async () => {
    vi.setSystemTime(new Date('2026-02-01T05:00:00Z'));
    const wrapper = await openReport();
    const router = useRouter();
    const filters = (selector: string) =>
      wrapper.findAll(selector).map((link) => {
        const route = router.resolve(link.attributes('href'));
        expect(route.path).toBe('/transactions');
        return route.query;
      });
    expect(filters('.report-totals a')).toEqual([
      { ...period, nature: 'income' },
      { ...period, nature: 'expense' },
    ]);
    expect(filters('.report-row')).toEqual([
      { ...period, nature: 'expense', categoryId: 'food' },
      { ...period, nature: 'expense', uncategorized: 'true' },
      { ...period, nature: 'income', categoryId: 'salary' },
    ]);
    expect(filters('figure a')).toEqual([
      { ...period, nature: 'income', categoryId: 'salary' },
      { ...period, nature: 'expense', categoryId: 'food' },
      { ...period, nature: 'expense', uncategorized: 'true' },
    ]);
    const origin = '.report-row[href*="uncategorized"]';
    window.scrollTo(0, 480);
    await wrapper.get(origin).trigger('click');
    await router.push(wrapper.get(origin).attributes('href'));
    await vi.waitFor(() =>
      expect(query).toEqual({
        ...period,
        nature: 'expense',
        uncategorized: 'true',
        page: '1',
        limit: '50',
      }),
    );
    const scroll = vi.spyOn(window, 'scrollTo');
    router.back();
    await vi.waitFor(() => expect(wrapper.find(origin).exists()).toBe(true));
    expect(router.currentRoute.value.path).toBe('/monthly-report/2026-01');
    expect(wrapper.find('.report-current').exists()).toBe(true);
    expect(document.activeElement).toBe(wrapper.get(origin).element);
    expect(scroll).toHaveBeenCalledWith(0, 480);

    window.scrollTo(0, 0);
    await wrapper.get('button[aria-label="Mois précédent"]').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('décembre 2025'));
    scroll.mockClear();
    router.back();
    await vi.waitFor(() => expect(wrapper.find(origin).exists()).toBe(true));
    expect(document.activeElement).toBe(wrapper.get('h1').element);
    expect(scroll).not.toHaveBeenCalledWith(0, 480);
  });

  it('selects MVP report links by their labels even with swapped destinations', async () => {
    report.income.categories[0]!.categoryId = null;
    report.income.categories[0]!.categoryName = null;
    const wrapper = await openReport();
    const [income, expenses] = wrapper.findAll('.report-totals a');
    const href = income!.attributes('href');
    income!.element.setAttribute('href', expenses!.attributes('href'));
    expenses!.element.setAttribute('href', href);

    const incomeLabel = i18n.t('categories.kinds.income');
    const expenseLabel = i18n.t('categories.kinds.expense');
    const uncategorized = i18n.t('transactions.uncategorized');
    focusReportLink(incomeLabel);
    expect(document.activeElement).toBe(income!.element);
    focusReportLink(expenseLabel);
    expect(document.activeElement).toBe(expenses!.element);
    const rows = wrapper.findAll('.report-row');
    focusReportLink(expenseLabel, 'Food');
    expect(document.activeElement).toBe(rows[0]!.element);
    focusReportLink(expenseLabel, uncategorized);
    expect(document.activeElement).toBe(rows[1]!.element);
    focusReportLink(incomeLabel, uncategorized);
    expect(document.activeElement).toBe(rows[2]!.element);
  });

  it('keeps focus and scroll when editing the year during a delayed return', async () => {
    const wrapper = await openReport();
    const router = useRouter();
    const origin = wrapper.get('.report-row[href*="food"]');
    window.scrollTo(0, 480);
    await origin.trigger('click');
    await router.push(origin.attributes('href'));
    await vi.waitFor(() => expect(query).toBeDefined());

    let releaseRequest!: () => void;
    requestBarrier = new Promise<void>((resolve) => {
      releaseRequest = resolve;
    });
    router.back();
    await vi.waitFor(() =>
      expect(wrapper.find('.report-period').exists()).toBe(true),
    );
    expect(wrapper.find('.report-all').exists()).toBe(false);
    await wrapper.get('.report-period').trigger('click');
    const year = wrapper.get('input[name="year"]');
    await year.setValue('2025');
    expect(document.activeElement).toBe(year.element);
    const scroll = vi.spyOn(window, 'scrollTo');
    releaseRequest();
    await vi.waitFor(() =>
      expect(wrapper.find('.report-all').exists()).toBe(true),
    );
    expect(document.activeElement).toBe(year.element);
    expect(scroll).not.toHaveBeenCalledWith(0, 480);
  });

  it('retries a failed request for the same period', async () => {
    unavailable = true;
    const wrapper = await mountSuspended(App, {
      route: '/monthly-report/2026-01',
    });
    await vi.waitFor(() =>
      expect(wrapper.find('[role="alert"]').exists()).toBe(true),
    );
    unavailable = false;
    await wrapper.get('[role="alert"] button').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('Salary'));
  });
});
