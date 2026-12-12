<template>
  <div class="grid min-w-0 grid-cols-1 gap-4">
    <div
      v-if="editable"
      class="flex flex-wrap items-center justify-between gap-3"
    >
      <p role="status" class="font-medium">
        {{ t('csv.valid_count', validCount) }} ·
        {{ t('csv.rejected_count', rows.length - validCount) }} ·
        {{ t('csv.selected_count', selectedCount) }}
      </p>
      <BHSelect
        v-if="rows.length"
        v-model="status"
        name="status"
        :label="t('csv.filter')"
        :options="options"
      />
    </div>

    <template v-if="editable && validCount">
      <div class="flex flex-wrap gap-3">
        <BHButton
          id="csv-select-all"
          variant="secondary"
          @click="selectAll(true)"
        >
          {{ t('csv.select_all') }}
        </BHButton>
        <BHButton variant="ghost" @click="selectAll(false)">
          {{ t('csv.select_none') }}
        </BHButton>
      </div>
      <fieldset
        class="grid min-w-0 grid-cols-1 gap-3 rounded-control bg-theme-bg-elevated p-4"
      >
        <legend class="font-semibold">{{ t('csv.bulk') }}</legend>
        <p>{{ t('csv.bulk_help') }}</p>
        <CsvClassification v-model="bulk" suffix="bulk" />
        <BHButton
          id="csv-apply"
          class="justify-self-start"
          variant="secondary"
          :disabled="!selectedCount || !bulk.nature || !bulk.effect"
          @click="applyBulk"
        >
          {{ t('csv.apply') }}
        </BHButton>
        <p role="status" class="sr-only">{{ announcement }}</p>
      </fieldset>
    </template>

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
      <li v-for="(row, index) in visible" :key="row.line">
        <div class="flex flex-wrap items-center gap-2">
          <BHButton
            v-if="editable && row.status === 'valid'"
            :id="`csv-line-${row.line}`"
            :aria-label="t('csv.select_line', row)"
            :aria-pressed="choiceFor(row.line).selected"
            :aria-describedby="
              issue(row.line, 'line') ? `csv-error-${row.line}` : undefined
            "
            :variant="choiceFor(row.line).selected ? 'primary' : 'secondary'"
            @click="toggle(row.line, index, $event)"
          >
            <LucideCheck
              v-if="choiceFor(row.line).selected"
              :size="16"
              aria-hidden="true"
            />
            {{ t('csv.line', { line: row.line }) }}
          </BHButton>
          <strong v-else>{{ t('csv.line', { line: row.line }) }}</strong>
          <BHBadge
            v-if="editable"
            :variant="row.status === 'valid' ? 'success' : 'error'"
          >
            {{ t(`csv.status.${row.status}`) }}
          </BHBadge>
          <p
            v-if="issue(row.line, 'line')"
            :id="`csv-error-${row.line}`"
            class="text-theme-status-error-strong"
          >
            {{ issue(row.line, 'line') }}
          </p>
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
          <fieldset v-if="editable" class="min-w-0 md:col-span-3">
            <legend class="sr-only">{{ t('csv.select_line', row) }}</legend>
            <CsvClassification
              :model-value="choiceFor(row.line)"
              :suffix="row.line"
              :nature-error="issue(row.line, 'nature')"
              :effect-error="issue(row.line, 'effect')"
              @change="emit('classificationChange')"
            />
          </fieldset>
          <div v-else class="grid gap-1 md:col-span-3">
            <p>
              {{ t('csv.classification') }} · {{ classification(row.line) }}
            </p>
            <template v-if="results.has(row.line)">
              <strong>{{ resultLabel(row.line) }}</strong>
              <p>{{ transactionLabel(row.line) }}</p>
            </template>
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
import type {
  CsvChoice,
  CsvConfirmation,
  CsvPreview,
  CsvRowIssue,
} from '~/types/csv';

const { rows, issues, confirmation, selectedCount } = defineProps<
  Pick<CsvPreview, 'rows' | 'currency'> & {
    editable: boolean;
    selectedCount: number;
    issues: CsvRowIssue[];
    confirmation?: CsvConfirmation;
  }
>();
const choices = defineModel<Record<number, CsvChoice>>('choices', {
  required: true,
});
const emit = defineEmits<{
  selectionChange: [];
  classificationChange: [];
}>();
const { t } = useI18n();
const { formatCalendarDate } = useLocaleFormatters();
const bulk = ref<CsvChoice>({ selected: false, nature: '', effect: '' });
const announcement = ref('');
const results = computed(
  () => new Map(confirmation?.rows.map((row) => [row.line, row])),
);

function issue(line: number, field: CsvRowIssue['field']) {
  const found = issues.find(
    (item) => item.line === line && item.field === field,
  );
  return found?.message;
}

function choiceFor(line: number) {
  return choices.value[line]!;
}

function classification(line: number) {
  const { nature, effect } = choiceFor(line);
  const movement = t(`csv.effects.${nature}.${effect}`);
  return `${t(`transactions.natures.${nature}`)} · ${movement}`;
}

function resultLabel(line: number) {
  return t(`csv.status.${results.value.get(line)?.status}`);
}

function transactionLabel(line: number) {
  const id = results.value.get(line)?.transactionId;
  return t('csv.transaction_id', { id });
}

async function toggle(line: number, index: number, event: MouseEvent) {
  const restoreFocus =
    status.value === 'selected' &&
    event.currentTarget === document.activeElement;
  const position = offset.value + index;
  const choice = choiceFor(line);
  choice.selected = !choice.selected;
  emit('selectionChange');

  if (!restoreFocus) return;
  await nextTick();
  const neighbor = filtered.value[position] ?? filtered.value[position - 1];
  const button =
    neighbor && document.getElementById(`csv-line-${neighbor.line}`);
  (button ?? range.value)?.focus();
}

function selectAll(selected: boolean) {
  if (selectedCount === (selected ? validCount.value : 0)) return;
  for (const choice of Object.values(choices.value)) choice.selected = selected;
  emit('selectionChange');
}

async function applyBulk() {
  const { nature, effect } = bulk.value;
  if (!nature || !effect) return;
  let count = 0;
  for (const choice of Object.values(choices.value)) {
    if (!choice.selected) continue;
    choice.nature = nature;
    choice.effect = effect;
    count++;
  }
  emit('classificationChange');
  announcement.value = '';
  await nextTick();
  announcement.value = t('csv.applied', count);
}

const pageSize = 50;
const offset = ref(0);
const range = ref<HTMLElement>();
const status = ref('all');
const options = computed(() =>
  ['all', 'valid', 'rejected', 'selected'].map((value) => ({
    value,
    label: t(`csv.status.${value}`),
  })),
);
const validCount = computed(
  () => rows.filter((row) => row.status === 'valid').length,
);
const filtered = computed(() => {
  if (status.value === 'all') return rows;
  if (status.value === 'selected') {
    return rows.filter((row) => choices.value[row.line]?.selected);
  }
  return rows.filter((row) => row.status === status.value);
});
const visible = computed(() =>
  filtered.value.slice(offset.value, offset.value + pageSize),
);
watch(
  status,
  () => {
    offset.value = 0;
  },
  { flush: 'sync' },
);
watch(filtered, (items) => {
  if (!items.length) offset.value = 0;
  else if (offset.value >= items.length) offset.value -= pageSize;
});

function reveal(line: number) {
  status.value = 'all';
  const index = rows.findIndex((row) => row.line === line);
  offset.value = Math.floor(index / pageSize) * pageSize;
}
defineExpose({ reveal });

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
