<template>
  <div class="history-page">
    <header>
      <NuxtLink
        class="history-back"
        :to="localePath({ path: '/', hash: '#net-worth-history' })"
      >
        <LucideArrowLeft :size="18" aria-hidden="true" />
        {{ t('overview.title') }}
      </NuxtLink>
      <h1 ref="title" tabindex="-1">
        {{ t('history.title') }}
      </h1>
      <p class="mt-2 text-sm text-theme-text-secondary">
        {{ activeHousehold?.name }} · {{ t('history.description') }}
      </p>
    </header>

    <div class="flex flex-wrap items-center justify-between gap-3">
      <div role="group" :aria-label="t('history.period')" class="flex gap-2">
        <BHButton
          v-for="step in steps"
          :key="step"
          :aria-pressed="step === period"
          :variant="step === period ? 'primary' : 'secondary'"
          @click="period = step"
        >
          {{ t(`history.${step}`) }}
        </BHButton>
      </div>
      <p v-if="report" class="text-sm text-theme-text-secondary">
        {{ formatCalendarDate(report.dateFrom) }} –
        {{ formatCalendarDate(report.dateTo) }} ·
        {{ t(`history.step.${report.granularity}`) }} · {{ report.timezone }}
      </p>
    </div>

    <BHSurface v-if="errorKey" class="history-message" role="alert">
      <p>{{ t(errorKey) }}</p>
      <BHButton @click="attempt++">{{ t('common.retry') }}</BHButton>
    </BHSurface>
    <BHSurface
      v-else-if="!report"
      data-testid="wealth-loading"
      role="status"
      class="history-message"
    >
      {{ t('history.loading') }}
      <div
        aria-hidden="true"
        class="h-44 w-full rounded-control bg-theme-bg-elevated motion-safe:animate-pulse"
      />
    </BHSurface>
    <BHSurface
      v-else-if="!report.points.length"
      class="history-message"
      role="status"
    >
      {{ t('history.empty') }}
    </BHSurface>
    <NetWorthHistoryContent v-else :report="report" />
  </div>
</template>

<script setup lang="ts">
import { ApiError } from '~/types/api';
import type { NetWorthHistory, NetWorthHistoryQuery } from '~/types/report';

const { t } = useI18n();
useHead({ title: () => t('history.title') });
const localePath = useLocalePath();
const { formatCalendarDate } = useLocaleFormatters();
const { activeHousehold } = useActiveHousehold();
const api = useReportApi();
const steps = ['day', 'month'] as const;
const period = ref<NetWorthHistoryQuery['granularity']>('month');
const report = shallowRef<NetWorthHistory>();
const errorKey = ref('');
const attempt = ref(0);
const title = ref<HTMLElement>();
onMounted(() => title.value?.focus({ preventScroll: true }));

function historyQuery(timezone: string): NetWorthHistoryQuery {
  const dateTo = getDateInTimeZone(timezone);
  // Use UTC for arithmetic on the household's civil date across DST changes.
  const start = new Date(dateTo);
  if (period.value === 'month') {
    start.setUTCMonth(start.getUTCMonth() - 5, 1);
  } else {
    start.setUTCDate(start.getUTCDate() - 6);
  }
  return {
    dateFrom: start.toISOString().slice(0, 10),
    dateTo,
    granularity: period.value,
  };
}

function problemKey(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'validation_error') return 'history.invalid_period';
    if (error.code === 'household_not_found') return 'history.no_household';
  }
  return 'history.error';
}

watch(
  [activeHousehold, period, attempt],
  async ([household, , retry], previous, onCleanup) => {
    report.value = undefined;
    errorKey.value = '';
    if (!household) return;

    const controller = new AbortController();
    const { signal } = controller;
    onCleanup(() => controller.abort());
    try {
      const result = await api.getNetWorthHistory(
        household.id,
        historyQuery(household.timezone),
        signal,
      );
      if (!signal.aborted) report.value = result;
    } catch (error) {
      if (!signal.aborted) errorKey.value = problemKey(error);
    }

    if (retry && retry !== previous[2]) {
      await nextTick();
      if (!signal.aborted && document.activeElement === document.body) {
        title.value?.focus();
      }
    }
  },
  { immediate: true },
);
</script>

<style scoped>
.history-page {
  @apply mx-auto grid w-full max-w-6xl grid-cols-1 gap-5 px-4 py-4 sm:px-6 lg:px-8;
  overflow-wrap: anywhere;
}

.history-back {
  @apply mb-4 inline-flex min-h-11 items-center gap-2 rounded-control text-sm font-semibold text-theme-accent-secondary-strong;
  @apply focus-visible:ring-2 focus-visible:ring-theme-accent-primary-strong;
}

h1 {
  @apply font-poppins text-2xl font-semibold sm:text-3xl;
}

.history-message {
  @apply grid justify-items-center gap-4 p-6 text-center;
}
</style>
