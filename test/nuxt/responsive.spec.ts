import { readFileSync } from 'node:fs';
import { enableAutoUnmount } from '@vue/test-utils';
import {
  mockNuxtImport,
  mountSuspended,
  registerEndpoint,
} from '@nuxt/test-utils/runtime';
import {
  afterAll,
  afterEach,
  beforeAll,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest';
import { nextTick, reactive } from 'vue';
import { compileStyleAsync, parse } from 'vue/compiler-sfc';
import { createI18n } from 'vue-i18n';
import tailwindcss from 'tailwindcss';
import {
  AccountComposition,
  AccountDetail,
  AccountList,
  BHButton,
  BHCurrencyDisplay,
  BHDateInput,
  BHDesktopSidebar,
  BHFormField,
  BHMobileNavigation,
  BHModal,
  BHNavigationLink,
  BHSelect,
  CsvClassification,
  CurrentMonthSummary,
  HouseholdMenu,
  HouseholdSelectionScreen,
  InstitutionBreakdown,
  MobileMoreMenu,
  MonthlyFlowSankey,
  NetWorthHistoryContent,
  TransactionListItem,
} from '#components';
import App from '~/app.vue';
import TransactionDetail from '~/pages/transactions/[operationType]/[operationId].vue';
import type { CsvChoice } from '~/types/csv';
import type { TransactionOperation } from '~/types/transaction';
import { resizeViewport, screens } from './viewport';

const { global: i18n } = createI18n({
  legacy: false,
  locale: 'fr',
  messages: {
    fr: JSON.parse(readFileSync('i18n/locales/fr-FR.json', 'utf8')),
  },
});
mockNuxtImport('useI18n', () => () => i18n);

// Vitest normally omits styles. Exercise the components' actual scoped rules
// and media queries. Happy DOM does not measure rendered boxes or overflow.
const sheet = document.createElement('style');
beforeAll(async () => {
  for (const component of [
    AccountComposition,
    AccountDetail,
    AccountList,
    BHButton,
    BHCurrencyDisplay,
    BHDateInput,
    BHDesktopSidebar,
    BHFormField,
    BHMobileNavigation,
    BHModal,
    BHNavigationLink,
    BHSelect,
    CurrentMonthSummary,
    HouseholdMenu,
    HouseholdSelectionScreen,
    InstitutionBreakdown,
    MobileMoreMenu,
    MonthlyFlowSankey,
    NetWorthHistoryContent,
    TransactionDetail,
    TransactionListItem,
  ]) {
    const { __file: filename, __scopeId: id } = component as unknown as {
      __file: string;
      __scopeId: string;
    };
    const { descriptor } = parse(readFileSync(filename, 'utf8'));
    const { code, errors } = await compileStyleAsync({
      source: descriptor.styles[0]!.content,
      filename,
      id,
      scoped: true,
      postcssPlugins: [tailwindcss('./tailwind.config.js')],
    });
    expect(errors).toEqual([]);
    if (component === BHDateInput) {
      expect(code).toContain('border-color: rgb(var(--color-text-muted)');
    }
    sheet.textContent += code;
  }
  document.head.append(sheet);
});
afterAll(() => sheet.remove());

function compiledRules() {
  return Array.from(sheet.sheet!.cssRules).filter(
    (rule): rule is CSSStyleRule => rule instanceof CSSStyleRule,
  );
}

it('marks active navigation, periods and dates without relying on color', () => {
  const rules = compiledRules();
  for (const state of ['.is-active', '[aria-pressed', 'tr[aria-current']) {
    const marked = rules.some(
      (rule) =>
        rule.selectorText.includes(state) &&
        rule.style.textDecorationLine === 'underline',
    );
    expect(marked, state).toBe(true);
  }
});

it('uses contrasting focus rings in compiled styles', () => {
  const rules = compiledRules();
  for (const selector of [
    '.bh-button',
    '.bh-date-input__input',
    '.account-list__row',
  ]) {
    const focus = rules.find(
      (rule) =>
        rule.selectorText.startsWith(selector) &&
        rule.selectorText.includes(':focus-visible') &&
        rule.style.getPropertyValue('--tw-ring-color'),
    );
    expect(focus?.style.getPropertyValue('--tw-ring-color')).toContain(
      '--color-accent-primary-strong',
    );
  }
});

const household = {
  id: 'personal',
  name: 'Personal'.repeat(10),
  baseCurrency: 'EUR',
  timezone: 'Europe/Paris',
};
const base = '/api/households/personal';
const amount = '9876543210.12';
const account = {
  id: 'daily',
  householdId: household.id,
  name: 'Checking'.repeat(12),
  kind: 'checking',
  currency: 'EUR',
  calculatedBalance: `-${amount}`,
  archivedAt: null,
};
const operation: TransactionOperation = {
  operationType: 'transaction',
  id: 'purchase',
  householdId: household.id,
  account: {
    id: account.id,
    name: account.name,
    kind: 'checking',
    archived: false,
  },
  label: 'Store'.repeat(100),
  bookingDate: '2026-01-10',
  nature: 'expense',
  amount,
  effect: 'standard',
  economicAmount: `-${amount}`,
  accountAmount: `-${amount}`,
  category: null,
  origin: 'import',
  note: null,
  createdAt: '2026-01-10T12:00:00Z',
  updatedAt: '2026-01-10T12:00:00Z',
};
let households = [household];
registerEndpoint('/api/households', () => households);
registerEndpoint('/api/households', {
  method: 'POST',
  handler: () => household,
});
let institutionsBarrier: Promise<void> | undefined;
registerEndpoint('/api/institutions', async () => {
  await institutionsBarrier;
  return [];
});
registerEndpoint(`${base}/categories`, () => []);
registerEndpoint(`${base}/accounts`, () => ({
  items: [account],
  totals: { daily: account.calculatedBalance, savings: '0', liabilities: '0' },
}));
registerEndpoint(`${base}/accounts/daily`, () => account);
registerEndpoint(`${base}/net-worth/by-institution`, () => ({
  currency: 'EUR',
  groups: [
    {
      institutionId: null,
      assets: '0',
      liabilities: amount,
      netWorth: account.calculatedBalance,
      accounts: [{ ...account, economicBalance: account.calculatedBalance }],
    },
  ],
}));
registerEndpoint(`${base}/accounts/daily/balances`, () => []);
registerEndpoint(`${base}/transactions`, () => ({
  items: [operation],
  total: 1,
  page: 1,
  limit: 50,
}));
registerEndpoint(`${base}/transactions/${operation.id}`, () => operation);
let summaryBarrier: Promise<void> | undefined;
registerEndpoint(`${base}/summary`, async () => {
  await summaryBarrier;
  return {
    currency: 'EUR',
    assets: '0',
    liabilities: amount,
    netWorth: account.calculatedBalance,
  };
});
registerEndpoint(`${base}/monthly-flows/2026-01`, () => ({
  month: '2026-01',
  dateFrom: '2026-01-01',
  dateTo: '2026-01-31',
  currency: 'EUR',
  income: { total: '0', transactionCount: 0, categories: [] },
  expenses: {
    total: amount,
    transactionCount: 1,
    categories: [
      { categoryId: null, categoryName: null, amount, transactionCount: 1 },
    ],
  },
  netFlow: account.calculatedBalance,
}));

enableAutoUnmount(afterEach);
afterEach(() => {
  households = [household];
  institutionsBarrier = undefined;
  summaryBarrier = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  clearNuxtData();
});

function style(selector: string) {
  const element = document.querySelector(selector);
  expect(element, selector).toBeTruthy();
  return getComputedStyle(element!);
}

it.each([390, 1440])(
  'keeps page and dialog text opaque during transitions at %i px',
  async (width) => {
    resizeViewport(width, 900);
    const globalStyles = document.createElement('style');
    globalStyles.textContent = readFileSync('src/assets/css/main.css', 'utf8');
    document.head.append(globalStyles);
    onTestFinished(() => globalStyles.remove());
    const wrapper = await mountSuspended(App, {
      route: '/accounts/daily',
      attachTo: document.body,
    });
    const action = '.account-detail__update-balance';
    await vi.waitFor(() => expect(wrapper.find(action).exists()).toBe(true));
    await wrapper.get(action).trigger('click');

    // Vue Test Utils stubs transitions. Apply their endpoints to the real roots.
    for (const [selector, name] of [
      ['.account-detail-page', 'page'],
      ['.bh-modal', 'modal'],
    ] as const) {
      const root = document.querySelector(selector)!;
      for (const phase of ['enter', 'leave']) {
        const active = `${name}-${phase}-active`;
        const state = `${name}-${phase}-${phase === 'enter' ? 'from' : 'to'}`;
        root.classList.add(active, state);
        expect.soft(getComputedStyle(root).opacity || '1', state).toBe('1');
        root.classList.remove(active, state);
      }
    }
  },
);

it('keeps the effect selector opaque when a nature enables it', async () => {
  const choice = reactive<CsvChoice>({
    selected: true,
    nature: '',
    effect: '',
  });
  const wrapper = await mountSuspended(CsvClassification, {
    attachTo: document.body,
    props: { suffix: 2, modelValue: choice },
  });
  const select = wrapper.get<HTMLSelectElement>('#csv-effect-2').element;
  expect(select.disabled).toBe(true);
  expect.soft(getComputedStyle(select).opacity || '1').toBe('1');
  await wrapper.get('#csv-nature-2').setValue('expense');
  expect(select.disabled).toBe(false);
  expect(getComputedStyle(select).opacity || '1').toBe('1');
  expect(getComputedStyle(select).transition).not.toContain('opacity');
});

function expectWrapping(selector: string) {
  expect(style(selector).whiteSpace, selector).not.toBe('nowrap');
  expect(style(selector).textOverflow, selector).not.toBe('ellipsis');
}

it.each(screens)('navigates at $width CSS pixels', async (screen) => {
  const { width, height } = screen;
  resizeViewport(width, height);
  vi.setSystemTime(new Date('2026-01-15T12:00:00Z'));
  const wrapper = await mountSuspended(App, {
    route: '/',
    attachTo: document.body,
  });
  const router = useRouter();
  async function follow(selector: string, target: string) {
    // RouterLink is stubbed by mountSuspended.
    await router.push(wrapper.get(selector).attributes('href'));
    await vi.waitFor(() => expect(wrapper.find(target).exists()).toBe(true));
  }
  await vi.waitFor(() =>
    expect(wrapper.find('.overview-page__content').exists()).toBe(true),
  );
  const mobile = width < 1024;
  const nav = mobile ? '.bh-mobile-navigation' : '.bh-desktop-sidebar';
  expect(style('.bh-mobile-navigation').display).toBe(
    mobile ? 'block' : 'none',
  );
  expect(style('.bh-desktop-sidebar').display).toBe(mobile ? 'none' : 'flex');
  if (mobile) {
    await wrapper.get('.bh-mobile-navigation__more').trigger('click');
    expectWrapping('.mobile-more-menu__details strong');
    const change = document.querySelector<HTMLButtonElement>(
      '.mobile-more-menu__actions button',
    );
    change!.click();
  } else {
    expectWrapping('.household-menu__details strong');
    await wrapper.get('.household-menu__trigger').trigger('click');
    document.querySelector<HTMLButtonElement>('[role="menuitem"]')!.click();
  }
  await nextTick();
  const choice = wrapper.get('.household-selection-screen__choice');
  expect(document.activeElement).toBe(wrapper.get('h1').element);
  await vi.waitFor(() =>
    expect(document.title).toContain(wrapper.get('h1').text()),
  );
  expect(choice.text()).toContain(household.name);
  expectWrapping('.household-selection-screen__details strong');
  await choice.trigger('click');
  await vi.waitFor(() =>
    expect(wrapper.find('.account-composition__row').exists()).toBe(true),
  );
  expect(style('.account-composition__details small').display).toBe('block');
  expect(document.activeElement).toBe(wrapper.get('h1').element);
  expect(document.title).toContain(wrapper.get('h1').text());
  const signedAmount = '-9 876 543 210,12 €';
  expect(
    wrapper.findAll('.net-worth-summary dd').map((value) => value.text()),
  ).toEqual([signedAmount, '0,00 €', '9 876 543 210,12 €']);
  expect(wrapper.get('.account-composition__amount').text()).toContain(
    signedAmount,
  );
  for (const selector of [
    '.account-composition__all-link',
    '#by-institution',
    '.current-month-summary__report-link',
    '.current-month-summary__metric a',
  ]) {
    expect(style(selector).minHeight, selector).toBe('44px');
  }
  await follow('#by-institution', '.institution-account');
  expectWrapping('.institution-account strong');
  expect(style('.institution-account').minHeight).toBe('44px');
  expect(style('.institution-account').gridTemplateColumns).toContain(
    width < 768 ? 'minmax(0, 1fr)' : 'minmax(0, 1.5fr)',
  );
  expect(wrapper.get('.institution-account').text()).toContain(account.name);
  expect(wrapper.get('[data-amount="netWorth"]').text()).toBe(signedAmount);
  await follow('main a[href="/#by-institution"]', '#by-institution');
  expect(document.activeElement).toBe(wrapper.get('#by-institution').element);
  await follow(`${nav} a[href="/accounts"]`, '.account-list__row');
  expectWrapping('.account-list__details strong');
  expect(style('.account-list__amount').overflowWrap).toBe('anywhere');
  expect(wrapper.get('.account-list__amount').text()).toContain(signedAmount);
  await follow('.account-list__row', '.account-detail__operation');
  expectWrapping('.account-detail__operation-details strong');
  expect(wrapper.get('.account-detail__operation').text()).toContain(
    signedAmount,
  );
  await follow('.account-detail__all-transactions', '.transaction-row');
  expect(wrapper.get('.transaction-row').text()).toContain(operation.label);
  expect(wrapper.get('.transaction-row__amount').text()).toContain(
    signedAmount,
  );
  expect(style('.transaction-row__amount').overflowWrap).toBe('anywhere');
  await follow('.transaction-row', '.transaction-detail__fields');
  expect(wrapper.get('.transaction-detail h1').text()).toBe(operation.label);
  expect(wrapper.get('.transaction-detail__panel').text()).toContain(
    signedAmount,
  );
  expect(style('.transaction-detail h1').overflowWrap).toBe('anywhere');
  expect(style('.transaction-detail').gridTemplateColumns).toContain(
    'minmax(0, 1fr)',
  );
  expect(wrapper.get('.transaction-detail__fields a').text()).toBe(
    account.name,
  );
  expect(style('.transaction-detail__fields').overflowWrap).toBe('anywhere');
  await follow('.transaction-back', '.transaction-row');
  await follow('a[href="/transactions/import"]', '#csv-accountId');
  expect(style('.bh-form-field').minWidth).toBe('0px');
  await follow(`${nav} a[href="/"]`, '.current-month-summary__report-link');
  await follow('.current-month-summary__report-link', '.report-row');
  expect(document.title).toContain(wrapper.get('h1').text());
  expect(style('.sankey').display).toBe(mobile ? 'none' : 'block');
  expect(wrapper.get('.report-row').attributes('href')).toBe(
    wrapper.get('figure a').attributes('href'),
  );
  await follow('.report-row', '.transaction-row');
  expect(router.currentRoute.value.query).toEqual({
    dateFrom: '2026-01-01',
    dateTo: '2026-01-31',
    nature: 'expense',
    uncategorized: 'true',
  });
});

it('announces the first household creation across the layout change', async () => {
  households = [];
  const wrapper = await mountSuspended(App, {
    route: '/accounts/new',
    attachTo: document.body,
  });
  await vi.waitFor(() =>
    expect(wrapper.find('#household-name').exists()).toBe(true),
  );
  const region = document.querySelector(
    '[aria-live="polite"] [data-sonner-toaster]',
  );
  await wrapper.get('#household-name').setValue(household.name);
  await wrapper.get('form').trigger('submit');
  await vi.waitFor(() =>
    expect(wrapper.find('.account-form').exists()).toBe(true),
  );
  expect(document.querySelectorAll('[data-sonner-toaster]')).toHaveLength(1);
  expect(region?.isConnected).toBe(true);
  expect(region?.querySelector('[data-sonner-toast]')?.textContent).toContain(
    'Le foyer a été créé.',
  );
});

it('names the household menu and supports Escape and Tab during opening', async () => {
  resizeViewport(1440, 900);
  const wrapper = await mountSuspended(App, {
    route: '/accounts',
    attachTo: document.body,
  });
  await vi.waitFor(() =>
    expect(wrapper.find('.account-list__row').exists()).toBe(true),
  );
  const trigger = wrapper.get<HTMLButtonElement>('.household-menu__trigger');
  trigger.element.focus();
  for (const options of [
    { key: 'Escape' },
    { key: 'Tab' },
    { key: 'Tab', shiftKey: true },
  ]) {
    await trigger.trigger('keydown.down');
    const menu = document.querySelector<HTMLElement>('[role="menu"]')!;
    const items = menu.querySelectorAll<HTMLElement>('[role="menuitem"]');
    await vi.waitFor(() => expect(document.activeElement).toBe(items[0]));
    expect(menu.getAttribute('aria-label')).toContain(household.name);
    items[0]!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'End', bubbles: true }),
    );
    expect(document.activeElement).toBe(items[items.length - 1]);
    const event = new KeyboardEvent('keydown', {
      ...options,
      bubbles: true,
      cancelable: true,
    });
    document.activeElement!.dispatchEvent(event);
    if (options.key === 'Tab') expect(event.defaultPrevented).toBe(false);
    await nextTick();
    expect(trigger.attributes('aria-expanded')).toBe('false');
    // The browser continues Tab navigation from the trigger, outside the portal.
    expect(document.activeElement).toBe(trigger.element);
    expect(menu.hasAttribute('inert')).toBe(true);
  }
});

