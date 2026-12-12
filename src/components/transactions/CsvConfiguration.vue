<template>
  <div class="grid min-w-0 gap-4">
    <div class="csv-fields">
      <BHSelect
        v-for="(options, field) in formats"
        :id="`csv-${field}`"
        :key="field"
        v-model="format[field]"
        :name="field"
        :label="t(`csv.fields.${field}`)"
        :options="options"
        :error="errors[field]"
        :disabled="busy"
        required
      />
    </div>

    <BHSurface tone="elevated" class="min-w-0 p-3">
      <strong>{{ t('csv.sample') }}</strong>
      <pre class="mt-2 whitespace-pre-wrap text-xs">{{ sample }}</pre>
    </BHSurface>

    <p
      v-if="structure.error"
      role="alert"
      class="text-theme-status-error-strong"
    >
      {{ t(`csv.errors.${structure.error}`) }}
    </p>
    <template v-else>
      <p class="text-theme-text-secondary">{{ t('csv.mapping_help') }}</p>
      <div class="csv-fields">
        <BHSelect
          v-for="column in columns"
          :id="`csv-${column}`"
          :key="column"
          v-model="format.columns[column]"
          :name="column"
          :label="t(`csv.fields.${column}`)"
          :placeholder="t('common.select_placeholder')"
          :options="headers"
          :error="errors[column]"
          :disabled="busy"
          required
        />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { CsvColumn, CsvErrors, CsvFormat, CsvOption } from '~/types/csv';
import type { SelectOption } from '~/types/form';
import type { CsvStructure } from '~/utils/csv-structure';

const { structure } = defineProps<{
  structure: CsvStructure;
  sample: string;
  errors: CsvErrors;
  busy: boolean;
  columns: CsvColumn[];
}>();
const format = defineModel<CsvFormat>({ required: true });
const { t } = useI18n();

const headers = computed(() =>
  (structure.headers ?? []).map((value) => ({ value, label: value })),
);

function choices(values: string[]) {
  return values.map((value) => ({ value, label: t(`csv.options.${value}`) }));
}

const formats = computed<Record<CsvOption, SelectOption[]>>(() => ({
  delimiter: choices(['semicolon', 'comma', 'tab']),
  dateFormat: choices(['day_month_year', 'year_month_day', 'month_day_year']),
  decimalSeparator: choices(['comma', 'dot']),
}));
</script>

<style scoped>
.csv-fields {
  @apply grid min-w-0 grid-cols-1 items-start gap-4 md:grid-cols-3;
}

.csv-fields :deep(.bh-form-field),
.csv-fields :deep(.bh-select) {
  @apply min-w-0 grid-cols-1;
}
</style>
