<template>
  <div class="report-picker" @keydown.esc="close">
    <div class="flex items-center justify-center">
      <BHIconButton
        :label="t('monthly_report.previous')"
        :disabled="month === '0001-01'"
        @click="shift(-1)"
      >
        <LucideChevronLeft :size="18" />
      </BHIconButton>
      <button
        ref="trigger"
        type="button"
        class="report-period"
        :aria-label="t('monthly_report.choose', { month: label })"
        :aria-expanded="expanded"
        :aria-controls="pickerId"
        @click="toggle"
      >
        <time :datetime="month" aria-live="polite">{{ label }}</time>
        <LucideChevronDown :size="16" aria-hidden="true" />
      </button>
      <BHIconButton
        :label="t('monthly_report.next')"
        :disabled="month >= current"
        @click="shift(1)"
      >
        <LucideChevronRight :size="18" />
      </BHIconButton>
    </div>

    <BHSurface v-show="expanded" :id="pickerId" class="grid gap-3 p-3">
      <label class="flex items-center justify-between gap-2">
        {{ t('monthly_report.year') }}
        <input
          ref="field"
          v-model.number="year"
          type="number"
          name="year"
          min="1"
          :max="maxYear"
          required
        />
      </label>
      <div class="grid grid-cols-3 gap-1">
        <BHButton
          v-for="option in options"
          :key="option.value"
          :value="option.value"
          :disabled="!validYear || option.value > current"
          :aria-pressed="option.value === month"
          :variant="option.value === month ? 'primary' : 'ghost'"
          @click="select(option.value)"
        >
          {{ option.label }}
        </BHButton>
      </div>
    </BHSurface>

    <BHButton
      v-if="month !== current"
      variant="ghost"
      class="report-current justify-self-center"
      @click="select(current)"
    >
      {{ t('monthly_report.current') }}
    </BHButton>
  </div>
</template>

<script setup lang="ts">
const props = defineProps<{ month: string; current: string }>();
const emit = defineEmits<{ select: [month: string] }>();
const { t, locale } = useI18n();
const pickerId = useId();
const expanded = ref(false);
const trigger = ref<HTMLButtonElement>();
const field = ref<HTMLInputElement>();
const year = ref(Number(props.month.slice(0, 4)));
const maxYear = computed(() => Number(props.current.slice(0, 4)));
const validYear = computed(
  () =>
    Number.isInteger(year.value) &&
    year.value > 0 &&
    year.value <= maxYear.value,
);
const start = computed(() => new Date(`${props.month}-01T00:00:00Z`));
const label = computed(() =>
  start.value.toLocaleDateString(locale.value, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }),
);
const options = computed(() => {
  const format = new Intl.DateTimeFormat(locale.value, {
    month: 'short',
    timeZone: 'UTC',
  });
  const prefix = String(year.value).padStart(4, '0');
  return Array.from({ length: 12 }, (_, index) => ({
    value: `${prefix}-${String(index + 1).padStart(2, '0')}`,
    label: format.format(new Date(Date.UTC(2000, index))),
  }));
});

async function toggle() {
  expanded.value = !expanded.value;
  if (expanded.value) {
    year.value = Number(props.month.slice(0, 4));
    await nextTick();
    field.value?.focus();
  }
}

function close() {
  if (!expanded.value) return;
  expanded.value = false;
  trigger.value?.focus();
}

function select(month: string) {
  close();
  emit('select', month);
}

function shift(offset: number) {
  const date = new Date(start.value);
  date.setUTCMonth(date.getUTCMonth() + offset);
  select(date.toISOString().slice(0, 7));
}
</script>

<style scoped>
.report-picker {
  @apply mx-auto grid w-full max-w-xs gap-1 sm:mx-0;
}

.report-period,
.report-picker input {
  @apply min-h-11 rounded-control border border-theme-text-muted bg-theme-bg-card px-2 text-sm;
  @apply focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent-primary-strong;
}

.report-period {
  @apply inline-flex items-center gap-2 font-semibold hover:bg-theme-bg-elevated;
}

.report-picker input {
  @apply w-28 tabular-nums;
}
</style>
