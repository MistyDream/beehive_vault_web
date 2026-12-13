import { readFileSync } from 'node:fs';
import {
  mountSuspended,
  mockNuxtImport,
  registerEndpoint,
} from '@nuxt/test-utils/runtime';
import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import { readBody, setResponseStatus } from 'h3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import App from '~/app.vue';
import AccountEditForm from '~/components/accounts/AccountEditForm.vue';
import type { UpdateAccountRequest } from '~/types/account';
import type { NetWorthAccount, NetWorthByInstitution } from '~/types/report';
import { resizeViewport } from './viewport';

const { global: i18n } = createI18n({
  legacy: false,
  locale: 'fr',
  messages: {
    fr: JSON.parse(readFileSync('i18n/locales/fr-FR.json', 'utf8')),
    en: JSON.parse(readFileSync('i18n/locales/en-US.json', 'utf8')),
  },
});
mockNuxtImport('useI18n', () => () => i18n);

const household = {
  id: 'personal',
  name: 'Personal household',
  baseCurrency: 'EUR',
  timezone: 'Europe/Paris',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};
const empty = { ...household, id: 'empty', name: 'Empty household' };
const path = '/net-worth/by-institution';
const section = '[data-testid="institution-group"]';
const base = '/api/households/personal';
const catalog = [
  { id: 'b', name: 'Canal Bank' },
  { id: 'a', name: 'Park Bank' },
];
const loan: NetWorthAccount = {
  id: 'loan',
  name: 'Home loan',
  kind: 'loan',
  calculatedBalance: '1500.5000',
  economicBalance: '-1500.5000',
};
const initial: NetWorthByInstitution = {
  currency: 'EUR',
  groups: [
    {
      institutionId: 'a',
      assets: '9007199254740993.1234',
      liabilities: '20.25',
      netWorth: '9007199254740972.8734',
      accounts: [
        {
          id: 'card',
          name: 'Daily',
          kind: 'credit_card',
          calculatedBalance: '-9007199254740993.1234',
          economicBalance: '9007199254740993.1234',
        },
        {
          id: 'checking',
          name: 'Daily',
          kind: 'checking',
          calculatedBalance: '-20.25',
          economicBalance: '-20.25',
        },
      ],
    },
    {
      institutionId: 'b',
      assets: '1000.1234',
      liabilities: '1500.50',
      netWorth: '-500.3766',
      accounts: [
        loan,
        {
          id: 'reserve',
          name: 'Reserve',
          kind: 'savings',
          calculatedBalance: '1000.1234',
          economicBalance: '1000.1234',
        },
      ],
    },
    {
      institutionId: null,
      assets: '0',
      liabilities: '0',
      netWorth: '0',
      accounts: [
        {
          id: 'cash',
          name: 'Cash',
          kind: 'cash',
          calculatedBalance: '0',
          economicBalance: '0',
        },
      ],
    },
  ],
};

let report: NetWorthByInstitution;
let barrier: Promise<void> | undefined;
let failure: string | undefined;
registerEndpoint('/api/households', () => [household]);
registerEndpoint('/api/institutions', (event) => {
  if (failure === 'catalog') {
    setResponseStatus(event, 503);
    return { title: 'Private error' };
  }
  return catalog;
});
registerEndpoint(base + path, async (event) => {
  await barrier;
  if (failure && failure !== 'catalog') {
    const status = failure === 'household_not_found' ? 404 : 500;
    setResponseStatus(event, status);
    return {
      status,
      type: 'about:blank',
      code: failure,
      title: 'Private error',
    };
  }
  return report;
});
registerEndpoint('/api/households/empty' + path, () => ({
  currency: 'USD',
  groups: [],
}));
const loanDetail = {
  ...loan,
  householdId: household.id,
  institutionId: 'b',
  currency: 'EUR',
  archivedAt: null,
};
registerEndpoint(base + '/accounts/loan', () => loanDetail);
registerEndpoint(base + '/accounts/loan', {
  method: 'PATCH',
  handler: async (event) => {
    const request = await readBody<UpdateAccountRequest>(event);
    if (request.name) loanDetail.name = request.name;
    if (request.institutionId) loanDetail.institutionId = request.institutionId;
    return loanDetail;
  },
});
registerEndpoint(base + '/accounts/loan/balances', () => []);
registerEndpoint(base + '/accounts/cash', () => ({
  ...initial.groups[2]!.accounts[0],
  householdId: household.id,
  institutionId: null,
  currency: 'EUR',
  archivedAt: '2026-03-01T10:00:00Z',
}));
registerEndpoint(base + '/accounts/cash/balances', () => []);
registerEndpoint(base + '/transactions', () => ({
  items: [],
  total: 0,
  page: 1,
  limit: 5,
}));

