<template>
  <div class="csv-import">
    <header class="grid gap-2">
      <h1 ref="title" tabindex="-1">{{ t('csv.title') }}</h1>
      <p class="text-theme-text-secondary">{{ t('csv.description') }}</p>
      <ol class="flex flex-wrap gap-2">
        <li
          v-for="(item, index) in steps"
          :key="item"
          :aria-current="step === item ? 'step' : undefined"
        >
          {{ index + 1 }} · {{ t(`csv.steps.${item}`) }}
        </li>
      </ol>
    </header>

    <BHSurface class="grid min-w-0 grid-cols-1 gap-4 p-4 text-sm sm:p-6">
      <h2 ref="heading" tabindex="-1">{{ t(`csv.steps.${step}`) }}</h2>
      <p v-if="step !== 'source'" class="font-medium">
        {{ account?.name }} · {{ preview?.currency ?? account?.currency }} ·
        {{ fileName }}
      </p>
      <p role="status" aria-atomic="true" :class="{ 'sr-only': !busy }">
        {{ busy ? t(`csv.${busy}`) : '' }}
      </p>
      <div
        v-if="busy === 'loading'"
        class="h-11 rounded-control bg-theme-bg-elevated motion-safe:animate-pulse"
        aria-hidden="true"
      />
      <div
        v-if="hasErrors"
        ref="summary"
        role="alert"
        tabindex="-1"
        class="csv-errors"
      >
        <p>{{ message || t('transactions.form.error.summary') }}</p>
        <a
          v-if="selectionError"
          href="#csv-select-all"
          @click.prevent="focusSelection()"
        >
          {{ selectionError }}
        </a>
        <a
          v-for="issue in rowIssues"
          :key="`${issue.line}-${issue.field}`"
          :href="`#csv-${issue.field}-${issue.line}`"
          @click.prevent="focusSelection(issue)"
        >
          {{ t('csv.line', { line: issue.line }) }} ·
          {{ t(`csv.fields.${issue.field}`) }} · {{ issue.message }}
        </a>
        <a
          v-for="field in invalidFields"
          :key="field"
          :href="`#csv-${field}`"
          @click.prevent="focusField(field)"
        >
          {{ t(`csv.fields.${field}`) }} · {{ errors[field] }}
        </a>
        <BHButton v-if="loadFailed" variant="secondary" @click="loadAccounts">
          {{ t('common.retry') }}
        </BHButton>
      </div>
      <template v-if="!busy && !loadFailed && !accounts.length">
        <p role="status">{{ t('csv.no_accounts') }}</p>
        <BHButton :to="localePath('/accounts')" variant="secondary">
          {{ t('nav.accounts') }}
        </BHButton>
      </template>

      <form
        v-if="accounts.length"
        ref="form"
        novalidate
        :aria-busy="!!busy"
        class="grid min-w-0 grid-cols-1 gap-5"
        @submit.prevent="advance"
      >
        <div v-show="step === 'source'" class="csv-source">
          <BHSelect
            id="csv-accountId"
            v-model="accountId"
            name="accountId"
            :label="t('csv.fields.accountId')"
            :options="accountOptions"
            :placeholder="t('common.select_placeholder')"
            :error="errors.accountId"
            :disabled="!!busy"
            required
          />
          <BHFormField
            id="csv-file"
            v-slot="{ inputId, describedBy, invalid }"
            :label="t('csv.fields.file')"
            :help="t('csv.file_help')"
            :error="errors.file"
            required
          >
            <input
              :id="inputId"
              type="file"
              accept=".csv,text/csv"
              required
              :aria-invalid="invalid || undefined"
              :aria-describedby="describedBy"
              :disabled="!!busy"
              @change="readFile"
            />
            <span v-if="fileName">{{ fileName }}</span>
          </BHFormField>
        </div>

        <CsvConfiguration
          v-if="step === 'configuration'"
          v-model="format"
          :sample="csv.slice(0, 500)"
          :structure="structure"
          :columns="columns"
          :errors="errors"
          :busy="!!busy"
        />
        <template v-if="step === 'confirmation' && preview">
          <BHTextInput
            id="csv-fileName"
            v-model="fileName"
            :label="t('csv.fields.fileName')"
            :error="errors.fileName"
            :disabled="!!busy"
            required
            @keydown.enter.prevent
            @update:model-value="delete fieldErrors.fileName"
          />
          <p class="font-medium">
            {{ t('csv.selected_count', selected.length) }} ·
            {{ t('csv.excluded_count', preview.rows.length - selected.length) }}
          </p>
          <p>{{ t('csv.review_help') }}</p>
          <p>{{ t('csv.duplicate_help') }}</p>
        </template>
        <p
          v-if="step === 'confirmation' || step === 'result'"
          role="status"
          aria-atomic="true"
          :class="step === 'result' ? 'font-medium' : 'sr-only'"
        >
          <template v-if="step === 'result'">
            {{ t('csv.imported_count', importedCount) }} ·
            {{ t('csv.duplicate_count', selected.length - importedCount) }}
          </template>
        </p>
        <CsvPreviewRows
          v-if="preview && step !== 'configuration' && step !== 'source'"
          :key="step"
          ref="list"
          v-model:choices="choices"
          :editable="step === 'preview'"
          :rows="step === 'preview' ? preview.rows : selected"
          :selected-count="selected.length"
          :currency="preview.currency"
          :confirmation="confirmation"
          :issues="rowIssues"
          @selection-change="onSelectionChange"
          @classification-change="onClassificationChange"
        />

        <div v-if="step === 'result'" class="flex flex-wrap gap-3">
          <BHButton
            :to="localePath({ path: '/transactions', query: { accountId } })"
          >
            {{ t('csv.transactions') }}
          </BHButton>
          <BHButton id="csv-restart" variant="secondary" @click="restart">
            {{ t('csv.restart') }}
          </BHButton>
          <BHButton id="csv-reimport" variant="ghost" @click="review">
            {{ t('csv.reimport') }}
          </BHButton>
        </div>
        <div v-else class="flex flex-col gap-3 sm:flex-row sm:justify-end">
          <BHButton
            v-if="step !== 'source'"
            class="csv-back"
            variant="secondary"
            :disabled="!!busy"
            @click="goTo(previousStep)"
          >
            {{ t(`csv.steps.${previousStep}`) }}
          </BHButton>
          <BHButton
            v-if="step !== 'preview' || hasValidRows"
            type="submit"
            :disabled="!!busy || invalidStructure"
          >
            {{ t(action) }}
          </BHButton>
        </div>
      </form>
    </BHSurface>
  </div>