it.each([
  ['/accounts/daily', '.account-detail-page__loading', '.account-detail'],
  ['/accounts/new', '.account-creation-page__loading', '.account-form'],
])('preserves menu focus on %s', async (route, loading, ready) => {
  resizeViewport(1440, 900);
  let release!: () => void;
  institutionsBarrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  const wrapper = await mountSuspended(App, { route, attachTo: document.body });
  await vi.waitFor(() => expect(wrapper.find(loading).exists()).toBe(true));
  const trigger = wrapper.get<HTMLButtonElement>('.household-menu__trigger');
  trigger.element.focus();
  await trigger.trigger('keydown.down');
  await vi.waitFor(() =>
    expect(document.activeElement?.getAttribute('role')).toBe('menuitem'),
  );
  const item = document.activeElement;
  release();
  await vi.waitFor(() => expect(wrapper.find(ready).exists()).toBe(true));
  expect(document.activeElement).toBe(item);
  document.activeElement!.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
  );
  await nextTick();
  expect(trigger.attributes('aria-expanded')).toBe('false');
  expect(document.activeElement).toBe(trigger.element);
});

it('keeps focus in the household menu when the overview finishes loading', async () => {
  resizeViewport(1440, 900);
  vi.setSystemTime(new Date('2026-01-15T12:00:00Z'));
  const wrapper = await mountSuspended(App, {
    route: '/net-worth/by-institution',
    attachTo: document.body,
  });
  await vi.waitFor(() =>
    expect(wrapper.find('.institution-account').exists()).toBe(true),
  );
  let release!: () => void;
  summaryBarrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  const back = wrapper.get('main a[href="/#by-institution"]');
  await useRouter().push(back.attributes('href'));
  await vi.waitFor(() =>
    expect(wrapper.find('.overview-page__loading').exists()).toBe(true),
  );
  await wrapper.get('.household-menu__trigger').trigger('keydown.down');
  await vi.waitFor(() =>
    expect(document.activeElement?.getAttribute('role')).toBe('menuitem'),
  );
  const item = document.activeElement;
  release();
  await vi.waitFor(() =>
    expect(wrapper.find('#by-institution').exists()).toBe(true),
  );
  expect(document.activeElement).toBe(item);
});

