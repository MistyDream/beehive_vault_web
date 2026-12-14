<template>
  <NuxtLink :to="to" class="transaction-row">
    <span class="transaction-row__icon" aria-hidden="true">
      <LucideArrowLeftRight v-if="isTransfer" :size="18" />
      <LucideTag v-else :size="18" />
    </span>
    <span class="transaction-row__description">
      <strong>{{
        operation.operationType === 'transfer'
          ? operation.source.label
          : operation.label
      }}</strong>
      <span>{{ t(`transactions.natures.${nature}`) }} · {{ context }}</span>
    </span>
    <BHCurrencyDisplay
      class="transaction-row__amount"
      :amount="
        operation.operationType === 'transfer'
          ? operation.amount
          : operation.economicAmount
      "
      :currency="currency"
      :show-sign="!isTransfer"
      :maximum-fraction-digits="4"
    />
    <LucideChevronRight
      class="transaction-row__arrow"
      :size="16"
      aria-hidden="true"
    />
  </NuxtLink>
</template>

<script setup lang="ts">
import type { CurrencyCode } from '~/types/household';
import type { Operation } from '~/types/operation';

const props = defineProps<{
  operation: Operation;
  currency: CurrencyCode;
  to: string;
}>();
const { t } = useI18n();

const isTransfer = computed(() => props.operation.operationType === 'transfer');
const nature = computed(() =>
  props.operation.operationType === 'transfer'
    ? 'transfer'
    : props.operation.nature,
);
const context = computed(() => {
  const { operation } = props;
  if (operation.operationType === 'transfer') {
    return t('transactions.transfer_accounts', {
      source: operation.source.account.name,
      destination: operation.destination.account.name,
    });
  }
  return `${operation.category?.name ?? t('transactions.uncategorized')} · ${operation.account.name}`;
});
</script>

<style lang="css" scoped>
.transaction-row {
  @apply grid min-h-11 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 px-3 py-3;
  @apply text-theme-text-primary no-underline hover:bg-theme-bg-elevated;
  @apply focus-visible:relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-theme-accent-primary-strong;
  @apply sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:px-4;
}

.transaction-row__icon {
  @apply flex h-9 w-9 items-center justify-center self-start rounded-control bg-theme-bg-elevated text-theme-text-secondary;
}

.transaction-row__description {
  @apply grid min-w-0 grid-cols-1 gap-1 text-sm;
  overflow-wrap: anywhere;
}

.transaction-row__description > span {
  @apply text-theme-text-secondary;
}

.transaction-row__amount {
  @apply col-start-2 justify-self-start font-semibold sm:col-start-auto sm:justify-self-end;
}

.transaction-row__arrow {
  @apply hidden text-theme-text-secondary sm:block;
}
</style>
