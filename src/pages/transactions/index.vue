<template>
  <div class="transactions-page">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <h1 ref="title" tabindex="-1">{{ t('nav.transactions') }}</h1>
      <div class="flex flex-wrap gap-3">
        <BHButton :to="localePath('/transactions/import')" variant="secondary">
          {{ t('csv.title') }}
        </BHButton>
        <BHButton
          :to="createTo"
          @click.capture="openFromList($event, createTo)"
        >
          <LucidePlus :size="18" aria-hidden="true" />
          {{ t('transactions.form.add') }}
        </BHButton>
      </div>
    </header>

    <BHSurface class="transactions-toolbar">
      <div class="transactions-toolbar__top">
        <form
          role="search"
          class="transactions-search"
          @submit.prevent="applySearch"
        >
          <BHTextInput
            v-model="search"
            :label="t('transactions.filters.search')"
            :placeholder="t('transactions.filters.search_placeholder')"
            type="search"
            name="search"
          />
          <BHButton type="submit" variant="secondary">
            {{ t('transactions.filters.search') }}
          </BHButton>
        </form>
        <BHButton
          variant="secondary"
          class="transactions-toolbar__mobile"
          aria-haspopup="dialog"
          :aria-expanded="filtersOpen"
          @click="openFilters"
        >
          <LucideSlidersHorizontal :size="16" aria-hidden="true" />
          {{ t('transactions.filters.title') }}
        </BHButton>
      </div>
      <div ref="desktopFilters" class="transaction-filters">
        <TransactionFilterFields
          v-model="draft"
          :filters="filters"
          :time-zone="household.timezone"
          :account-options="accountOptions"
          :categories="availableCategories"
          @apply="applyFilters"
        />
      </div>
      <BHModal
        v-model="filtersOpen"
        :title="t('transactions.filters.title')"
        large-close-target
      >
        <TransactionFilterFields
          v-model="dialogDraft"
          :filters="filters"
          :time-zone="household.timezone"
          :account-options="accountOptions"
          :categories="availableCategories"
          @apply="applyFilters"
        />
      </BHModal>

      <div v-if="referencesError" class="transactions-error-wrap" role="alert">
        <p>{{ t('transactions.filters.load_error') }}</p>
        <BHButton variant="secondary" @click="refreshReferences()">
          {{ t('common.retry') }}
        </BHButton>
      </div>
      <p class="sr-only" role="status" aria-atomic="true">
        {{ t('transactions.filters.active_count', chips.length) }}
      </p>
      <ul
        v-if="chips.length"
        class="transactions-chips"
        :aria-label="t('transactions.filters.active')"
      >
        <li v-for="chip in chips" :key="chip.key">
          <BHFilterChip :label="chip.label" @remove="removeFilter(chip.key)" />
        </li>
      </ul>
    </BHSurface>

    <div v-if="!page && pending" class="transactions-loading" role="status">
      <span class="sr-only">{{ t('transactions.loading') }}</span>
      <div
        v-for="index in 3"
        :key="index"
        class="transactions-loading__group"
        aria-hidden="true"
      >
        <div />
        <BHSurface />
      </div>
    </div>
    <div
      v-if="errorKey && !page"
      class="transactions-error transactions-error-wrap"
    >
      <p role="alert">{{ t(errorKey) }}</p>
      <BHButton variant="secondary" @click="loadPage()">{{
        t('common.retry')
      }}</BHButton>
    </div>
    <p class="sr-only" role="status" aria-atomic="true">
      {{ page ? t('transactions.loaded_count', page.items.length) : '' }}
    </p>
    <template v-if="page">
      <BHSurface v-if="!page.items.length" class="transactions-empty">
        <h2>
          {{
            t(
              chips.length
                ? 'transactions.no_results.title'
                : 'transactions.empty.title',
            )
          }}
        </h2>
        <p>
          {{
            t(
              chips.length
                ? 'transactions.no_results.description'
                : 'transactions.empty.description',
            )
          }}
        </p>
        <BHButton v-if="chips.length" variant="secondary" @click="resetFilters">
          {{ t('transactions.filters.clear') }}
        </BHButton>
      </BHSurface>
      <div v-else ref="listElement" class="transactions-list">
        <section
          v-for="group in groups"
          :key="group.date"
          class="transaction-day"
        >
          <h2>
            <time :datetime="group.date">{{
              formatCalendarDate(group.date)
            }}</time>
          </h2>
          <BHSurface>
            <ul>
              <li
                v-for="operation in group.items"
                :key="`${operation.operationType}:${operation.id}`"
              >
                <TransactionListItem
                  :operation="operation"
                  :currency="household.baseCurrency"
                  :to="detailTo(operation)"
                  @click.capture="openFromList($event, detailTo(operation))"
                />
              </li>
            </ul>
          </BHSurface>
        </section>
      </div>
      <div v-if="hasMore || errorKey" class="transactions-pagination">
        <p v-if="errorKey" role="alert">{{ t(errorKey) }}</p>
        <BHButton
          class="transactions-load-more"
          variant="secondary"
          :aria-disabled="pending || undefined"
          :aria-busy="pending || undefined"
          @click="loadMore"
        >
          {{ t(errorKey ? 'common.retry' : 'transactions.load_more') }}
        </BHButton>
        <p v-if="pending" role="status">{{ t('transactions.loading_more') }}</p>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ApiError } from '~/types/api';
