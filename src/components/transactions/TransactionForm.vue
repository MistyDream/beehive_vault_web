<template>
  <form ref="form" class="transaction-form" novalidate @submit.prevent="submit">
    <div
      v-if="failure || invalidFields.length > 1"
      ref="summary"
      role="alert"
      tabindex="-1"
      class="transaction-form__error"
    >
      <p>{{ failure || t('transactions.form.error.summary') }}</p>
      <a
        v-for="field in invalidFields"
        :key="field"
        :href="`#transaction-${field}`"
        @click.prevent="focusField(field)"
      >
        {{ errors[field] }}
      </a>
    </div>
    <p v-if="imported" class="text-sm text-theme-text-secondary">
      {{ t('transactions.form.imported') }}
    </p>
    <fieldset :disabled="saving" class="grid min-w-0 gap-5">
      <fieldset class="min-w-0">
        <legend>{{ t('transactions.form.nature') }}</legend>
        <div class="grid grid-cols-2 gap-2">
          <label v-for="kind in natures" :key="kind">
            <input
              :id="kind === 'expense' ? 'transaction-nature' : undefined"
              v-model="nature"
              type="radio"
              name="nature"
              :value="kind"
              :aria-invalid="!!errors.nature || undefined"
              :aria-describedby="errors.nature ? 'nature-error' : undefined"
              @change="changeNature"
            />
            {{ t(`transactions.natures.${kind}`) }}
          </label>
        </div>
        <p v-if="errors.nature" id="nature-error" role="alert">
          {{ errors.nature }}
        </p>
      </fieldset>
      <fieldset class="min-w-0" aria-describedby="effect-hint">
        <legend>{{ t('transactions.form.effect') }}</legend>
        <div class="grid gap-2 sm:grid-cols-2">
          <label v-for="choice in effects" :key="choice">
            <input
              :id="choice === firstEffect ? 'transaction-effect' : undefined"
              v-model="effect"
              type="radio"
              name="effect"
              :value="choice"
              :disabled="imported && choice !== firstEffect"
              :aria-invalid="!!errors.effect || undefined"
              :aria-describedby="errors.effect ? 'effect-error' : undefined"
              required
              @change="errors.effect = ''"
            />
            {{ t(`transactions.form.${nature}.${choice}`) }}
          </label>
        </div>
        <p
          id="effect-hint"
          class="mt-2 text-sm text-theme-text-secondary"
          role="status"
        >
          {{
            effect
              ? t(`transactions.form.${nature}.${effect}_hint`)
              : t('transactions.form.choose_effect')
          }}
        </p>
        <p v-if="errors.effect" id="effect-error" role="alert">
          {{ errors.effect }}
        </p>
      </fieldset>
      <div class="transaction-form__fields">
        <BHSelect
          id="transaction-accountId"
          v-model="accountId"
          name="accountId"
          :label="t('transactions.account')"
          :options="accountOptions"
          :placeholder="t('common.select_placeholder')"
          :disabled="imported"
          :error="errors.accountId"
          required
        />
        <TransactionAmountInput
          v-model="amount"
          :currency="household.baseCurrency"
          :readonly="imported"
          :error="errors.amount"
        />
        <BHDateInput
          id="transaction-bookingDate"
          v-model="bookingDate"
          :label="t('transactions.detail.date')"
          :disabled="imported"
          :error="errors.bookingDate"
        />
        <BHTextInput
          id="transaction-label"
          v-model="label"
          name="label"
          :label="t('transactions.detail.label')"
          :readonly="imported"
          :error="errors.label"
          required
        />
      </div>
      <BHSelect
        id="transaction-categoryId"
        v-model="categoryId"
        name="categoryId"
        :label="t('transactions.form.category')"
        :options="categoryOptions"
        :placeholder="t('transactions.uncategorized')"
        :error="errors.categoryId"
      />
      <BHTextarea
        id="transaction-note"
        v-model="note"
        :label="t('transactions.form.note')"
        :error="errors.note"
      />
      <div class="flex flex-col gap-3 sm:flex-row sm:justify-end">
        <BHButton variant="secondary" @click="emit('cancel')">
          {{ t('common.cancel') }}
        </BHButton>
        <BHButton type="submit" :loading="saving">
          {{ submitLabel }}
        </BHButton>
      </div>
    </fieldset>
  </form>
