import { readFileSync } from 'node:fs';
import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import {
  mockNuxtImport,
  mountSuspended,
  registerEndpoint,
} from '@nuxt/test-utils/runtime';
import { getQuery, setResponseStatus } from 'h3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';

import App from '~/app.vue';
import type { NetWorthHistoryPoint } from '~/types/report';

const { global: i18n } = createI18n({
  legacy: false,
  locale: 'fr',
  messages: {
    fr: JSON.parse(readFileSync('i18n/locales/fr-FR.json', 'utf8')),
  },
});
mockNuxtImport('useI18n', () => () => i18n);

const household = {
  id: 'personal',
  name: 'Personal household',
  baseCurrency: 'EUR',
  timezone: 'Europe/Paris',
  createdAt: '2025-01-01T00:00:00Z',
  updatedAt: '2025-01-01T00:00:00Z',
};
const base = '/api/households/personal';
const path = '/net-worth/history';
const selection = '[data-testid="history-selection"]';
const cursor = 'input[type="range"]';
const zero = {
  date: '2026-03-30',
  assets: '0',
  liabilities: '0',
  netWorth: '0',
  missingAccountCount: 0,
};
const missing = {
  date: '2026-02-28',
  assets: null,
  liabilities: null,
  netWorth: null,
  missingAccountCount: 2,
};
const negative = {
  date: '2026-01-31',
  assets: '1000.1234',
  liabilities: '1200',
  netWorth: '-199.8766',
  missingAccountCount: 0,
};
let points: NetWorthHistoryPoint[];
let barrier: Promise<void> | undefined;
let failure: 422 | 503 | undefined;
const requests: ReturnType<typeof getQuery>[] = [];

registerEndpoint('/api/households', () => [household]);
registerEndpoint(`${base}/summary`, () => ({ ...zero, currency: 'EUR' }));
registerEndpoint(`${base}/accounts`, () => ({
  items: [],
  totals: { daily: '0', savings: '0', liabilities: '0' },
}));
registerEndpoint(`${base}/monthly-flows/2026-03`, () => ({
  month: '2026-03',
  currency: 'EUR',
  income: { total: '0', categories: [] },
  expenses: { total: '0', categories: [] },
  netFlow: '0',
}));

registerEndpoint(base + path, async (event) => {
  const query = getQuery(event);
  requests.push(query);
  const response = {
    ...query,
    currency: 'EUR',
    timezone: household.timezone,
    complete: points.every((point) => point.missingAccountCount === 0),
    points,
  };
  await barrier;
  if (failure) {
    setResponseStatus(event, failure);
    return {
      status: failure,
      type: 'about:blank',
      code: failure === 422 ? 'validation_error' : 'service_unavailable',
      title: 'Private diagnostic',
    };
  }
  return response;
});
registerEndpoint('/api/households/other' + path, (event) => ({
  ...getQuery(event),
  currency: 'EUR',
  timezone: household.timezone,
  complete: true,
  points: [zero],
}));

