<template>
  <div class="institution-report">
    <header>
      <NuxtLink
        :to="localePath({ path: '/', hash: '#by-institution' })"
        class="overview-link"
      >
        <LucideArrowLeft :size="18" aria-hidden="true" />
        {{ t('overview.title') }}
      </NuxtLink>
      <h1 ref="title" tabindex="-1">{{ t('institution_report.title') }}</h1>
      <p class="mt-2 text-theme-text-secondary">
        {{ activeHousehold?.name }} · {{ t('institution_report.description') }}
      </p>
    </header>

    <BHSurface v-if="errorKey" class="message" role="alert">
      <h2>{{ t(errorKey) }}</h2>
      <p>{{ t('overview.load_error_description') }}</p>
      <BHButton @click="retry">{{ t('common.retry') }}</BHButton>
    </BHSurface>
    <div v-else-if="!data" role="status" data-testid="wealth-loading">
      <span class="sr-only">{{ t('institution_report.loading') }}</span>
      <div class="grid gap-4 motion-safe:animate-pulse" aria-hidden="true">
        <BHSurface v-for="index in 3" :key="index" class="h-40" />
      </div>
    </div>
    <BHSurface
      v-else-if="!data.report.groups.length"
      class="message"
      role="status"
    >
      <h2>{{ t('institution_report.empty') }}</h2>
      <p>{{ t('institution_report.empty_description') }}</p>
      <BHButton :to="localePath('/accounts')">
        {{ t('overview.composition.view_all') }}
      </BHButton>
    </BHSurface>
    <InstitutionBreakdown
      v-else
      :key="data.householdId"
      :household-id="data.householdId"
      :previous="previous"
      :report="data.report"
      :institutions="data.institutions"
      :title="title"
    />
  </div>
</template>

<script setup lang="ts">
import type { HistoryState } from 'vue-router';
import { ApiError } from '~/types/api';
import type { HouseholdId } from '~/types/household';
import type { Institution } from '~/types/institution';
import type { NetWorthByInstitution } from '~/types/report';

definePageMeta({
  // Nuxt's post-transition scroll would overwrite the refetched account's position.
  scrollToTop: () => !useRouter().options.history.state.wealthReturn,
});

const { t } = useI18n();
useHead({ title: () => t('institution_report.title') });
const localePath = useLocalePath();
const { activeHousehold } = useActiveHousehold();
const reports = useReportApi();
const catalog = useInstitutionApi();
const history = useRouter().options.history;
const previous = shallowRef<HistoryState>();
const title = ref<HTMLElement>();
const attempt = ref(0);
const errorKey = ref('');
const data = shallowRef<{
  householdId: HouseholdId;
  report: NetWorthByInstitution;
  institutions: Institution[];
}>();

onMounted(() => {
  title.value?.focus({ preventScroll: !history.state.wealthReturn });
  attempt.value++;
});

function readReturnContext(householdId: HouseholdId | undefined) {
  const saved = history.state.wealthReturn;
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return;
  if (householdId && saved.householdId === householdId) return saved;

  history.replace(history.location, { ...history.state, wealthReturn: null });
}

function retry() {
  title.value?.focus();
  attempt.value++;
}

watch(
  [() => activeHousehold.value?.id, attempt],
  async ([householdId], _, onCleanup) => {
    previous.value = readReturnContext(householdId);
    data.value = undefined;
    errorKey.value = '';
    if (!householdId) return;

    let obsolete = false;
    onCleanup(() => {
      obsolete = true;
    });
    const [report, institutions] = await Promise.allSettled([
      reports.getNetWorthByInstitution(householdId),
      catalog.list(),
    ]);
    if (obsolete) return;

    if (report.status === 'rejected') {
      errorKey.value =
        report.reason instanceof ApiError &&
        report.reason.code === 'household_not_found'
          ? 'institution_report.missing_household'
          : 'overview.load_error_title';
    } else if (institutions.status === 'rejected') {
      errorKey.value = 'institutions.load_error_title';
    } else {
      data.value = {
        householdId,
        report: report.value,
        institutions: institutions.value,
      };
    }
  },
);
</script>

<style scoped>
.institution-report {
  @apply mx-auto grid w-full max-w-6xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:px-8;
  overflow-wrap: anywhere;
}

.overview-link {
  @apply mb-4 inline-flex min-h-11 items-center gap-2 rounded-control text-sm font-medium no-underline;
  @apply text-theme-accent-secondary-strong hover:underline;
  @apply focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent-secondary-strong;
}

h1 {
  @apply font-poppins text-2xl font-semibold sm:text-3xl;
}

.message {
  @apply grid justify-items-center gap-4 p-6 text-center;
}

.message h2 {
  @apply text-xl font-semibold;
}
</style>