</template>

<script setup lang="ts">
import type { Account, AccountId } from '~/types/account';
import { ApiError } from '~/types/api';
import type { Category } from '~/types/category';
import type { Household } from '~/types/household';
import type {
  CreateTransactionRequest,
  RegularTransactionNature,
  TransactionEffect,
  TransactionOperation,
  UpdateTransactionRequest,
} from '~/types/transaction';

const props = defineProps<{
  household: Household;
  accounts: Account[];
  categories: Category[];
  transaction?: TransactionOperation;
  initialAccountId?: AccountId;
}>();
const emit = defineEmits<{
  saved: [transaction: TransactionOperation];
  cancel: [];
}>();
const saving = defineModel<boolean>('saving', { required: true });
const { t } = useI18n();
const api = useTransactionApi();
const listReturn = useTransactionListReturn();
const original = props.transaction;
const imported = original?.origin === 'import';
const natures: RegularTransactionNature[] = ['expense', 'income'];
const effects: TransactionEffect[] = ['standard', 'reversal'];
const nature = ref<RegularTransactionNature>(original?.nature ?? 'expense');
const firstEffect = computed<TransactionEffect>(() => {
  if (!imported) return 'standard';
  if (nature.value === original.nature) return original.effect;
  // Switching nature swaps the movement labels that preserve bank direction.
  return original.effect === 'standard' ? 'reversal' : 'standard';
});
const effect = ref<TransactionEffect | undefined>(
  original?.effect ?? 'standard',
);
const accountId = ref(
  original?.account.id ??
    props.accounts.find(({ id }) => id === props.initialAccountId)?.id ??
    '',
);
const amount = ref(original?.amount ?? '');
const bookingDate = ref(
  original?.bookingDate ?? getDateInTimeZone(props.household.timezone),
);
const label = ref(original?.label ?? '');
const categoryId = ref(original?.category?.id ?? '');
const note = ref(original?.note ?? '');

const accountOptions = computed(() => {
  const options = props.accounts.map(({ id, name }) => ({
    value: id,
    label: name,
  }));
  if (original?.account.archived) {
    options.push({ value: original.account.id, label: original.account.name });
  }
  return options;
});

const categoryOptions = computed(() => {
  const options = props.categories
    .filter(({ kind }) => kind === nature.value)
    .map(({ id, name }) => ({ value: id, label: name }));
  const current = original?.category;
  if (current?.archived && current.kind === nature.value) {
    options.push({ value: current.id, label: current.name });
  }
  return options;
});

const submitLabel = computed(() => {
  if (saving.value) return t('transactions.form.saving');
  return original
    ? t('transactions.form.save')
    : t(`transactions.form.${nature.value}.create`);
});

function changeNature() {
  effect.value = undefined;
  categoryId.value = '';
  errors.nature = '';
  errors.effect = '';
  errors.categoryId = '';
}

const form = ref<HTMLFormElement | null>(null);
const summary = ref<HTMLElement>();
const failure = ref('');
const errors = reactive({
  nature: '',
  effect: '',
  accountId: '',
  amount: '',
  bookingDate: '',
  label: '',
  categoryId: '',
  note: '',
});
type Field = keyof typeof errors;
const fields = Object.keys(errors) as Field[];
const invalidFields = computed(() => fields.filter((field) => errors[field]));
const codes: Record<Field, string[]> = {
  nature: ['transfer_endpoint_required'],
  effect: [],
  accountId: ['invalid_account'],
  amount: ['invalid_amount'],
  bookingDate: ['date_in_future'],
  label: ['invalid_length'],
  categoryId: ['invalid_category', 'category_kind_mismatch'],
  note: ['invalid_length'],
};
const { applyApiFieldErrors, clearFieldErrors, focusFirstInvalidField } =
  useApiFormErrors(
    errors,
    fields.map((field) => ({
      field,
      pointer: `#/${field}`,
      codes: ['invalid_value', 'missing_field', ...codes[field]],
      translationKey: `transactions.form.error.${field}`,
    })),
    form,
  );

function focusField(field: Field) {
  form.value?.querySelector<HTMLElement>(`#transaction-${field}`)?.focus();
}

async function focusErrors() {
  await nextTick();
  if (summary.value) summary.value.focus();
  else if (errors.effect) focusField('effect');
  else await focusFirstInvalidField();
}

