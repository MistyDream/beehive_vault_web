<template>
  <form class="transaction-filter-fields" @submit.prevent="apply">
    <BHSelect
      v-model="period"
      name="period"
      :label="t('transactions.filters.period')"
      :options="periodOptions"
      @update:model-value="periodChanged = true"
    />
    <BHSelect
      v-model="accountId"
      name="accountId"
      :label="t('transactions.account')"
      :placeholder="t('transactions.filters.all_accounts')"
      :options="accountOptions"
    />
    <BHSelect
      v-model="nature"
      name="nature"
      :label="t('transactions.filters.nature')"
      :placeholder="t('transactions.filters.all_natures')"
      :options="natureOptions"
      @update:model-value="adjustCategory"
    />
    <BHSelect
      v-model="category"
      name="category"
      :label="t('transactions.category')"
      :placeholder="t('transactions.filters.all_categories')"
      :options="categoryOptions"
      :disabled="nature === 'transfer'"
    />
    <div v-if="period === 'custom'" class="transaction-filter-fields__dates">
      <BHDateInput
        v-model="dateFrom"
        :label="t('transactions.filters.date_from')"
        :error="dateError"
      />
      <BHDateInput
        v-model="dateTo"
        :label="t('transactions.filters.date_to')"
      />
    </div>
    <BHButton type="submit" variant="secondary">
      {{ t('transactions.filters.apply') }}
    </BHButton>
  </form>
</template>

<script setup lang="ts">
import type { CategorySummary, TransactionNature } from '~/types/transaction';
import type { SelectOption } from '~/types/form';
import type { TimeZoneId } from '~/types/household';
import {
  getTransactionPeriods,
  type TransactionFilters,
} from '~/utils/transaction-filters';

const props = defineProps<{
  filters: TransactionFilters;
  timeZone: TimeZoneId;
  accountOptions: SelectOption[];
  categories: Pick<CategorySummary, 'id' | 'name' | 'kind'>[];
}>();
const emit = defineEmits<{ apply: [filters: TransactionFilters] }>();
const { t } = useI18n();

const dateFrom = ref('');
const dateTo = ref('');
const period = ref('all');
const periodChanged = ref(false);
const accountId = ref('');
const nature = ref('');
const category = ref('');
const dateError = ref('');

watch(
  () => props.filters,
  (filters) => {
    dateFrom.value = filters.dateFrom ?? '';
    dateTo.value = filters.dateTo ?? '';
    accountId.value = filters.accountId ?? '';
    nature.value = filters.nature ?? '';
    category.value = filters.uncategorized
      ? 'uncategorized'
      : (filters.categoryId ?? '');
    dateError.value = '';
    periodChanged.value = false;
    period.value =
      Object.entries(getTransactionPeriods(props.timeZone)).find(
        ([, range]) =>
          range.dateFrom === dateFrom.value && range.dateTo === dateTo.value,
      )?.[0] ?? (dateFrom.value || dateTo.value ? 'custom' : 'all');
  },
  { immediate: true },
);

const periodOptions = computed(() =>
  ['all', 'current', 'previous', 'custom'].map((value) => ({
    value,
    label: t(`transactions.filters.periods.${value}`),
  })),
);
const natures: TransactionNature[] = ['income', 'expense', 'transfer'];
const natureOptions = computed(() =>
  natures.map((value) => ({
    value,
    label: t(`transactions.natures.${value}`),
  })),
);
const categoryOptions = computed(() => {
  const options = props.categories
    .filter(({ kind }) => !nature.value || kind === nature.value)
    .map(({ id, name }) => ({ value: id, label: name }));

  if (
    props.filters.categoryId &&
    !props.categories.some(({ id }) => id === props.filters.categoryId) &&
    nature.value === (props.filters.nature ?? '')
  ) {
    options.push({
      value: props.filters.categoryId,
      label: t('transactions.filters.selected_category'),
    });
  }
  return [
    { value: 'uncategorized', label: t('transactions.uncategorized') },
    ...options,
  ];
});

function adjustCategory(selectedNature: string) {
  if (
    selectedNature === 'transfer' ||
    !categoryOptions.value.some(({ value }) => value === category.value)
  ) {
    category.value = '';
  }
}

function apply() {
  let dateRange: Pick<TransactionFilters, 'dateFrom' | 'dateTo'> = {};
  if (period.value === 'current' || period.value === 'previous') {
    // Applied dates can match a shortcut without the user having selected it.
    dateRange = periodChanged.value
      ? getTransactionPeriods(props.timeZone)[period.value]
      : { dateFrom: props.filters.dateFrom, dateTo: props.filters.dateTo };
  } else if (period.value === 'custom') {
    dateRange = {
      dateFrom: dateFrom.value || undefined,
      dateTo: dateTo.value || undefined,
    };
  }

  if (
    dateRange.dateFrom &&
    dateRange.dateTo &&
    dateRange.dateFrom > dateRange.dateTo
  ) {
    dateError.value = t('transactions.filters.invalid_date_range');
    return;
  }

  dateError.value = '';
  periodChanged.value = false;
  const selectedNature = natures.find((value) => value === nature.value);
  const selectedCategory = selectedNature === 'transfer' ? '' : category.value;
  emit('apply', {
    ...props.filters,
    dateFrom: dateRange.dateFrom,
    dateTo: dateRange.dateTo,
    accountId: accountId.value || undefined,
    nature: selectedNature,
    categoryId:
      selectedCategory === 'uncategorized'
        ? undefined
        : selectedCategory || undefined,
    uncategorized: selectedCategory === 'uncategorized' || undefined,
  });
}
</script>

<style lang="css" scoped>
.transaction-filter-fields {
  @apply grid gap-3 sm:grid-cols-2;
}

@media (min-width: 1024px) {
  .transaction-filter-fields {
    @apply grid-cols-[repeat(4,minmax(0,1fr))_auto] items-end;
  }
}

.transaction-filter-fields__dates {
  @apply grid gap-3 sm:col-span-2 sm:grid-cols-2 lg:col-span-4;
}

.transaction-filter-fields__dates :deep(input) {
  @apply min-h-11 min-w-0 w-full;
}

.transaction-filter-fields > button {
  @apply justify-self-start;
}
</style>
