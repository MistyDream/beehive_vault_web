<template>
  <span class="bh-currency-display" :class="[sizeClass, colorClass]">
    {{ formattedAmount }}
  </span>
</template>

<script setup lang="ts">
import type { DecimalString } from '~/types/http';

interface Props {
  amount: DecimalString;
  currency?: string;
  locale?: string;
  showSign?: boolean;
  compact?: boolean;
  minimumFractionDigits?: number | 'currency';
  maximumFractionDigits?: number;
  size?: 'sm' | 'md' | 'lg';
}

const props = withDefaults(defineProps<Props>(), {
  currency: 'EUR',
  locale: undefined,
  showSign: false,
  compact: false,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  size: 'md',
});

const { locale: currentLocale } = useI18n();

// Zero is normalized without changing non-zero decimals so Intl never emits
// "-0,00 €" and large values retain their exact base-10 representation.
// Matches positive or negative decimal zero, with no capture groups.
const isZero = computed(() => /^-?0+(?:\.0+)?$/.test(props.amount));
const amount = computed<DecimalString>(() =>
  isZero.value ? '0' : props.amount,
);

// Compose manually: locale-aware number + space + currency symbol (always
// suffix). Using style:'currency' directly places the symbol per locale which
// breaks visual consistency when switching languages (e.g. "€10.00" in en
// vs "10,00 €" in fr).
const formattedAmount = computed(() => {
  const activeLocale = props.locale ?? currentLocale.value;
  const currencyFormatter = new Intl.NumberFormat(activeLocale, {
    style: 'currency',
    currency: props.currency,
  });
  const minimumFractionDigits =
    props.minimumFractionDigits === 'currency'
      ? (currencyFormatter.resolvedOptions().minimumFractionDigits ?? 2)
      : props.minimumFractionDigits;
  const number = new Intl.NumberFormat(activeLocale, {
    minimumFractionDigits,
    maximumFractionDigits: Math.max(
      minimumFractionDigits,
      props.maximumFractionDigits,
    ),
    notation: props.compact ? 'compact' : 'standard',
  }).format(amount.value as Intl.StringNumericLiteral);

  const symbol =
    currencyFormatter.formatToParts(0).find((part) => part.type === 'currency')
      ?.value ?? props.currency;
  const signed = props.showSign && isPositive.value ? `+${number}` : number;
  return `${signed} ${symbol}`;
});

const isPositive = computed(
  () => !amount.value.startsWith('-') && !isZero.value,
);

const sizeClass = computed(() => `bh-currency-display--${props.size}`);

const colorClass = computed(() => {
  if (!props.showSign || isZero.value) return '';
  return isPositive.value
    ? 'bh-currency-display--positive'
    : 'bh-currency-display--negative';
});
</script>

<style lang="css" scoped>
.bh-currency-display {
  @apply min-w-0 max-w-full font-space tabular-nums;
  overflow-wrap: anywhere;
}

.bh-currency-display--sm {
  @apply text-xs;
}

.bh-currency-display--md {
  @apply text-sm;
}

.bh-currency-display--lg {
  @apply text-lg font-semibold;
}

.bh-currency-display--positive {
  @apply text-theme-status-success;
}

.bh-currency-display--negative {
  @apply text-theme-status-error;
}
</style>