function changes(
  input: CreateTransactionRequest,
  current: TransactionOperation,
) {
  const patch: UpdateTransactionRequest = {};
  if (!imported) {
    if (input.accountId !== current.account.id) {
      patch.accountId = input.accountId;
    }
    if (input.bookingDate !== current.bookingDate) {
      patch.bookingDate = input.bookingDate;
    }
    if (input.label !== current.label) patch.label = input.label;
    if (input.amount !== current.amount) patch.amount = input.amount;
    if (input.effect !== current.effect) patch.effect = input.effect;
  }
  if (input.nature !== current.nature) patch.nature = input.nature;
  if (input.categoryId !== (current.category?.id ?? null)) {
    patch.categoryId = input.categoryId;
  }
  if (input.note !== current.note) patch.note = input.note;
  return patch;
}

async function submit() {
  if (saving.value) return;
  clearFieldErrors();
  failure.value = '';
  const decimal = amount.value.trim().replace(',', '.');
  // Matches up to 16 integer and four fractional digits, excluding zero. No captures.
  if (!/^(?!0+(?:\.0+)?$)0*\d{1,16}(?:\.\d{1,4})?$/.test(decimal)) {
    errors.amount = t('transactions.form.error.amount');
  }
  if (!accountId.value) {
    errors.accountId = t('transactions.form.error.accountId');
  }
  if (
    !bookingDate.value ||
    bookingDate.value > getDateInTimeZone(props.household.timezone)
  ) {
    errors.bookingDate = t('transactions.form.error.bookingDate');
  }
  if (!label.value.trim()) errors.label = t('transactions.form.error.label');
  if (!effect.value) errors.effect = t('transactions.form.error.effect');
  if (!effect.value || invalidFields.value.length) return focusErrors();

  const input: CreateTransactionRequest = {
    nature: nature.value,
    effect: effect.value,
    accountId: accountId.value,
    amount: decimal,
    bookingDate: bookingDate.value,
    label: label.value.trim(),
    categoryId: categoryId.value || null,
    note: note.value.trim() || null,
  };
  saving.value = true;
  const householdId = props.household.id;
  try {
    const saved = original
      ? await api.update(householdId, original.id, changes(input, original))
      : await api.create(householdId, input);
    listReturn.invalidate(householdId);
    // The user may already have returned to the detail or list during the write.
    await refreshNuxtData([
      `transaction-detail:${householdId}:transaction:${saved.id}`,
      `transaction-list:${householdId}`,
    ]);
    emit('saved', saved);
  } catch (cause) {
    if (cause instanceof ApiError && cause.code === 'transaction_not_found') {
      failure.value = t('transactions.detail.not_found');
    } else if (!applyApiFieldErrors(cause)) {
      failure.value = t('transactions.form.error.save');
    }
    saving.value = false;
    await focusErrors();
  }
}
</script>

<style lang="css" scoped>
.transaction-form {
  @apply grid grid-cols-1 gap-4;
}

.transaction-form legend {
  @apply mb-2 text-sm font-medium;
}

.transaction-form label {
  @apply flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-theme-border-primary px-3 py-2 text-sm;
}

.transaction-form label:has(:checked) {
  @apply border-theme-accent-primary bg-theme-accent-primary/10;
}

.transaction-form label:has(:focus-visible) {
  @apply ring-2 ring-theme-accent-primary;
}

.transaction-form input[type='radio'] {
  @apply h-4 w-4 shrink-0 accent-theme-accent-primary;
}

.transaction-form__fields {
  @apply grid grid-cols-1 items-start gap-5 sm:grid-cols-2;
}

.transaction-form :deep(.bh-form-field),
.transaction-form :deep(.bh-date-input) {
  @apply min-w-0 grid-cols-1;
}

.transaction-form :deep(input[type='date']) {
  @apply min-h-11 min-w-0 w-full;
}

.transaction-form :deep(input[name='amount']) {
  @apply tabular-nums;
}

.transaction-form :deep(.bh-button) {
  @apply whitespace-normal;
}

.transaction-form [role='alert'] {
  @apply mt-2 text-sm text-theme-status-error-strong;
}

.transaction-form__error a {
  @apply flex min-h-11 items-center underline focus-visible:ring-2 focus-visible:ring-theme-accent-primary;
}
</style>