import type { CategorySummary } from '~/types/transaction';
import type { Operation, OperationPage } from '~/types/operation';
import {
  createFilterDraft,
  readTransactionFilters,
  transactionFilterQuery,
  type TransactionFilters,
} from '~/utils/transaction-filters';

const pageSize = 50;
const { t } = useI18n();
useHead({ title: () => t('nav.transactions') });
const localePath = useLocalePath();
const { formatCalendarDate } = useLocaleFormatters();
const route = useRoute();
const { activeHousehold } = useActiveHousehold();
const household = activeHousehold.value;
if (!household) {
  throw createError({
    statusCode: 500,
    statusMessage: 'Active household is required',
  });
}

const accountApi = useAccountApi();
const categoryApi = useCategoryApi();
const transactionApi = useTransactionApi();
const listReturn = useTransactionListReturn();
const filters = computed(() => readTransactionFilters(route.query));
const createTo = computed(() =>
  localePath({
    path: '/transactions/new',
    query: transactionFilterQuery(filters.value),
  }),
);
const filterKey = computed(() => JSON.stringify(filters.value));
const search = ref(filters.value.search ?? '');
const filtersOpen = ref(false);
const desktopFilters = ref<HTMLElement>();
watch(
  filtersOpen,
  (open) => {
    // The mobile trigger can disappear while the dialog is open.
    const toolbar = desktopFilters.value;
    if (!open && toolbar && getComputedStyle(toolbar).display !== 'none') {
      toolbar.querySelector('select')?.focus();
    }
  },
  { flush: 'post' },
);
const draft = ref(createFilterDraft(filters.value));
const dialogDraft = ref(createFilterDraft(filters.value));
watch(filters, (next) => {
  draft.value = createFilterDraft(next);
  dialogDraft.value = createFilterDraft(next);
});
const title = ref<HTMLElement>();
const listElement = ref<HTMLElement>();
const page = shallowRef<OperationPage>();
const pending = ref(true);
const errorKey = ref('');
let requestId = 0;

const {
  data: references,
  error: referencesError,
  refresh: refreshReferences,
} = useLazyAsyncData(
  `transaction-filter-references:${household.id}`,
  async () => {
    const [active, archived, categories] = await Promise.all([
      accountApi.list(household.id, { status: 'active' }),
      accountApi.list(household.id, { status: 'archived' }),
      categoryApi.list(household.id),
    ]);
    return { accounts: [...active.items, ...archived.items], categories };
  },
);

const availableCategories = computed(() => {
  const categories: Pick<CategorySummary, 'id' | 'name' | 'kind'>[] =
    references.value?.categories.slice() ?? [];
  const selected = filters.value.categoryId;
  if (selected && !categories.some(({ id }) => id === selected)) {
    const operation = page.value?.items.find(
      (item) =>
        item.operationType === 'transaction' && item.category?.id === selected,
    );
    if (operation?.operationType === 'transaction' && operation.category) {
      categories.push(operation.category);
    }
  }
  return categories;
});

