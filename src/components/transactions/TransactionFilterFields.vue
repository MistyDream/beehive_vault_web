<template>
  <form class="transaction-filter-fields" @submit.prevent="apply">
    <BHSelect
      v-model="draft.period"
      name="period"
      :label="t('transactions.filters.period')"
      :options="periodOptions"
    />
    <BHSelect
      v-model="draft.accountId"
      name="accountId"
      :label="t('transactions.account')"
      :placeholder="t('transactions.filters.all_accounts')"
      :options="accountOptions"
    />
    <BHSelect
      v-model="draft.nature"
      name="nature"
      :label="t('transactions.filters.nature')"
      :placeholder="t('transactions.filters.all_natures')"
      :options="natureOptions"
      @update:model-value="adjustCategory"
    />
    <BHSelect
      v-model="draft.category"
      name="category"
      :label="t('transactions.category')"
      :placeholder="t('transactions.filters.all_categories')"
      :options="categoryOptions"
      :disabled="draft.nature === 'transfer'"
    />
    <div
      v-if="draft.period === 'custom'"
      class="transaction-filter-fields__dates"
    >
      <BHDateInput
        v-model="draft.dateFrom"
        :label="t('transactions.filters.date_from')"
        :error="dateError"
      />
      <BHDateInput
        v-model="draft.dateTo"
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
  type createFilterDraft,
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

const draft = defineModel<ReturnType<typeof createFilterDraft>>({
  required: true,
});
const dateError = ref('');

type DateRange = Pick<TransactionFilters, 'dateFrom' | 'dateTo'>;

watch(draft, () => {
  dateError.value = '';
});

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
  const { nature } = draft.value;
  const options = props.categories
    .filter(({ kind }) => !nature || kind === nature)
    .map(({ id, name }) => ({ value: id, label: name }));

  if (
    props.filters.categoryId &&
    !props.categories.some(({ id }) => id === props.filters.categoryId) &&
    nature === (props.filters.nature ?? '')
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
    !categoryOptions.value.some(({ value }) => value === draft.value.category)
  ) {
    draft.value.category = '';
  }
}

function apply() {
  const { period, dateFrom, dateTo, nature, accountId, category } = draft.value;
  let dateRange: DateRange = {};
  if (period === 'current' || period === 'previous') {
    dateRange = getTransactionPeriods(props.timeZone)[period];
  } else if (period === 'custom') {
    dateRange = {
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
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
  const selectedNature = natures.find((value) => value === nature);
  const selectedCategory = selectedNature === 'transfer' ? '' : category;
  emit('apply', {
    ...props.filters,
    dateFrom: dateRange.dateFrom,
    dateTo: dateRange.dateTo,
    accountId: accountId || undefined,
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
  @apply grid grid-cols-1 gap-3 sm:grid-cols-2;
}

.transaction-filter-fields__dates {
  @apply grid grid-cols-1 gap-3 sm:col-span-2 sm:grid-cols-2;
}

@media (min-width: 1024px) {
  .transaction-filters .transaction-filter-fields {
    @apply grid-cols-[repeat(4,minmax(0,1fr))_auto] items-end;
  }

  .transaction-filters .transaction-filter-fields__dates {
    @apply col-span-4;
  }
}

.transaction-filter-fields__dates :deep(input) {
  @apply min-h-11 min-w-0 w-full;
}

.transaction-filter-fields > button {
  @apply justify-self-start;
}
</style>
