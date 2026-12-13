import { ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  mockNuxtImport,
  mountSuspended,
  registerEndpoint,
} from '@nuxt/test-utils/runtime';
import { enableAutoUnmount } from '@vue/test-utils';

import NetWorthSummary from '~/components/overview/NetWorthSummary.vue';
import AccountComposition from '~/components/overview/AccountComposition.vue';
import CurrentMonthSummary from '~/components/overview/CurrentMonthSummary.vue';
import OverviewPage from '~/pages/index.vue';
import type { AccountCollection } from '~/types/account';
import type {
  MonthlyFlowReport,
  NetWorthSummary as NetWorthSummaryData,
} from '~/types/report';

const activeHousehold = {
  __v_isRef: true,
  value: {
    id: 'household-personal',
    name: 'Personal household',
    baseCurrency: 'EUR',
    timezone: 'Europe/Paris',
    createdAt: '2026-09-04T08:00:00Z',
    updatedAt: '2026-09-04T08:00:00Z',
  },
};

const summary: NetWorthSummaryData = {
  currency: 'EUR',
  assets: '58420.00',
  liabilities: '15740.00',
  netWorth: '42680.00',
};

const accounts: AccountCollection = {
  items: [],
  totals: { daily: '0', savings: '0', liabilities: '0' },
};

const monthlyReport: MonthlyFlowReport = {
  month: '2026-09',
  dateFrom: '2026-09-01',
  dateTo: '2026-09-30',
  currency: 'EUR',
  income: {
    total: '4250.00',
    transactionCount: 2,
    categories: [],
  },
  expenses: {
    total: '2840.00',
    transactionCount: 8,
    categories: [],
  },
  netFlow: '1410.00',
};

let responseStatus = 200;
let requestBarrier: Promise<void> | undefined;

registerEndpoint('/api/households/household-personal/summary', {
  method: 'GET',
  handler: async () => {
    await requestBarrier;

    if (responseStatus === 500) {
      throw createError({ statusCode: 500, statusMessage: 'Request failed' });
    }

    return summary;
  },
});

registerEndpoint('/api/households/household-personal/accounts', {
  method: 'GET',
  handler: async () => {
    await requestBarrier;

    if (responseStatus === 500) {
      throw createError({ statusCode: 500, statusMessage: 'Request failed' });
    }

    return accounts;
  },
});

registerEndpoint('/api/households/household-personal/monthly-flows/2026-09', {
  method: 'GET',
  handler: async () => {
    await requestBarrier;

    if (responseStatus === 500) {
      throw createError({ statusCode: 500, statusMessage: 'Request failed' });
    }

    return monthlyReport;
  },
});

mockNuxtImport('useI18n', () => () => ({
  locale: ref('en'),
  t: (key: string) => key,
}));
mockNuxtImport('getMonthInTimeZone', () => () => '2026-09');
mockNuxtImport('useActiveHousehold', () => () => ({ activeHousehold }));

enableAutoUnmount(afterEach);

describe('OverviewPage', () => {
  beforeEach(() => {
    responseStatus = 200;
    requestBarrier = undefined;
    clearNuxtData();
  });

  it('announces loading while the summary request is pending', async () => {
    let releaseRequest = () => undefined;
    requestBarrier = new Promise<void>((resolve) => {
      releaseRequest = resolve;
    });

    const wrapper = await mountSuspended(OverviewPage);

    expect(wrapper.get('[role="status"]').text()).toBe('overview.loading');

    releaseRequest();
    await vi.waitFor(() => {
      expect(wrapper.findComponent(NetWorthSummary).exists()).toBe(true);
    });
  });

  it('cancels the return focus when scrolling during loading', async () => {
    let release!: () => void;
    requestBarrier = new Promise<void>((resolve) => {
      release = resolve;
    });
    const wrapper = await mountSuspended(OverviewPage, {
      route: '/#by-institution',
      attachTo: document.body,
    });
    await wrapper.get('[role="status"]').trigger('wheel');
    release();
    await vi.waitFor(() =>
      expect(wrapper.find('#by-institution').exists()).toBe(true),
    );
    expect(document.activeElement).toBe(document.body);
  });

  it('loads and displays the active household net worth', async () => {
    const wrapper = await mountSuspended(OverviewPage);

    await vi.waitFor(() => {
      expect(wrapper.findComponent(NetWorthSummary).exists()).toBe(true);
    });

    expect(wrapper.get('h1').text()).toBe('overview.title');
    const composition = wrapper.getComponent(AccountComposition);
    const entry = composition.get('a[href="/net-worth/by-institution"]');
    expect(entry.text()).toBe('overview.composition.by_institution');
    expect(composition.get('a[href="/accounts"]').text()).toBe(
      'overview.composition.view_all',
    );
    expect(wrapper.getComponent(NetWorthSummary).props('summary')).toEqual(
      summary,
    );
    expect(
      wrapper.getComponent(AccountComposition).props('collection'),
    ).toEqual(accounts);
    expect(wrapper.getComponent(CurrentMonthSummary).props()).toMatchObject({
      report: monthlyReport,
      reportTo: '/monthly-report/2026-09',
      transactionsTo: '/transactions',
    });
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
  });

  it('shows a recoverable error when the summary cannot be loaded', async () => {
    responseStatus = 500;
    const wrapper = await mountSuspended(OverviewPage);

    await vi.waitFor(() => {
      expect(wrapper.find('[role="alert"]').exists()).toBe(true);
    });

    const error = wrapper.get('[role="alert"]');
    expect(error.text()).toContain('overview.load_error_title');
    expect(error.text()).toContain('overview.load_error_description');

    responseStatus = 200;
    await error.get('button').trigger('click');
    await vi.waitFor(() => {
      expect(wrapper.findComponent(NetWorthSummary).exists()).toBe(true);
    });

    expect(wrapper.getComponent(NetWorthSummary).props('summary')).toEqual(
      summary,
    );
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
  });
});