const accountOptions = computed(() => {
  const options = (references.value?.accounts ?? []).map(({ id, name }) => ({
    value: id,
    label: name,
  }));
  const selected = filters.value.accountId;
  if (selected && !options.some(({ value }) => value === selected)) {
    options.push({
      value: selected,
      label: t('transactions.filters.selected_account'),
    });
  }
  return options;
});

type ChipKey = 'search' | 'period' | 'accountId' | 'nature' | 'category';
const chips = computed(() => {
  const {
    search,
    dateFrom,
    dateTo,
    accountId,
    nature,
    categoryId,
    uncategorized,
  } = filters.value;
  const items: { key: ChipKey; label: string }[] = [];
  if (search) items.push({ key: 'search', label: search });
  if (dateFrom || dateTo) {
    items.push({
      key: 'period',
      label: t('transactions.filters.range', {
        from: filterDateLabel(dateFrom),
        to: filterDateLabel(dateTo),
      }),
    });
  }
  if (accountId) {
    items.push({
      key: 'accountId',
      label:
        accountOptions.value.find(({ value }) => value === accountId)?.label ??
        accountId,
    });
  }
  if (nature)
    items.push({ key: 'nature', label: t(`transactions.natures.${nature}`) });
  if (categoryId || uncategorized) {
    items.push({
      key: 'category',
      label: uncategorized
        ? t('transactions.uncategorized')
        : (availableCategories.value.find(({ id }) => id === categoryId)
            ?.name ?? t('transactions.filters.selected_category')),
    });
  }
  return items;
});

const groups = computed(() => {
  const groups: { date: string; items: Operation[] }[] = [];
  for (const operation of page.value?.items ?? []) {
    const previous = groups.at(-1);
    if (previous?.date === operation.bookingDate) {
      previous.items.push(operation);
    } else {
      groups.push({ date: operation.bookingDate, items: [operation] });
    }
  }
  return groups;
});
const hasMore = computed(() => {
  const current = page.value;
  return Boolean(current && current.page * current.limit < current.total);
});

onMounted(() => title.value?.focus({ preventScroll: true }));
onScopeDispose(() => requestId++);
useRuntimeHook('app:data:refresh', (keys) => {
  if (!keys?.includes(`transaction-list:${household.id}`)) return;
  const visit = listReturn.restore(household.id, route.fullPath);
  const pageCount = Math.max(page.value?.page ?? 1, visit?.pageCount ?? 1);
  page.value = undefined;
  return loadPage(undefined, pageCount);
});
watch(
  filterKey,
  (_, previous) => {
    search.value = filters.value.search ?? '';
    const visit =
      previous === undefined
        ? listReturn.restore(household.id, route.fullPath)
        : undefined;
    page.value = visit?.page;
    if (page.value) {
      pending.value = false;
    } else {
      void loadPage(undefined, visit?.pageCount);
    }
  },
  { immediate: true },
);

function filterDateLabel(date?: string) {
  if (!date) return t('transactions.filters.unbounded');
  return Number.isNaN(Date.parse(date)) ? date : formatCalendarDate(date);
}

function detailTo(operation: Operation) {
  return localePath({
    path: `/transactions/${operation.operationType}/${encodeURIComponent(operation.id)}`,
    query: transactionFilterQuery(filters.value),
  });
}

function openFromList(event: MouseEvent, destination: string) {
  if (page.value) {
    return listReturn.openFromList(
      event,
      household.id,
      route.fullPath,
      destination,
      page.value,
    );
  }
}

function updateFilters(next: TransactionFilters) {
  return navigateTo(
    localePath({ path: '/transactions', query: transactionFilterQuery(next) }),
  );
}

function applySearch() {
  return updateFilters({
    ...filters.value,
    search: search.value.trim() || undefined,
  });
}

function openFilters() {
  // Cancelling the dialog leaves the unfinished desktop fields untouched.
  dialogDraft.value = { ...draft.value };
  filtersOpen.value = true;
}

function applyFilters(next: TransactionFilters) {
  // Applying the same dates might leave the URL unchanged.
  draft.value = createFilterDraft(next);
  filtersOpen.value = false;
  return updateFilters(next);
}

