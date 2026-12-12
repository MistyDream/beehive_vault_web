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
        v-if="message || invalidFields.length"
        ref="summary"
        role="alert"
        tabindex="-1"
        class="csv-errors"
      >
        <p>{{ message || t('transactions.form.error.summary') }}</p>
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
        <CsvPreviewRows
          v-if="step === 'preview' && preview"
          :rows="preview.rows"
          :currency="preview.currency"
        />

        <div class="flex flex-col gap-3 sm:flex-row sm:justify-end">
          <BHButton
            v-if="step !== 'source'"
            class="csv-back"
            variant="secondary"
            :disabled="!!busy"
            @click="goTo(step === 'preview' ? 'configuration' : 'source')"
          >
            {{ t(step === 'preview' ? 'csv.correct' : 'csv.back') }}
          </BHButton>
          <BHButton
            v-if="step !== 'preview'"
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
  CsvColumn,
  CsvErrors,
  CsvField,
  CsvFormat,
  CsvPreview,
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

const steps = ['source', 'configuration', 'preview'] as const;
type Step = (typeof steps)[number];
const step = ref<Step>('source');
const title = ref<HTMLElement>();
const heading = ref<HTMLElement>();
const form = ref<HTMLFormElement>();
const summary = ref<HTMLElement>();
const busy = ref<'loading' | 'reading' | 'analyzing' | null>('loading');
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
const retry = ref(false);
const action = computed(() => {
  if (busy.value) return `csv.${busy.value}`;
  if (step.value === 'source') return 'csv.configure';
  return retry.value ? 'common.retry' : 'csv.preview';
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
  if (busy.value === 'analyzing') switchLocked.value = false;
});
useEventListener('beforeunload', (event) => {
  if (csv.value) event.preventDefault();
});

function resetColumns() {
  format.value.columns = { bookingDate: '', label: '', amount: '' };
}

watch(() => format.value.delimiter, resetColumns);
watch(
  accountId,
  () => {
    preview.value = undefined;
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
    preview.value = undefined;
    message.value = '';
    retry.value = false;
    for (const field of Object.keys(next) as (keyof typeof next)[]) {
      if (next[field] !== previous[field]) fieldErrors.value[field] = undefined;
    }
  },
  { flush: 'sync' },
);

function clearErrors() {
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

function focusField(field: CsvField) {
  form.value?.querySelector<HTMLElement>(`#csv-${field}`)?.focus();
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
  if (busy.value || !isCurrent() || step.value === 'preview') return;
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

function handleFailure(error: unknown) {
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
    if (error.code === 'payload_too_large') {
      message.value = t('csv.errors.payload_too_large');
      return;
    }
    if (error.code === 'validation_error') {
      for (const issue of error.errors ?? []) {
        if (issue.location !== 'body') continue;
        const field = fieldsByPointer.get(issue.pointer);
        const key = `csv.errors.${issue.code}`;
        const reason = t(te(key) ? key : 'csv.errors.invalid_value');
        if (field) fieldErrors.value[field] = reason;
        else message.value = reason;
      }
      if (!message.value && !invalidFields.value.length) {
        message.value = t('csv.errors.invalid_value');
      }
      return;
    }
  }
  message.value = t('csv.errors.preview');
  retry.value = true;
}

const fieldsByPointer = new Map<string, CsvField>([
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
  @apply min-h-11 w-full min-w-0 rounded-control border border-theme-border-primary;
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