it.each([
  { width: 390, height: 844, target: '.bh-mobile-navigation__more' },
  { width: 1440, height: 900, target: '.household-menu__trigger' },
])('restores menu focus on Escape at $width px', async (screen) => {
  const { width, height, target } = screen;
  const resize = resizeViewport(390, 844);
  const wrapper = await mountSuspended(App, {
    route: '/transactions',
    attachTo: document.body,
  });
  await vi.waitFor(() =>
    expect(wrapper.find('.transaction-row').exists()).toBe(true),
  );
  const more = wrapper.get<HTMLButtonElement>('.bh-mobile-navigation__more');
  more.element.focus();
  await more.trigger('click');
  const close = document.querySelector<HTMLButtonElement>('.bh-modal__close')!;
  close.focus();
  resize(width, height);
  const mobile = width < 1024;
  expect(style('.bh-mobile-navigation').display).toBe(
    mobile ? 'block' : 'none',
  );
  expect(style('.bh-desktop-sidebar').display).toBe(mobile ? 'none' : 'flex');
  close.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
  );
  await nextTick();
  expect(more.attributes('aria-expanded')).toBe('false');
  expect(document.activeElement).toBe(wrapper.get(target).element);
});

it('returns from a diagram source to the matching row after narrowing', async () => {
  const resize = resizeViewport(1440, 900);
  const wrapper = await mountSuspended(App, {
    route: '/monthly-report/2026-01',
    attachTo: document.body,
  });
  const router = useRouter();
  await vi.waitFor(() => expect(wrapper.find('figure a').exists()).toBe(true));
  const origin = wrapper.get('figure a');
  const href = origin.attributes('href');
  await origin.trigger('click');
  await router.push(href);
  await vi.waitFor(() =>
    expect(wrapper.find('.transaction-row').exists()).toBe(true),
  );
  resize(390, 844);
  router.back();
  await vi.waitFor(() =>
    expect(document.activeElement).toBe(
      wrapper.get(`.report-row[href="${href}"]`).element,
    ),
  );
});