async function removeFilter(key: ChipKey) {
  const next = { ...filters.value };
  if (key === 'period') {
    delete next.dateFrom;
    delete next.dateTo;
  } else if (key === 'category') {
    delete next.categoryId;
    delete next.uncategorized;
  } else {
    next[key] = undefined;
  }
  await updateFilters(next);
  await nextTick();
  title.value?.focus({ preventScroll: true });
}

async function resetFilters() {
  await updateFilters({});
  await nextTick();
  title.value?.focus({ preventScroll: true });
}

async function loadPage(previous?: OperationPage, pageCount = 1) {
  const id = ++requestId;
  pending.value = true;
  errorKey.value = '';
  try {
    do {
      const result = await transactionApi.list(household.id, {
        ...filters.value,
        page: previous ? previous.page + 1 : 1,
        limit: previous?.limit ?? pageSize,
      });
      if (id !== requestId) return;
      page.value = previous
        ? { ...result, items: [...previous.items, ...result.items] }
        : result;
      previous = page.value;
    } while (previous.page < pageCount && hasMore.value);
  } catch (error) {
    if (id === requestId) {
      errorKey.value =
        error instanceof ApiError &&
        error.errors?.some(({ code }) => code === 'invalid_date_range')
          ? 'transactions.filters.invalid_date_range'
          : 'transactions.load_error';
    }
  } finally {
    if (id === requestId) pending.value = false;
  }
}

async function loadMore(event: MouseEvent) {
  const previous = page.value;
  if (!previous || pending.value || !hasMore.value) return;
  const trigger = event.currentTarget;
  const wasFocused = document.activeElement === trigger;
  await loadPage(previous);
  if (
    wasFocused &&
    (document.activeElement === trigger ||
      document.activeElement === document.body) &&
    page.value?.page === previous.page + 1
  ) {
    const rows =
      listElement.value?.querySelectorAll<HTMLElement>('.transaction-row');
    rows?.item(previous.items.length)?.focus();
  }
}
</script>

<style lang="css" scoped>
.transactions-page {
  @apply mx-auto grid w-full max-w-6xl grid-cols-1 gap-5 px-4 py-6 sm:px-6 lg:gap-6 lg:px-8 lg:py-8;
}

.transactions-page h1 {
  @apply font-poppins text-2xl font-semibold sm:text-3xl;
}

.transactions-toolbar {
  @apply grid grid-cols-1 gap-4 p-3 sm:p-4;
}

.transactions-toolbar__top {
  @apply flex flex-wrap items-end gap-3;
}

.transactions-search {
  @apply flex min-w-0 flex-1 basis-72 flex-wrap items-end gap-2;
}

.transactions-search > :first-child {
  @apply min-w-0 flex-1 basis-36;
}

.transactions-toolbar__mobile {
  @apply lg:hidden;
}

.transaction-filters {
  @apply hidden lg:block;
}

.transactions-chips {
  @apply flex flex-wrap gap-2 break-all;
}

.transactions-list,
.transactions-loading {
  @apply grid gap-5;
}

.transaction-day,
.transactions-loading__group {
  @apply grid gap-2;
}

.transaction-day h2 {
  @apply px-1 text-sm font-semibold text-theme-text-secondary;
}

.transaction-day li + li {
  @apply border-t border-theme-border-primary;
}

.transactions-loading__group {
  @apply motion-safe:animate-pulse;
}

.transactions-loading__group > :first-child {
  @apply h-4 w-28 rounded bg-theme-bg-elevated;
}

.transactions-loading__group > :last-child {
  @apply h-28;
}

.transactions-empty,
.transactions-error-wrap,
.transactions-pagination {
  @apply grid justify-items-center gap-3 text-center text-sm text-theme-text-secondary;
}

.transactions-empty {
  @apply p-6 sm:p-8;
}

.transactions-empty h2 {
  @apply font-poppins text-lg font-semibold text-theme-text-primary;
}

.transactions-error-wrap {
  @apply rounded-surface border border-theme-border-primary bg-theme-bg-card p-4;
}

[role='alert'] {
  @apply text-theme-status-error-strong;
}
</style>