</template>

<script setup lang="ts">
import { isLiabilityAccountKind } from '~/constants/account';
import type { Account } from '~/types/account';
import { ApiError } from '~/types/api';
import type {
  CsvChoice,
  CsvColumn,
  CsvConfirmation,
  CsvErrors,
  CsvField,
  CsvFormat,
  CsvPreview,
  CsvRowIssue,
  CsvSelection,
} from '~/types/csv';
import type { HouseholdId } from '~/types/household';
import { inspectCsv } from '~/utils/csv-structure';

const { householdId } = defineProps<{ householdId: HouseholdId }>();
const { t, te } = useI18n();
const localePath = useLocalePath();
const route = useRoute();
const { activeHousehold, initialize } = useActiveHousehold();
const switchLocked = useHouseholdSwitchLock();
const api = useAccountApi();
const refreshOperation = useOperationRefresh(householdId);
const toast = useToast();

const steps = [
  'source',
  'configuration',
  'preview',
  'confirmation',
  'result',
] as const;
type Step = (typeof steps)[number];
const step = ref<Step>('source');
useHead({ title: () => `${t('csv.title')} · ${t(`csv.steps.${step.value}`)}` });
const previousStep = computed(
  () => steps[steps.indexOf(step.value) - 1] ?? 'source',
);
const title = ref<HTMLElement>();
const heading = ref<HTMLElement>();
const form = ref<HTMLFormElement>();
const summary = ref<HTMLElement>();
type PendingAction = 'loading' | 'reading' | 'analyzing' | 'confirming';
const busy = ref<PendingAction | null>('loading');
const loadFailed = ref(false);
const message = ref('');
const fieldErrors = ref<CsvErrors>({});
const validateMappings = ref(false);
const accounts = shallowRef<Account[]>([]);
const accountId = ref('');
const account = computed(() =>
  accounts.value.find(({ id }) => id === accountId.value),
);
const accountOptions = computed(() =>
  accounts.value.map(({ id, name, kind, currency }) => {
    const family = t(isLiabilityAccountKind(kind) ? 'csv.debt' : 'csv.asset');
    return { value: id, label: `${name} · ${family} · ${currency}` };
  }),
);
const fileName = ref('');
const csv = ref('');
const maxBytes = 1024 * 1024;
const columns: CsvColumn[] = ['bookingDate', 'label', 'amount'];
const format = ref<CsvFormat>({
  delimiter: 'semicolon',
  dateFormat: 'day_month_year',
  decimalSeparator: 'comma',
  columns: { bookingDate: '', label: '', amount: '' },
});
const structure = computed(() => inspectCsv(csv.value, format.value.delimiter));
const invalidStructure = computed(
  () => step.value === 'configuration' && !!structure.value.error,
);
const errors = computed(() => {
  const current = { ...fieldErrors.value };
  if (!validateMappings.value || invalidStructure.value) return current;

  const mapping = format.value.columns;
  for (const column of columns) {
    const name = mapping[column];
    if (!name) current[column] = t('csv.errors.empty_column_mapping');
    else if (
      columns.some((other) => other !== column && mapping[other] === name)
    ) {
      current[column] = t('csv.errors.duplicate_column_mapping');
    }
  }
  return current;
});
const invalidFields = computed(() => {
  const fields = Object.keys(errors.value) as CsvField[];
  return fields.filter((field) => errors.value[field]);
});
const preview = shallowRef<CsvPreview>();
const hasValidRows = computed(() =>
  preview.value?.rows.some((row) => row.status === 'valid'),
);
const choices = ref<Record<number, CsvChoice>>({});
const selected = computed(() =>
  (preview.value?.rows ?? []).filter(
    (row) => row.status === 'valid' && choices.value[row.line]?.selected,
  ),
);
const validSelectionSize = computed(
  () => selected.value.length > 0 && selected.value.length <= 5000,
);
const reviewed = shallowRef<CsvSelection[]>([]);
const confirmation = shallowRef<CsvConfirmation>();
const importedCount = computed(() => {
  const rows = confirmation.value?.rows ?? [];
  return rows.filter((row) => row.status === 'imported').length;
});
const list = ref<{ reveal: (line: number) => void }>();
const rowIssues = ref<(CsvRowIssue & { rejectedValue?: string })[]>([]);
const selectionError = ref('');
const hasErrors = computed(
  () =>
    message.value ||
    invalidFields.value.length ||
    rowIssues.value.length ||
    selectionError.value,
);
const retry = ref(false);
const action = computed(() => {
  if (busy.value) return `csv.${busy.value}`;
  if (step.value === 'source') return 'csv.configure';
  if (step.value === 'preview') return 'csv.review';
  if (retry.value) return 'common.retry';
  return step.value === 'confirmation' ? 'csv.confirm' : 'csv.preview';
});