enableAutoUnmount(afterEach);
beforeEach(() => {
  clearNuxtState();
  clearNuxtData();
  vi.setSystemTime(new Date('2026-03-29T22:15:00Z'));
  points = [negative, missing, zero];
  requests.length = 0;
  failure = undefined;
  barrier = undefined;
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(360);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(200);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function openPage(route = path) {
  return mountSuspended(App, { route, attachTo: document.body });
}

describe('net worth history', () => {
  it('opens from the overview, uses household dates across DST and returns focus', async () => {
    const wrapper = await openPage('/');
    const link = `a[href="${path}"]`;
    await vi.waitFor(() =>
      expect(wrapper.get(link).text()).toBe('Voir l’évolution'),
    );
    expect(requests).toHaveLength(0);
    const router = useRouter();
    await router.push(wrapper.get(link).attributes('href'));
    await vi.waitFor(() =>
      expect(wrapper.get(selection).attributes('data-date')).toBe(zero.date),
    );
    expect(requests[0]).toEqual({
      dateFrom: '2025-10-01',
      dateTo: '2026-03-30',
      granularity: 'month',
    });
    expect(wrapper.get('[aria-pressed="true"]').text()).toBe('6 mois');
    points = [zero];
    await wrapper.get('[aria-pressed="false"]').trigger('click');
    await vi.waitFor(() => expect(wrapper.findAll('tbody tr')).toHaveLength(1));
    expect(requests[1]).toEqual({
      dateFrom: '2026-03-24',
      dateTo: '2026-03-30',
      granularity: 'day',
    });
    expect(wrapper.get('[aria-pressed="true"]').text()).toBe('7 jours');
    await router.push(wrapper.get('main a').attributes('href'));
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(wrapper.get(link).element),
    );
  });

  it('renders SVG with an isolated negative point, a gap and a known zero', async () => {
    points = [{ ...missing, date: '2025-12-31' }, ...points];
    const wrapper = await openPage();
    await vi.waitFor(() =>
      expect(wrapper.find('figure svg path').exists()).toBe(true),
    );
    const chart = wrapper.getComponent({ name: 'Echarts' });
    const highlight = 'figure svg [fill="rgb(var(--color-accent-primary))"]';
    const initialPosition = wrapper.get(highlight).attributes('transform');
    expect(chart.props('option').series[0]).toMatchObject({
      connectNulls: false,
      showSymbol: true,
      data: [null, -1, null, 0],
    });
    expect(wrapper.get('[data-testid="history-incomplete"]').text()).toContain(
      'rapprochement',
    );
    expect(wrapper.get(selection).text()).toContain('0,00 €');
    const slider = wrapper.get(cursor);
    expect(slider.attributes('aria-label')).toBe('Date consultée');
    await slider.setValue('2');
    await vi.waitFor(() =>
      expect(wrapper.find(highlight).exists()).toBe(false),
    );
    expect(slider.attributes('aria-valuetext')).toBe('28 février 2026');
    expect(wrapper.get(selection).text()).toContain('2 comptes');
    expect(wrapper.get(selection).text()).toContain('Indisponible');
    await wrapper.get('button[aria-label="Date précédente"]').trigger('click');
    await vi.waitFor(() =>
      expect(wrapper.get(highlight).attributes('transform')).not.toBe(
        initialPosition,
      ),
    );
    const row = wrapper.get('tr[aria-current="date"]');
    expect(row.attributes('data-date')).toBe(negative.date);
    for (const region of [row, wrapper.get(selection)]) {
      expect(region.get('[data-amount="netWorth"]').text()).toBe('-199,8766 €');
      expect(region.get('[data-amount="assets"]').text()).toBe('1 000,1234 €');
      expect(region.get('[data-amount="liabilities"]').text()).toBe(
        '1 200,00 €',
      );
    }
    expect(wrapper.get('[role="tooltip"]').text()).toContain('-199,8766 €');
    const plot = wrapper.get('.bh-line-chart__plot');
    vi.spyOn(plot.element, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(10, 0, 360, 200),
    );
    await plot.trigger('click', { clientX: 350 });
    expect((slider.element as HTMLInputElement).value).toBe('3');
    expect(wrapper.get('[role="tooltip"]').text()).toContain('0,00 €');
  });

  it('keeps all unknown dates available without drawing a line', async () => {
    points = [missing, { ...missing, date: zero.date }];
    const wrapper = await openPage();
    await vi.waitFor(() => expect(wrapper.findAll('tbody tr')).toHaveLength(2));
    expect(wrapper.get(selection).attributes('data-date')).toBe(zero.date);
    expect(wrapper.get(cursor).attributes('max')).toBe('1');
    expect(wrapper.text()).toContain('Aucune valeur disponible');
    expect(wrapper.find('figure svg').exists()).toBe(false);
  });

  it('clears amounts while changing periods and keeps the selected day across themes', async () => {
    const wrapper = await openPage();
    await vi.waitFor(() => expect(wrapper.find(selection).exists()).toBe(true));
    let release!: () => void;
    barrier = new Promise<void>((resolve) => {
      release = resolve;
    });
    points = [
      {
        ...zero,
        date: '2026-03-29',
        assets: '9007199254740993.1251',
        netWorth: '9007199254740993.1251',
      },
      zero,
    ];
    await wrapper.get('[aria-pressed="false"]').trigger('click');
    expect(wrapper.find('table, figure').exists()).toBe(false);
    expect(wrapper.find(selection).exists()).toBe(false);
    release();
    const tooltip = '[role="tooltip"]';
    await vi.waitFor(() => expect(wrapper.find(tooltip).exists()).toBe(true));
    await wrapper.get(cursor).setValue('0');
    const root = document.documentElement;
    const dark = root.classList.contains('dark');
    wrapper.getComponent({ name: 'HouseholdMenu' }).vm.$emit('toggle-theme');
    await vi.waitFor(() => expect(root.classList.contains('dark')).toBe(!dark));
    expect(wrapper.get(selection).attributes('data-date')).toBe('2026-03-29');
    for (const selector of [tooltip, selection, 'tr[aria-current="date"]']) {
      expect(wrapper.get(selector).text()).toContain(
        '9 007 199 254 740 993,1251 €',
      );
    }
    expect(requests).toHaveLength(2);
    wrapper.getComponent({ name: 'HouseholdMenu' }).vm.$emit('toggle-theme');
  });

  it('offers another period without a plot or cursor for an empty response', async () => {
    points = [];
    const wrapper = await openPage();
    await vi.waitFor(() =>
      expect(wrapper.text()).toContain('Aucune date à afficher'),
    );
    expect(wrapper.find('figure, table, input').exists()).toBe(false);
    expect(wrapper.get('[aria-pressed="false"]').text()).toBe('7 jours');
  });

  it('announces loading and retries the same period using a translated problem code', async () => {
    let release!: () => void;
    barrier = new Promise<void>((resolve) => {
      release = resolve;
    });
    failure = 422;
    const wrapper = await openPage();
    const loading = '[data-testid="wealth-loading"]';
    await vi.waitFor(() =>
      expect(wrapper.get(loading).attributes('role')).toBe('status'),
    );
    release();
    await vi.waitFor(() =>
      expect(wrapper.get('[role="alert"]').text()).toContain('période'),
    );
    expect(wrapper.text()).not.toContain('Private diagnostic');
    const retryButton = wrapper.get<HTMLButtonElement>('[role="alert"] button');
    retryButton.element.focus();
    expect(document.activeElement).toBe(retryButton.element);
    failure = undefined;
    await retryButton.trigger('click');
    await vi.waitFor(() => expect(wrapper.find(selection).exists()).toBe(true));
    expect(requests).toEqual([requests[0], requests[0]]);
    expect(document.activeElement).toBe(wrapper.get('h1').element);
  });

  it('offers an explicit retry after a service outage on the daily period', async () => {
    const wrapper = await openPage();
    await vi.waitFor(() => expect(wrapper.find(selection).exists()).toBe(true));
    failure = 503;
    await wrapper.get('[aria-pressed="false"]').trigger('click');
    await vi.waitFor(() =>
      expect(wrapper.get('[role="alert"]').text()).toContain('connexion'),
    );
    expect(requests).toHaveLength(2);
    failure = undefined;
    points = [zero];
    await wrapper.get('[role="alert"] button').trigger('click');
    await vi.waitFor(() => expect(wrapper.find(selection).exists()).toBe(true));
    expect(requests[2]).toEqual(requests[1]);
    expect(wrapper.get('[aria-pressed="true"]').text()).toBe('7 jours');
  });

  it('ignores a late response from a previous household', async () => {
    let release!: () => void;
    barrier = new Promise<void>((resolve) => {
      release = resolve;
    });
    const wrapper = await openPage();
    await vi.waitFor(() => expect(requests).toHaveLength(1));
    useActiveHousehold().activate({ ...household, id: 'other' });
    await vi.waitFor(() => expect(wrapper.findAll('tbody tr')).toHaveLength(1));
    release();
    await flushPromises();
    expect(wrapper.findAll('tbody tr')).toHaveLength(1);
    expect(wrapper.find('[data-testid="history-incomplete"]').exists()).toBe(
      false,
    );
    expect(wrapper.get(selection).text()).toContain('0,00 €');
  });
});
