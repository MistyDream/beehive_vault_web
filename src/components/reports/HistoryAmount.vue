<template>
  <span v-if="amount === null" class="text-theme-text-secondary">
    {{ t('history.unavailable') }}
  </span>
  <BHCurrencyDisplay
    v-else
    :amount="amount"
    :currency="currency"
    minimum-fraction-digits="currency"
    :maximum-fraction-digits="4"
  />
</template>

<script setup lang="ts">
import type { DecimalString } from '~/types/http';

defineProps<{ amount: DecimalString | null; currency: string }>();
const { t } = useI18n();
</script>