enableAutoUnmount(afterEach);
beforeEach(async () => {
  // Start each visit on a fresh history entry, even after a previous Back.
  await useRouter().push('/');
  clearNuxtData();
  report = structuredClone(initial);
  loanDetail.name = loan.name;
  loanDetail.institutionId = 'b';
  failure = undefined;
  barrier = undefined;
  i18n.locale.value = 'fr';
});
afterEach(() => {
  vi.restoreAllMocks();
  window.scrollTo(0, 0);
});

async function openReport() {
  const wrapper = await mountSuspended(App, {
    route: path,
    attachTo: document.body,
  });
  await vi.waitFor(() => expect(wrapper.findAll(section)).toHaveLength(3));
  return wrapper;
}

async function openLoan(scroll = 480) {
  const wrapper = await openReport();
  await wrapper.get('#group-a').trigger('click');
  await wrapper.get('#group-b').trigger('click');
  await wrapper.get('#group-unassigned').trigger('click');
  expect(wrapper.get('#group-a').attributes('aria-expanded')).toBe('false');
  const origin = wrapper.get('a[href="/accounts/loan"]');
  window.scrollTo(0, scroll);
  await origin.trigger('click');
  await useRouter().push(origin.attributes('href'));
  await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe(loan.name));
  return wrapper;
}