let disposed = false;
function isCurrent() {
  return !disposed && activeHousehold.value?.id === householdId;
}

onMounted(() => {
  title.value?.focus();
  void loadAccounts();
});
onScopeDispose(() => {
  disposed = true;
  if (busy.value === 'analyzing' || busy.value === 'confirming') {
    switchLocked.value = false;
  }
});
useEventListener('beforeunload', (event) => {
  if (csv.value && step.value !== 'result') event.preventDefault();
});

function resetPreview() {
  preview.value = undefined;
  choices.value = {};
  reviewed.value = [];
  confirmation.value = undefined;
  delete fieldErrors.value.fileName;
  clearSelectionErrors();
}

function restart() {
  resetPreview();
  resetColumns();
  csv.value = '';
  fileName.value = '';
  const input = form.value?.querySelector<HTMLInputElement>('#csv-file');
  if (input) input.value = '';
  goTo('source');
}

function resetColumns() {
  format.value.columns = { bookingDate: '', label: '', amount: '' };
}

watch(() => format.value.delimiter, resetColumns);
watch(
  accountId,
  () => {
    resetPreview();
    message.value = '';
    delete fieldErrors.value.accountId;
  },
  { flush: 'sync' },
);
watch(
  () => {
    const { columns, ...options } = format.value;
    return { ...options, ...columns };
  },
  (next, previous) => {
    resetPreview();
    message.value = '';
    retry.value = false;
    for (const field of Object.keys(next) as (keyof typeof next)[]) {
      if (next[field] !== previous[field]) fieldErrors.value[field] = undefined;
    }
  },
  { flush: 'sync' },
);

