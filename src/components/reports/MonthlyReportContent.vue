<template>
  <div v-if="status === 'idle' || status === 'pending'" role="status">
    <span class="sr-only">{{ t('monthly_report.loading') }}</span>
    <div class="report-totals motion-safe:animate-pulse" aria-hidden="true">
      <BHSurface v-for="index in 3" :key="index" class="h-28" />
    </div>
  </div>
  <BHSurface
    v-else-if="error"
    class="grid justify-items-center gap-4 p-6 text-center"
    role="alert"
  >
    <p>{{ t('monthly_report.error') }}</p>
    <BHButton @click="refresh()">{{ t('common.retry') }}</BHButton>
  </BHSurface>

  <div
    v-else-if="report && layout"
    ref="content"
    class="report-content"
    @click.capture="rememberSource"
  >
    <div class="report-totals">
      <BHSurface v-for="section in sections" :key="section.nature">
        <NuxtLink :to="section.to" class="report-metric">
          <span>
            {{ section.label }}
            <LucideArrowUpRight :size="16" aria-hidden="true" />
          </span>
          <BHCurrencyDisplay
            :amount="section.total"
            :currency="report.currency"
            :minimum-fraction-digits="empty ? 0 : 'currency'"
            :maximum-fraction-digits="layout.precision"
            size="lg"
          />
          <small>{{ section.countLabel }}</small>
        </NuxtLink>
      </BHSurface>
      <BHSurface class="report-metric report-net">
        <span>{{ t('overview.current_month.net_flow') }}</span>
        <BHCurrencyDisplay
          :amount="report.netFlow"
          :currency="report.currency"
          :minimum-fraction-digits="empty ? 0 : 'currency'"
          :maximum-fraction-digits="layout.precision"
          size="lg"
          show-sign
        />
      </BHSurface>
    </div>

    <BHSurface v-if="empty" class="p-8 text-center">
      {{ t('monthly_report.empty') }}
    </BHSurface>
    <template v-else>
      <MonthlyFlowSankey
        v-if="diagram"
        :columns="diagram"
        :currency="report.currency"
        :precision="layout.precision"
      />
      <div class="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <BHSurface
          v-for="section in sections.slice().reverse()"
          :key="section.nature"
          as="section"
          class="p-4 sm:p-5"
        >
          <h2 class="mb-2 text-lg font-semibold">{{ section.label }}</h2>
          <ul class="divide-y divide-theme-border-primary">
            <li
              v-for="row in section.rows"
              :key="row.categoryId ?? 'uncategorized'"
            >
              <NuxtLink :to="row.to" class="report-row">
                <LucideCircleHelp
                  v-if="row.categoryId === null"
                  :size="18"
                  aria-hidden="true"
                />
                <LucideTag v-else :size="18" aria-hidden="true" />
                <span class="grid gap-1">
                  <strong>
                    <span class="sr-only">{{ section.label }}</span>
                    {{ row.label }}
                  </strong>
                  <small>
                    {{ t('monthly_report.count', row.transactionCount) }}
                    <span v-if="row.categoryId === null">
                      · {{ t('monthly_report.categorize') }}
                    </span>
                  </small>
                </span>
                <BHCurrencyDisplay
                  :amount="row.amount"
                  :currency="report.currency"
                  minimum-fraction-digits="currency"
                  :maximum-fraction-digits="layout.precision"
                  class="font-semibold"
                />
                <LucideChevronRight :size="16" aria-hidden="true" />
                <span class="report-track" aria-hidden="true">
                  <span
                    class="report-bar"
                    :class="{
                      'report-bar--negative': row.bar.negative,
                      'report-bar--income': section.nature === 'income',
                    }"
                    :style="{ width: `${row.bar.width}%` }"
                  />
                </span>
              </NuxtLink>
            </li>
          </ul>
        </BHSurface>
      </div>
    </template>

    <NuxtLink :to="allTransactions" class="report-all">
      {{ t('monthly_report.all') }}
      <LucideArrowRight :size="18" aria-hidden="true" />
    </NuxtLink>
  </div>
</template>

<script setup lang="ts">
import type { HouseholdId } from '~/types/household';
import type { MonthlyFlowCategory } from '~/types/report';
import type { RegularTransactionNature } from '~/types/transaction';
import type { FlowNode } from './MonthlyFlowSankey.vue';

const props = defineProps<{ householdId: HouseholdId; month: string }>();
const { t } = useI18n();
const localePath = useLocalePath();
const api = useReportApi();
const key = `monthly-report:${props.householdId}:${props.month}`;
const load = () => api.getMonthlyFlowReport(props.householdId, props.month);
const { data: report, status, error, refresh } = useLazyAsyncData(key, load);

useRefreshOnOperationChange(props.householdId, 'monthly-report', refresh);

const layout = computed(() =>
  report.value ? getMonthlyFlowLayout(report.value) : null,
);
const empty = computed(() =>
  sections.value.every(({ transactionCount }) => transactionCount === 0),
);

function source(nature?: RegularTransactionNature, row?: MonthlyFlowCategory) {
  return localePath({
    path: '/transactions',
    query: transactionFilterQuery({
      dateFrom: report.value?.dateFrom,
      dateTo: report.value?.dateTo,
      nature,
      categoryId: row?.categoryId ?? undefined,
      uncategorized: row?.categoryId === null,
    }),
  });
}

