<template>
  <BHTextInput
    id="transaction-amount"
    name="amount"
    inputmode="decimal"
    autocomplete="off"
    :model-value="display"
    :label="t('transactions.form.amount', { currency })"
    :help="
      t(
        transfer
          ? 'transactions.form.transfer.help'
          : 'transactions.form.amount_help',
      )
    "
    :error="error"
    :readonly="readonly"
    required
    @update:model-value="amount = $event"
    @focus="editing = true"
    @blur="editing = false"
  />
</template>

<script setup lang="ts">
import type { CurrencyCode } from '~/types/household';

defineProps<{
  currency: CurrencyCode;
  error: string;
  readonly: boolean;
  transfer?: boolean;
}>();
const amount = defineModel<string>({ required: true });
const editing = ref(false);
const { locale, t } = useI18n();

const display = computed(() => {
  const decimal = amount.value.trim().replace(',', '.');
  // Matches unsigned decimal text with up to four fractional digits, no captures.
  if (editing.value || !/^\d+(?:\.\d{1,4})?$/.test(decimal)) {
    return amount.value;
  }
  const digits = decimal.split('.')[1]?.length ?? 0;
  return new Intl.NumberFormat(locale.value, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(decimal as Intl.StringNumericLiteral);
});
</script>