function clearSelectionErrors() {
  selectionError.value = '';
  rowIssues.value = [];
}

function onSelectionChange() {
  if (validSelectionSize.value) selectionError.value = '';
  rowIssues.value = rowIssues.value.filter(
    ({ line }) => choices.value[line]?.selected,
  );
}

function onClassificationChange() {
  rowIssues.value = rowIssues.value.filter(({ line, field, rejectedValue }) => {
    if (field === 'line') return true;
    const value = choices.value[line]?.[field];
    return !value || value === rejectedValue;
  });
}

function clearErrors() {
  clearSelectionErrors();
  message.value = '';
  fieldErrors.value = {};
  validateMappings.value = false;
  retry.value = false;
}

function goTo(next: Step) {
  clearErrors();
  step.value = next;
  nextTick(() => heading.value?.focus());
}

async function focusField(field: CsvField) {
  if (field === 'fileName') {
    if (!prepareReview()) return focusSummary();
    step.value = 'confirmation';
  } else if (field === 'file' || field === 'accountId') {
    step.value = 'source';
  } else {
    step.value = 'configuration';
  }
  await nextTick();
  form.value?.querySelector<HTMLElement>(`#csv-${field}`)?.focus();
}

async function focusSelection(issue?: CsvRowIssue) {
  step.value = 'preview';
  await nextTick();
  if (issue) list.value?.reveal(issue.line);
  await nextTick();
  const id = issue ? `${issue.field}-${issue.line}` : 'select-all';
  form.value?.querySelector<HTMLElement>(`#csv-${id}`)?.focus();
}

function focusSummary() {
  nextTick(() => summary.value?.focus());
}

async function loadAccounts() {
  clearErrors();
  loadFailed.value = false;
  busy.value = 'loading';
  try {
    const collection = await api.list(householdId, { status: 'active' });
    if (!isCurrent()) return;
    accounts.value = collection.items.filter(
      (item) => item.householdId === householdId && !item.archivedAt,
    );
    accountId.value =
      accounts.value.find(({ id }) => id === route.query.accountId)?.id ?? '';
  } catch (error) {
    if (!isCurrent()) return;
    if (error instanceof ApiError && error.code === 'household_not_found') {
      return initialize();
    }
    loadFailed.value = true;
    message.value = t('csv.errors.accounts');
    focusSummary();
  } finally {
    busy.value = null;
  }
}

async function readFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  delete fieldErrors.value.file;
  resetColumns();
  csv.value = '';
  fileName.value = file?.name ?? '';
  if (!file) return;

  if (file.size > maxBytes) {
    fieldErrors.value.file = t('csv.errors.too_large');
  } else {
    busy.value = 'reading';
    try {
      // Keep the BOM in the payload. Only the header reader skips it.
      const bytes = await file.arrayBuffer();
      if (!isCurrent()) return;
      const decoder = new TextDecoder('utf-8', {
        fatal: true,
        ignoreBOM: true,
      });
      const text = decoder.decode(bytes);
      if (text.trim()) csv.value = text;
      else fieldErrors.value.file = t('csv.errors.empty');
    } catch {
      fieldErrors.value.file = t('csv.errors.encoding');
    } finally {
      busy.value = null;
    }
  }
  if (fieldErrors.value.file) focusSummary();
}

