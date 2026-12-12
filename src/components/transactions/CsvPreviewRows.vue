<template>
  <div class="grid min-w-0 gap-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p role="status" class="font-medium">
        {{ t('csv.valid_count', validCount) }} ·
        {{ t('csv.rejected_count', rows.length - validCount) }}
      </p>
      <BHSelect
        v-if="rows.length"
        v-model="status"
        name="status"
        :label="t('csv.filter')"
        :options="options"
      />
    </div>

    <p v-if="!rows.length">{{ t('csv.empty') }}</p>
    <p v-else-if="!validCount">{{ t('csv.all_rejected') }}</p>
    <p
      v-if="rows.length"
      ref="range"
      class="csv-range"
      role="status"
      aria-atomic="true"
      tabindex="-1"
    >
      {{
        filtered.length
          ? t('table.pagination_info', {
              from: offset + 1,
              to: offset + visible.length,
              total: filtered.length,
            })
          : t('csv.no_results')
      }}
    </p>

    <ul v-if="visible.length" class="csv-rows">
      <li v-for="row in visible" :key="row.line">
        <div class="flex flex-wrap items-center gap-2">
          <strong>{{ t('csv.line', { line: row.line }) }}</strong>
          <BHBadge :variant="row.status === 'valid' ? 'success' : 'error'">
            {{ t(`csv.status.${row.status}`) }}
          </BHBadge>
        </div>
        <template v-if="row.status === 'valid'">
          <div class="min-w-0">
            <time :datetime="row.bookingDate" class="text-theme-text-secondary">
              {{ formatCalendarDate(row.bookingDate) }}
            </time>
            <p class="whitespace-pre-wrap">{{ row.label }}</p>
          </div>
          <div class="min-w-0 font-semibold md:text-right">
            <span class="sr-only">{{ t('csv.fields.amount') }}</span>
            <BHCurrencyDisplay
              :amount="row.signedAmount"
              :currency="currency"
              minimum-fraction-digits="currency"
              :maximum-fraction-digits="4"
            />
          </div>
        </template>
        <ul v-else class="grid gap-1 md:col-span-2">
          <li v-for="error in row.errors" :key="error.code">
            <strong v-if="error.field">
              {{ t(`csv.fields.${error.field}`) }} ·
            </strong>
            {{ t(`csv.errors.${error.code}`) }}
          </li>
        </ul>
      </li>
    </ul>

    <div v-if="filtered.length > pageSize" class="flex flex-wrap gap-3">
      <BHButton
        variant="secondary"
        :disabled="!offset"
        @click="showPage(offset - pageSize)"
      >
        {{ t('table.previous_page') }}
      </BHButton>
      <BHButton
        class="csv-next"
        variant="secondary"
        :disabled="offset + pageSize >= filtered.length"
        @click="showPage(offset + pageSize)"
      >
        {{ t('table.next_page') }}
      </BHButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { CsvPreview } from '~/types/csv';

const { rows, currency } = defineProps<Pick<CsvPreview, 'rows' | 'currency'>>();
const { t } = useI18n();
const { formatCalendarDate } = useLocaleFormatters();
const pageSize = 50;
const offset = ref(0);
const range = ref<HTMLElement>();
const status = ref('all');
const options = computed(() =>
  ['all', 'valid', 'rejected'].map((value) => ({
    value,
    label: t(`csv.status.${value}`),
  })),
);
const validCount = computed(
  () => rows.filter((row) => row.status === 'valid').length,
);
const filtered = computed(() =>
  status.value === 'all'
    ? rows
    : rows.filter((row) => row.status === status.value),
);
const visible = computed(() =>
  filtered.value.slice(offset.value, offset.value + pageSize),
);
watch(status, () => {
  offset.value = 0;
});

async function showPage(start: number) {
  offset.value = start;
  await nextTick();
  range.value?.focus();
}
</script>

<style scoped>
.csv-rows > li {
  @apply grid items-center gap-2 border-t border-theme-border-secondary py-4;
  @apply md:grid-cols-[12rem_minmax(0,1fr)_minmax(0,32%)] md:gap-4;
}

.csv-rows :deep(.variant-success) {
  @apply bg-theme-status-success/10;
}

.csv-rows :deep(.variant-error) {
  @apply bg-theme-status-error/10;
}
</style>