const allTransactions = computed(() => source());
const sections = computed(() => {
  const data = report.value;
  const scale = layout.value;
  if (!data || !scale) return [];
  const natures: RegularTransactionNature[] = ['income', 'expense'];
  return natures.map((nature) => {
    const section = nature === 'income' ? data.income : data.expenses;
    return {
      nature,
      label: t(`categories.kinds.${nature}`),
      total: section.total,
      transactionCount: section.transactionCount,
      countLabel: t('monthly_report.count', section.transactionCount),
      to: source(nature),
      rows: section.categories.map((row, index) => ({
        ...row,
        label: row.categoryName ?? t('transactions.uncategorized'),
        to: source(nature, row),
        bar: scale[nature][index]!,
      })),
    };
  });
});

const diagram = computed(() => {
  const scale = layout.value?.sankey;
  const data = report.value;
  if (!scale || !data) return null;
  const netWidth = scale.width(data.netFlow);
  return sections.value.map(({ nature, label, rows }) => {
    const nodes: FlowNode[] = rows
      .map(({ label, amount, to }) => ({
        label,
        amount,
        to,
        width: scale.width(amount),
      }))
      .filter(({ width }) => width > 0);
    if (netWidth && scale.deficit === (nature === 'income')) {
      nodes.push({
        label: scale.deficit
          ? t('monthly_report.deficit')
          : t('overview.current_month.net_flow'),
        amount: data.netFlow,
        width: Math.abs(netWidth),
      });
    }
    return { nature, label, nodes };
  });
});

const content = ref<HTMLElement>();
const history = useRouter().options.history;

function rememberSource(event: MouseEvent) {
  const link = event.target instanceof Element && event.target.closest('a');
  if (!link || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

  history.replace(history.location, {
    reportHousehold: props.householdId,
    reportSource: link.getAttribute('href'),
    reportNode: !!link.closest('figure'),
    reportScroll: window.scrollY,
    reportWidth: window.innerWidth,
  });
}

onMounted(() => {
  const {
    reportHousehold,
    reportSource,
    reportNode,
    reportScroll,
    reportWidth,
  } = history.state;
  if (!reportSource) return;

  // Consume the entry even if the user leaves before the rows load.
  history.replace(history.location, {
    ...history.state,
    reportHousehold: null,
    reportSource: null,
    reportNode: null,
    reportScroll: null,
    reportWidth: null,
  });
  if (reportHousehold !== props.householdId) return;

  // Start after the page has focused its heading. New interactions take priority.
  const stopWaiting = watchPostEffect((onCleanup) => {
    const element = content.value;
    if (!element && !error.value) {
      const stopListening = useEventListener(
        window,
        ['focusin', 'keydown', 'pointerdown', 'click', 'input', 'wheel'],
        () => stopWaiting(),
        { capture: true, passive: true },
      );
      onCleanup(stopListening);
      return;
    }

    stopWaiting();
    if (!element) return;
    const sources = Array.from(element.querySelectorAll('a')).filter(
      (item) => item.getAttribute('href') === reportSource,
    );
    const diagram = element.querySelector('figure');
    const node =
      reportNode && diagram && getComputedStyle(diagram).display !== 'none'
        ? sources.find((item) => diagram.contains(item))
        : undefined;
    const link = node ?? sources.find((item) => !item.closest('figure'));
    if (reportWidth !== window.innerWidth || (reportNode && !node)) {
      link?.focus();
      return;
    }
    link?.focus({ preventScroll: true });
    if (typeof reportScroll === 'number') window.scrollTo(0, reportScroll);
  });
});
</script>

<style scoped>
.report-content {
  @apply grid grid-cols-1 gap-5;
  overflow-wrap: anywhere;
}

.report-content a {
  @apply rounded-control no-underline hover:bg-theme-bg-elevated;
  @apply focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent-primary-strong;
}

.report-totals {
  @apply grid grid-cols-1 gap-3 md:grid-cols-3;
}

.report-metric {
  @apply flex h-full flex-col items-start justify-center gap-1 p-4;
}

.report-metric > span:first-child,
.report-all {
  @apply inline-flex items-center gap-2 text-sm font-semibold;
}

.report-net {
  @apply border-theme-accent-primary;
}

.report-net .bh-currency-display {
  @apply text-xl;
}

small {
  @apply text-xs text-theme-text-secondary;
}

.report-row {
  @apply grid min-h-11 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-3 text-sm;
}

.report-row .bh-currency-display {
  @apply col-start-2;
}

.report-row > svg:last-of-type {
  @apply col-start-3 row-start-1;
}

.report-track {
  @apply col-start-2 mt-1 h-1.5 rounded-full bg-theme-bg-elevated-strong;
}

.report-bar {
  @apply block h-full rounded-full bg-theme-accent-secondary;
}

.report-bar--income {
  @apply bg-theme-status-success;
}

.report-bar--negative {
  @apply ml-auto bg-theme-status-error;
  background-image: repeating-linear-gradient(
    135deg,
    transparent 0 4px,
    rgb(var(--color-bg-card) / 0.6) 4px 6px
  );
}

.report-all {
  @apply min-h-11 justify-self-center px-3 text-theme-accent-secondary-strong;
}

.report-all svg {
  @apply shrink-0;
}
</style>