async function advance() {
  if (busy.value || !isCurrent() || step.value === 'result') return;
  if (step.value === 'preview') return review();
  if (step.value === 'confirmation') return confirmImport();
  if (step.value === 'source') {
    if (!account.value)
      fieldErrors.value.accountId = t('transactions.form.error.accountId');
    if (!csv.value) fieldErrors.value.file ||= t('csv.errors.file');
    if (invalidFields.value.length) return focusSummary();
    return goTo('configuration');
  }

  clearErrors();
  if (structure.value.error || !account.value || !csv.value) return;
  validateMappings.value = true;
  if (invalidFields.value.length) return focusSummary();
  if (preview.value) return goTo('preview');

  const body = { csv: csv.value, format: format.value };
  if (new TextEncoder().encode(JSON.stringify(body)).length > 2 * maxBytes) {
    message.value = t('csv.errors.json_size');
    return focusSummary();
  }

  busy.value = 'analyzing';
  switchLocked.value = true;
  try {
    const result = await api.previewCsv(householdId, accountId.value, body);
    if (!isCurrent()) return;
    const initial: Record<number, CsvChoice> = {};
    for (const row of result.rows) {
      if (row.status === 'valid') {
        initial[row.line] = { selected: false, nature: '', effect: '' };
      }
    }
    choices.value = initial;
    preview.value = result;
    goTo('preview');
  } catch (error) {
    if (!isCurrent()) return;
    handleFailure(error);
    focusSummary();
  } finally {
    busy.value = null;
    if (!disposed) switchLocked.value = false;
  }
}

function review() {
  clearErrors();
  if (!prepareReview()) return focusSummary();
  goTo('confirmation');
}

function prepareReview() {
  if (!validSelectionSize.value) {
    selectionError.value = t('csv.errors.invalid_selection_size');
    return false;
  }
  const rows: CsvSelection[] = [];
  for (const { line } of selected.value) {
    const { nature, effect } = choices.value[line]!;
    if (!nature || !effect) {
      const field = !nature ? 'nature' : 'effect';
      rowIssues.value = [{ line, field, message: t(`csv.errors.${field}`) }];
      return false;
    }
    rows.push({ line, nature, effect });
  }
  reviewed.value = rows;
  confirmation.value = undefined;
  return true;
}

async function confirmImport() {
  clearErrors();
  const name = fileName.value.trim();
  // Match any Unicode control character in the file name, without captures.
  if (!name || [...name].length > 255 || /\p{Cc}/u.test(fileName.value)) {
    fieldErrors.value.fileName = t('csv.errors.invalid_file_name');
    return focusSummary();
  }
  const body = {
    csv: csv.value,
    format: format.value,
    fileName: fileName.value,
    rows: reviewed.value,
  };
  if (new TextEncoder().encode(JSON.stringify(body)).length > 2.5 * maxBytes) {
    message.value = t('csv.errors.json_size');
    return focusSummary();
  }

  busy.value = 'confirming';
  switchLocked.value = true;
  let result: CsvConfirmation;
  try {
    result = await api.confirmCsv(householdId, accountId.value, body);
  } catch (error) {
    if (!isCurrent()) return;
    handleFailure(error, body.rows);
    focusSummary();
    return;
  } finally {
    busy.value = null;
    if (!disposed) switchLocked.value = false;
  }
  if (isCurrent()) {
    confirmation.value = result;
    goTo('result');
    toast.success(t('csv.completed'));
  }
  // The user may already be viewing a balance when the response arrives.
  await refreshOperation('transaction');
}