it('keeps the balance draft and actions in a shrinking visual viewport', async () => {
  const resize = resizeViewport(390, 844);
  const viewport = Object.assign(new EventTarget(), {
    height: 844,
    offsetTop: 0,
    scale: 1,
  });
  vi.stubGlobal('visualViewport', viewport);
  const wrapper = await mountSuspended(App, {
    route: '/accounts/daily',
    attachTo: document.body,
  });
  await vi.waitFor(() =>
    expect(wrapper.find('.account-detail__update-balance').exists()).toBe(true),
  );
  const trigger = wrapper.get<HTMLButtonElement>(
    '.account-detail__update-balance',
  );
  trigger.element.focus();
  await trigger.trigger('click');
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
  const date = dialog.querySelector<HTMLInputElement>('input[type="date"]')!;
  expect(date.required).toBe(true);
  const field = dialog.querySelector<HTMLInputElement>('[name="amount"]')!;
  field.focus();
  const reveal = vi.spyOn(field, 'scrollIntoView');
  field.value = '-9876543,12';
  field.dispatchEvent(new Event('input'));
  resize(844, 390);
  viewport.height = 180;
  viewport.offsetTop = 34;
  viewport.dispatchEvent(new Event('resize'));
  await nextTick();
  expect(dialog.style.getPropertyValue('--viewport-height')).toBe('180px');
  expect(dialog.style.getPropertyValue('--viewport-top')).toBe('34px');
  expect(document.activeElement).toBe(field);
  expect(reveal).toHaveBeenCalledWith({ block: 'nearest' });
  expect(field.value).toBe('-9876543,12');
  expect(style('.bh-modal').overflowY).toBe('auto');
  expect(style('.bh-modal__close').minWidth).toBe('44px');
  expect(style('.bh-modal__close').minHeight).toBe('44px');
  expect(style('.bh-date-input__input').minHeight).toBe('44px');
  const submit = style('.account-balance-form__actions [type="submit"]');
  expect(submit.minHeight).toBe('44px');
  dialog.querySelector<HTMLButtonElement>('form [type="button"]')!.click();
  await nextTick();
  expect(document.activeElement).toBe(trigger.element);
});
