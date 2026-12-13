<template>
  <div class="monthly-report">
    <header class="flex flex-wrap items-start justify-between gap-4">
      <h1 ref="title" tabindex="-1">
        {{ t('monthly_report.title') }}
      </h1>
      <ReportMonthPicker
        v-if="available"
        :month="month"
        :current="current"
        @select="openMonth"
      />
    </header>

    <BHSurface v-if="!available" class="report-message">
      <p>{{ t('monthly_report.unavailable') }}</p>
      <BHButton
        class="report-current"
        :to="localePath(`/monthly-report/${current}`)"
      >
        {{ t('monthly_report.current') }}
      </BHButton>
    </BHSurface>
    <MonthlyReportContent
      v-else
      :key="month"
      :household-id="household.id"
      :month="month"
    />
  </div>
</template>

<script setup lang="ts">
const { t } = useI18n();
useHead({ title: () => t('monthly_report.title') });
const localePath = useLocalePath();
const route = useRoute();
const household = useActiveHousehold().activeHousehold.value;
if (!household) {
  throw createError({
    statusCode: 500,
    statusMessage: 'Active household is required',
  });
}

const title = ref<HTMLElement>();
onMounted(() => title.value?.focus({ preventScroll: true }));

const now = useNow({ interval: 30000 });
const current = computed(() =>
  getMonthInTimeZone(household.timezone, now.value),
);
const month = computed(() => String(route.params.month));
const available = computed(() => {
  // Matches a four-digit year and a month from 01 through 12, without captures.
  const calendarMonth = /^(?!0000)\d{4}-(?:0[1-9]|1[0-2])$/;
  return calendarMonth.test(month.value) && month.value <= current.value;
});

function openMonth(value: string) {
  return navigateTo(localePath(`/monthly-report/${value}`));
}
</script>

<style scoped>
.monthly-report {
  @apply mx-auto grid w-full max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8;
}

.monthly-report h1 {
  @apply font-poppins text-2xl font-semibold sm:text-3xl;
}

.report-message {
  @apply grid justify-items-center gap-4 p-6 text-center;
}
</style>