function handleFailure(error: unknown, sent?: CsvSelection[]) {
  if (error instanceof ApiError) {
    if (error.code === 'household_not_found') {
      void initialize();
      return;
    }
    if (error.code === 'account_not_found') {
      accounts.value = accounts.value.filter(
        ({ id }) => id !== accountId.value,
      );
      accountId.value = '';
      clearErrors();
      step.value = 'source';
      message.value = t('csv.errors.account_not_found');
      return;
    }
    if (error.code === 'payload_too_large' || error.status === 413) {
      message.value = t('csv.errors.payload_too_large');
      return;
    }
    if (error.code === 'validation_error') {
      for (const issue of error.errors ?? []) {
        if (issue.location !== 'body') continue;
        const field = fieldsByPointer.get(issue.pointer);
        const key = `csv.errors.${issue.code}`;
        const reason = t(te(key) ? key : 'csv.errors.invalid_value');
        // Match a selection pointer, capturing its zero-based index and field.
        const pointer = /^#\/rows\/(\d+)\/(line|nature|effect)$/;
        const match = pointer.exec(issue.pointer);
        const row = match && sent?.[Number(match[1])];
        if (match && row) {
          const rowField = match[2] as CsvRowIssue['field'];
          rowIssues.value.push({
            line: row.line,
            field: rowField,
            rejectedValue: rowField === 'line' ? undefined : row[rowField],
            message: reason,
          });
        } else if (issue.pointer === '#/rows') {
          selectionError.value = reason;
        } else if (field) {
          fieldErrors.value[field] = reason;
        } else message.value = reason;
      }
      if (rowIssues.value.length || selectionError.value) {
        step.value = 'preview';
      } else if (invalidFields.value.length) {
        step.value = fieldErrors.value.fileName
          ? 'confirmation'
          : 'configuration';
      } else if (!message.value) {
        message.value = t('csv.errors.invalid_value');
      }
      return;
    }
  }
  message.value = t(sent ? 'csv.errors.uncertain' : 'csv.errors.preview');
  retry.value = true;
}

const fieldsByPointer = new Map<string, CsvField>([
  ['#/fileName', 'fileName'],
  ['#/format/delimiter', 'delimiter'],
  ['#/format/dateFormat', 'dateFormat'],
  ['#/format/decimalSeparator', 'decimalSeparator'],
  ['#/format/columns/bookingDate', 'bookingDate'],
  ['#/format/columns/label', 'label'],
  ['#/format/columns/amount', 'amount'],
]);
</script>

<style scoped>
.csv-import {
  @apply mx-auto grid w-full max-w-5xl grid-cols-1 gap-5 px-4 py-6 sm:px-6 lg:px-8 lg:py-8;
  overflow-wrap: anywhere;
}

h1 {
  @apply font-poppins text-2xl font-semibold sm:text-3xl;
}

h2 {
  @apply font-poppins text-xl font-semibold;
}

ol li {
  @apply rounded-control px-3 py-2 text-sm text-theme-text-secondary;
}

ol [aria-current] {
  @apply bg-theme-accent-primary/20 font-semibold text-theme-text-primary;
}

.csv-source {
  @apply grid grid-cols-1 items-start gap-4 md:grid-cols-2;
}

.csv-source :deep(.bh-form-field) {
  @apply min-w-0 grid-cols-1;
}

input {
  @apply min-h-11 w-full min-w-0 rounded-control border border-theme-text-muted;
  @apply file:mr-2 file:min-h-11 file:border-0 file:bg-theme-bg-elevated file:px-3 file:text-theme-text-primary;
}

.csv-errors {
  @apply grid justify-items-start rounded-control bg-theme-status-error/10 p-3 text-theme-status-error-strong;
}

.csv-errors a {
  @apply flex min-h-11 items-center underline;
}

.csv-import :deep(.bh-button) {
  @apply whitespace-normal;
}

.csv-import :is(header, .bh-surface) :deep(:focus-visible) {
  @apply rounded-control outline outline-2 outline-offset-2 outline-theme-accent-secondary-strong;
  @apply ring-0 ring-offset-0;
  scroll-margin-block: 1rem 6rem;
}
</style>