describe('net worth by institution', () => {
  it('keeps API order, exact totals and both balances for homonyms, debt and zero', async () => {
    const wrapper = await openReport();
    const groups = wrapper.findAll(section);
    const buttons = groups.map((group) => group.get('button'));
    const names = ['Park Bank', 'Canal Bank', 'Sans établissement'];
    for (const [index, name] of names.entries()) {
      const button = buttons[index]!;
      expect(button.text()).toContain(name);
      expect(button.attributes('aria-expanded')).toBe(String(index === 0));
      const panel = document.getElementById(button.attributes('aria-controls'));
      expect(panel?.hidden).toBe(index !== 0);
    }
    const totals = buttons[1]!.findAll('[data-amount]');
    expect(totals.map((item) => item.text())).toEqual([
      '-500,3766 €',
      '1 000,1234 €',
      '1 500,50 €',
    ]);
    expect(buttons[0]!.get('[data-amount="netWorth"]').text()).toBe(
      '9 007 199 254 740 972,8734 €',
    );
    const daily = groups[0]!.findAll('a');
    expect(daily.map((link) => link.attributes('href'))).toEqual([
      '/accounts/card',
      '/accounts/checking',
    ]);
    expect(daily[0]!.text()).toContain('Carte de crédit');
    expect(daily[0]!.get('[data-amount="economicBalance"]').text()).toBe(
      '9 007 199 254 740 993,1234 €',
    );
    expect(daily[1]!.get('[data-amount="economicBalance"]').text()).toBe(
      '-20,25 €',
    );
    await buttons[1]!.trigger('click');
    const source = wrapper.get('a[href="/accounts/loan"]');
    expect(source.text()).toContain('Prêt');
    expect(source.get('[data-amount="calculatedBalance"]').text()).toBe(
      '1 500,50 €',
    );
    expect(source.get('[data-amount="economicBalance"]').text()).toBe(
      '-1 500,50 €',
    );
    await buttons[2]!.trigger('click');
    expect(groups[2]!.get('a').text()).toContain('0,00 €');
    const toggle = wrapper.get('main button');
    expect(toggle.text()).toBe('Tout replier');
    await toggle.trigger('click');
    expect(wrapper.findAll('main [aria-expanded="true"]')).toHaveLength(0);
    expect(toggle.text()).toBe('Tout déplier');
  });

  it('distinguishes an unknown institution from an unassigned account', async () => {
    report.groups[1]!.institutionId = 'unknown';
    report.currency = 'USD';
    i18n.locale.value = 'en';
    const wrapper = await openReport();
    const groups = wrapper.findAll(section);
    expect(groups[1]!.get('button').text()).toContain('Name unavailable');
    expect(groups[2]!.get('button').text()).toContain('No institution');
    expect(groups[1]!.get('[data-amount="netWorth"]').text()).toBe(
      '-500.3766 $',
    );
  });

  it.each([
    ['catalog', 'Impossible de charger les établissements'],
    ['internal_error', 'Impossible de charger le patrimoine'],
    ['household_not_found', 'Ce foyer est introuvable'],
  ])('retries a %s error', async (code, message) => {
    failure = code;
    const wrapper = await mountSuspended(App, {
      route: path,
      attachTo: document.body,
    });
    await vi.waitFor(() =>
      expect(wrapper.get('[role="alert"]').text()).toContain(message),
    );
    expect(wrapper.text()).not.toContain('Private error');
    expect(wrapper.find(section).exists()).toBe(false);
    failure = undefined;
    await wrapper.get('[role="alert"] button').trigger('click');
    await vi.waitFor(() => expect(wrapper.findAll(section)).toHaveLength(3));
    expect(document.activeElement).toBe(wrapper.get('h1').element);
  });

  it('drops pending results when the active household changes', async () => {
    let release!: () => void;
    barrier = new Promise<void>((resolve) => {
      release = resolve;
    });
    const wrapper = await mountSuspended(App, { route: path });
    await vi.waitFor(() =>
      expect(
        wrapper.get('[data-testid="wealth-loading"]').attributes('role'),
      ).toBe('status'),
    );
    useActiveHousehold().activate(empty);
    await vi.waitFor(() =>
      expect(wrapper.text()).toContain('Aucun compte actif'),
    );
    release();
    await flushPromises();
    expect(wrapper.find(section).exists()).toBe(false);
    expect(wrapper.get('main a[href="/accounts"]').text()).toBe(
      'Voir les comptes',
    );
  });

  it('discards the previous selection even when returning to an empty household', async () => {
    const wrapper = await openReport();
    const router = useRouter();
    await wrapper.get('main button').trigger('click');
    const origin = wrapper.get('a[href="/accounts/loan"]');
    await origin.trigger('click');
    await router.push(origin.attributes('href'));
    await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe(loan.name));
    const context = useActiveHousehold();
    context.activate(empty);
    router.back();
    await vi.waitFor(() =>
      expect(wrapper.text()).toContain('Aucun compte actif'),
    );
    expect(router.options.history.state.wealthReturn).toBeNull();
    context.activate(household);
    await vi.waitFor(() => expect(wrapper.findAll(section)).toHaveLength(3));
    expect(wrapper.findAll('main [aria-expanded="true"]')).toHaveLength(1);
    expect(document.activeElement).toBe(wrapper.get('h1').element);
  });

  it('drops an archived account and focuses the title when its group disappears', async () => {
    const wrapper = await openReport();
    const router = useRouter();
    await wrapper.get('main button').trigger('click');
    const origin = wrapper.get('a[href="/accounts/cash"]');
    await origin.trigger('click');
    await router.push(origin.attributes('href'));
    await vi.waitFor(() =>
      expect(wrapper.find('.account-detail__restore').exists()).toBe(true),
    );
    report.groups.pop();
    router.back();
    await vi.waitFor(() => expect(wrapper.findAll(section)).toHaveLength(2));
    expect(wrapper.find('a[href="/accounts/cash"]').exists()).toBe(false);
    expect(document.activeElement).toBe(wrapper.get('h1').element);
  });

  it('reveals the loan in its previously collapsed institution after an edit', async () => {
    const wrapper = await openLoan();
    await wrapper.get('.account-detail__edit').trigger('click');
    const form = wrapper.getComponent(AccountEditForm);
    await form.get('#account-edit-institution').setValue('a');
    await form.trigger('submit');
    await vi.waitFor(() =>
      expect(wrapper.get('.account-detail__metadata').text()).toContain(
        'Park Bank',
      ),
    );
    const source = report.groups[1]!;
    const destination = report.groups[0]!;
    destination.accounts.push(source.accounts.shift()!);
    destination.liabilities = '1520.75';
    destination.netWorth = '9007199254739472.3734';
    source.liabilities = '0';
    source.netWorth = source.assets;

    useRouter().back();
    await vi.waitFor(() => expect(wrapper.findAll(section)).toHaveLength(3));
    const link = wrapper.get('#accounts-a a[href="/accounts/loan"]');
    expect(link.element.closest('[hidden]')).toBeNull();
    expect(document.activeElement).toBe(link.element);
    expect(wrapper.get('#group-b').attributes('aria-expanded')).toBe('true');
  });

  it('reveals a renamed loan sorted to the top of the same institution on Back', async () => {
    resizeViewport(320, 640);
    const accounts = report.groups[1]!.accounts;
    const reserve = accounts.pop()!;
    accounts.unshift({ ...reserve, name: 'Growth fund' });
    for (let index = 7; index > 0; index--) {
      accounts.unshift({
        id: `fund-${index}`,
        name: `Fund ${index}`,
        kind: 'savings',
        calculatedBalance: '0',
        economicBalance: '0',
      });
    }
    const wrapper = await openLoan(1500);
    await wrapper.get('.account-detail__edit').trigger('click');
    const form = wrapper.getComponent(AccountEditForm);
    await form.get('#account-edit-name').setValue('Car loan');
    await form.trigger('submit');
    await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe('Car loan'));
    accounts.pop();
    accounts.unshift({ ...loan, name: loanDetail.name });

    const router = useRouter();
    const detail = router.currentRoute.value;
    const restore = vi.spyOn(window, 'scrollTo');
    const reveal = vi.spyOn(HTMLAnchorElement.prototype, 'scrollIntoView');
    router.back();
    await vi.waitFor(() => expect(wrapper.findAll(section)).toHaveLength(3));
    const first = wrapper.get('#accounts-b a');
    expect(first.text()).toContain('Car loan');
    expect(document.activeElement).toBe(first.element);
    expect(restore).toHaveBeenCalledWith(0, 1500);
    expect(reveal).toHaveBeenCalledWith({ block: 'nearest' });
    expect(reveal.mock.contexts).toContain(first.element);
    expect(restore).toHaveBeenCalledBefore(reveal);
    expect(
      router.options.scrollBehavior!(router.currentRoute.value, detail, {
        left: 0,
        top: 1500,
      }),
    ).toBe(false);
  });

  it('restores the same report entry on Back, Forward and Back again', async () => {
    const wrapper = await openLoan();
    const router = useRouter();
    async function returnToLoan() {
      router.back();
      await vi.waitFor(() => expect(wrapper.findAll(section)).toHaveLength(3));
      expect(
        wrapper
          .findAll('main [aria-expanded="true"]')
          .map((button) => button.attributes('id')),
      ).toEqual(['group-b', 'group-unassigned']);
      expect(document.activeElement).toBe(
        wrapper.get('a[href="/accounts/loan"]').element,
      );
      expect(window.scrollY).toBe(480);
    }

    await returnToLoan();
    router.forward();
    await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe(loan.name));
    window.scrollTo(0, 0);
    await returnToLoan();
  });

  it.each(['account', 'group'])(
    'returns to the %s after reading the account and refetching active accounts',
    async (target) => {
      const wrapper = await openReport();
      const router = useRouter();
      await wrapper.get('main button').trigger('click');
      const origin = wrapper.get('a[href="/accounts/loan"]');
      window.scrollTo(0, 480);
      await origin.trigger('click');
      await router.push(origin.attributes('href'));
      await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe(loan.name));
      if (target === 'group') {
        const group = report.groups[1]!;
        group.accounts.shift();
        group.liabilities = '0';
        group.netWorth = group.assets;
      }
      const scroll = vi.spyOn(window, 'scrollTo');
      router.back();
      await vi.waitFor(() =>
        expect(wrapper.findAll('main [aria-expanded="true"]')).toHaveLength(
          report.groups.length,
        ),
      );
      if (target === 'account') {
        expect(document.activeElement).toBe(
          wrapper.get('a[href="/accounts/loan"]').element,
        );
        expect(scroll).toHaveBeenCalledWith(0, 480);
      } else {
        expect(wrapper.find('a[href="/accounts/loan"]').exists()).toBe(false);
        const fallback = wrapper.findAll(section)[1]!.get('button');
        expect(document.activeElement).toBe(fallback.element);
      }
    },
  );
});
