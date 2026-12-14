<template>
  <BHSurface class="history-content">
    <section
      v-if="current"
      :aria-labelledby="heading"
      data-testid="history-selection"
      :data-date="current.date"
    >
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 :id="heading">{{ t('history.selection') }}</h2>
        <div class="flex w-full items-center justify-between gap-2 sm:w-auto">
          <BHIconButton
            variant="secondary"
            :label="t('history.previous')"
            :disabled="selected === 0"
            @click="selected--"
          >
            <LucideArrowLeft :size="18" />
          </BHIconButton>
          <time :datetime="current.date" class="text-center font-semibold">
            {{ formatCalendarDate(current.date) }}
          </time>
          <BHIconButton
            variant="secondary"
            :label="t('history.next')"
            :disabled="selected === report.points.length - 1"
            @click="selected++"
          >
            <LucideArrowRight :size="18" />
          </BHIconButton>
        </div>
      </div>
      <div aria-live="polite" aria-atomic="true">
        <span class="sr-only">{{ formatCalendarDate(current.date) }}</span>
        <dl class="metrics">
          <div v-for="field in metrics" :key="field">
            <dt>{{ labels[field] }}</dt>
            <dd>
              <HistoryAmount
                :data-amount="field"
                :amount="current[field]"
                :currency="currency"
              />
            </dd>
          </div>
        </dl>
        <p v-if="current.missingAccountCount" class="mb-3 text-sm">
          {{ t('history.missing', current.missingAccountCount) }}
        </p>
      </div>
    </section>

    <figure v-if="current">
      <figcaption class="mb-2 text-sm text-theme-text-secondary">
        {{ labels.netWorth }} ({{ currency }})
      </figcaption>
      <LazyBHLineChart
        v-if="hasValues"
        :labels="axisLabels"
        :values="coordinates"
        :selected="selected"
        @select="selected = $event"
      >
        <template #tooltip>
          {{ formatCalendarDate(current.date) }}
          <HistoryAmount :amount="current.netWorth" :currency="currency" />
        </template>
      </LazyBHLineChart>
      <input
        v-model.number="selected"
        type="range"
        min="0"
        :max="report.points.length - 1"
        :aria-label="t('history.cursor')"
        :aria-valuetext="formatCalendarDate(current.date)"
      />
    </figure>

    <p
      v-if="!report.complete"
      class="rounded-control bg-theme-bg-elevated p-3 text-sm"
      data-testid="history-incomplete"
      role="status"
    >
      {{ t(hasValues ? 'history.incomplete' : 'history.unknown') }}
    </p>

    <h2 :id="details" class="history-details">{{ t('history.details') }}</h2>
    <table :aria-labelledby="details">
      <thead>
        <tr>
          <th scope="col">{{ t('history.date') }}</th>
          <th v-for="field in columns" :key="field" scope="col">
            {{ labels[field] }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="(point, index) in report.points"
          :key="point.date"
          :data-date="point.date"
          :aria-current="index === selected ? 'date' : undefined"
        >
          <th scope="row">
            <time :datetime="point.date">
              {{ formatCalendarDate(point.date) }}
            </time>
            <small v-if="point.missingAccountCount">
              {{ t('history.missing', point.missingAccountCount) }}
            </small>
          </th>
          <td v-for="field in columns" :key="field">
            <span class="sm:hidden" aria-hidden="true">
              {{ labels[field] }}
            </span>
            <HistoryAmount
              :data-amount="field"
              :amount="point[field]"
              :currency="currency"
            />
          </td>
        </tr>
      </tbody>
    </table>
  </BHSurface>
</template>

<script setup lang="ts">
import type { NetWorthHistory } from '~/types/report';

const props = defineProps<{ report: NetWorthHistory }>();
const currency = computed(() => props.report.currency);
const { t, locale } = useI18n();
const { formatCalendarDate } = useLocaleFormatters();
const heading = useId();
const details = useId();
const metrics = ['netWorth', 'assets', 'liabilities'] as const;
const columns = ['assets', 'liabilities', 'netWorth'] as const;
const labels = computed(() => ({
  netWorth: t('overview.net_worth.net'),
  assets: t('overview.net_worth.assets'),
  liabilities: t('overview.net_worth.liabilities'),
}));
const selected = ref(props.report.points.length - 1);
const current = computed(() => props.report.points[selected.value]);
const coordinates = computed(() =>
  lineCoordinates(props.report.points.map(({ netWorth }) => netWorth)),
);
const hasValues = computed(() =>
  coordinates.value.some((value) => value !== null),
);
const axisLabels = computed(() => {
  const monthly = props.report.granularity === 'month';
  const format = new Intl.DateTimeFormat(locale.value, {
    timeZone: 'UTC',
    ...(monthly ? { month: 'short' } : { day: 'numeric' }),
  });
  return props.report.points.map(({ date }) => format.format(new Date(date)));
});
</script>

<style scoped>
.history-content {
  @apply min-w-0 p-4 sm:p-6;
}

h2 {
  @apply text-left font-poppins text-lg font-semibold;
}

.metrics {
  @apply my-5 grid grid-cols-2 gap-3 sm:grid-cols-3;
}

.metrics div:first-child {
  @apply col-span-2 sm:col-span-1;
}

.metrics div + div {
  @apply sm:border-l sm:border-theme-border-primary sm:pl-4;
}

dt,
small {
  @apply block text-sm font-normal text-theme-text-secondary;
}

.metrics dd :deep(.bh-currency-display) {
  @apply text-base font-semibold sm:text-xl;
}

.metrics div:first-child dd :deep(.bh-currency-display) {
  @apply text-2xl sm:text-3xl;
}

input {
  @apply block h-11 w-full cursor-pointer rounded-control accent-theme-accent-secondary-strong;
  @apply focus-visible:ring-2 focus-visible:ring-theme-accent-primary-strong;
}

table {
  @apply w-full table-fixed text-right text-sm;
}

.history-details {
  @apply mt-5 border-t border-theme-border-primary py-4;
}

th,
td {
  @apply px-2 py-3;
}

th {
  @apply font-medium;
}

th:first-child {
  @apply text-left;
}

tbody tr {
  @apply border-t border-theme-border-primary;
}

tr[aria-current] {
  @apply bg-theme-accent-primary/20;
}

tr[aria-current] time {
  @apply underline underline-offset-4;
}

td:last-child {
  @apply font-semibold;
}

@media (max-width: 639px) {
  thead {
    @apply sr-only;
  }

  tbody,
  tr,
  th {
    @apply block;
  }

  tr {
    @apply pb-2;
  }

  td {
    @apply flex flex-wrap justify-between gap-1 py-1;
  }
}
</style>
