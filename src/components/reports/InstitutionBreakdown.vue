<template>
  <div class="grid grid-cols-1 gap-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-sm text-theme-text-secondary">
        {{ t('institution_report.institutions', institutionCount) }}
        <span v-if="institutionCount < groups.length">
          · {{ t('institution_report.unassigned_group') }}
        </span>
      </p>
      <BHButton variant="secondary" @click="toggleAll">
        {{ t(toggleLabel) }}
      </BHButton>
    </div>

    <BHSurface
      v-for="group in groups"
      :key="group.key"
      as="section"
      data-testid="institution-group"
    >
      <h2>
        <button
          :id="`group-${group.key}`"
          type="button"
          class="institution-group"
          :aria-expanded="expanded.has(group.key)"
          :aria-controls="`accounts-${group.key}`"
          @click="toggle(group.key)"
        >
          <span class="flex items-center gap-3">
            <LucideLandmark
              v-if="group.institutionId !== null"
              class="shrink-0 text-theme-accent-secondary-strong"
              aria-hidden="true"
            />
            <LucideWalletCards v-else class="shrink-0" aria-hidden="true" />
            <span class="min-w-0 flex-1">
              <strong>{{ group.name }}</strong>
              <small>
                {{ t('institution_report.accounts', group.accounts.length) }}
              </small>
            </span>
            <LucideChevronDown
              :class="{ 'rotate-180': expanded.has(group.key) }"
              class="shrink-0"
              aria-hidden="true"
            />
          </span>
          <span class="metrics">
            <span v-for="(label, field) in totals" :key="field">
              <small>{{ t(label) }}</small>
              <BHCurrencyDisplay
                :data-amount="field"
                :amount="group[field]"
                :currency="report.currency"
                minimum-fraction-digits="currency"
                :maximum-fraction-digits="4"
                size="lg"
              />
            </span>
          </span>
        </button>
      </h2>
      <ul
        :id="`accounts-${group.key}`"
        :hidden="!expanded.has(group.key)"
        class="px-4 sm:px-6"
      >
        <li v-for="account in group.accounts" :key="account.id">
          <NuxtLink
            :id="`source-${account.id}`"
            :to="localePath(`/accounts/${account.id}`)"
            class="institution-account"
            @click.capture="remember($event, group.key, account.id)"
          >
            <span>
              <strong>{{ account.name }}</strong>
              <small>{{ t(`accounts.kinds.${account.kind}`) }}</small>
            </span>
            <span
              v-for="(label, field) in balances"
              :key="field"
              class="balance"
            >
              <small>{{ t(label) }}</small>
              <BHCurrencyDisplay
                :data-amount="field"
                :amount="account[field]"
                :currency="report.currency"
                minimum-fraction-digits="currency"
                :maximum-fraction-digits="4"
                :class="{ 'font-semibold': field === 'economicBalance' }"
              />
            </span>
            <LucideChevronRight :size="18" aria-hidden="true" />
          </NuxtLink>
        </li>
      </ul>
    </BHSurface>

    <p class="text-sm text-theme-text-secondary">
      {{ t('institution_report.explanation') }}
    </p>
  </div>
</template>

<script setup lang="ts">
import type { HistoryState } from 'vue-router';
import type { AccountId } from '~/types/account';
import type { HouseholdId } from '~/types/household';
import type { Institution } from '~/types/institution';
import type { NetWorthByInstitution } from '~/types/report';

const props = defineProps<{
  householdId: HouseholdId;
  previous?: HistoryState;
  report: NetWorthByInstitution;
  institutions: Institution[];
  title?: HTMLElement;
}>();
const { t } = useI18n();
const localePath = useLocalePath();
const totals = {
  netWorth: 'overview.net_worth.net',
  assets: 'overview.net_worth.assets',
  liabilities: 'overview.net_worth.liabilities',
};
const balances = {
  calculatedBalance: 'institution_report.balance',
  economicBalance: 'institution_report.contribution',
};
const groups = computed(() => {
  const names = new Map(props.institutions.map(({ id, name }) => [id, name]));
  return props.report.groups.map((group) => ({
    ...group,
    key: group.institutionId ?? 'unassigned',
    name:
      group.institutionId === null
        ? t('institution_report.unassigned')
        : (names.get(group.institutionId) ?? t('institution_report.unknown')),
  }));
});
const institutionCount = computed(
  () => groups.value.filter((group) => group.institutionId !== null).length,
);

const history = useRouter().options.history;
const saved = props.previous;
const openGroups = saved?.groups;
const expanded = ref(
  new Set(
    groups.value
      .filter(({ key }, index) =>
        Array.isArray(openGroups) ? openGroups.includes(key) : index === 0,
      )
      .map(({ key }) => key),
  ),
);
const currentGroup = saved
  ? groups.value.find(({ accounts }) =>
      accounts.some(({ id }) => id === saved.accountId),
    )
  : undefined;
if (currentGroup) expanded.value.add(currentGroup.key);

const allOpen = computed(() => expanded.value.size === groups.value.length);
const toggleLabel = computed(() =>
  allOpen.value ? 'institution_report.collapse' : 'institution_report.expand',
);

function toggle(key: string) {
  if (!expanded.value.delete(key)) expanded.value.add(key);
}

function toggleAll() {
  expanded.value = new Set(
    allOpen.value ? [] : groups.value.map(({ key }) => key),
  );
}

function remember(event: MouseEvent, group: string, accountId: AccountId) {
  if (event.button !== 0 || event.defaultPrevented) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  history.replace(history.location, {
    ...history.state,
    wealthReturn: {
      householdId: props.householdId,
      groups: [...expanded.value],
      group,
      accountId,
      scroll: window.scrollY,
      width: window.innerWidth,
    },
  });
}

onMounted(() => {
  if (!saved || document.activeElement !== props.title) return;

  const link = document.getElementById(`source-${saved.accountId}`);
  if (!link) {
    document.getElementById(`group-${saved.group}`)?.focus();
    return;
  }
  if (currentGroup?.key !== saved.group || saved.width !== window.innerWidth) {
    link.focus();
    return;
  }
  link.focus({ preventScroll: true });
  if (typeof saved.scroll === 'number') window.scrollTo(0, saved.scroll);
  // A rename can move the row. Respect the focused link's mobile scroll margin.
  link.scrollIntoView({ block: 'nearest' });
});
</script>

<style scoped>
.institution-group,
.institution-account {
  @apply min-h-11 w-full rounded-surface text-left hover:bg-theme-bg-elevated;
  @apply focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-theme-accent-secondary-strong;
  overflow-wrap: anywhere;
}

.institution-group {
  @apply block p-4 sm:p-6;
}

.institution-group[aria-expanded='true'] {
  @apply rounded-b-none bg-theme-bg-elevated;
}

.metrics {
  @apply mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3;
}

.metrics > span + span {
  @apply sm:border-l sm:border-theme-border-primary sm:pl-4;
}

small {
  @apply block text-sm font-normal text-theme-text-secondary;
}

.institution-account {
  @apply grid items-center gap-2 rounded-control border-t border-theme-border-secondary px-2 py-4 text-sm text-theme-text-primary no-underline;
  grid-template-columns: minmax(0, 1fr) auto;
}

.institution-account strong,
.institution-account svg {
  @apply text-theme-accent-secondary-strong;
}

.institution-account svg {
  @apply col-start-2 row-start-1;
}

.balance {
  @apply col-span-full flex flex-wrap justify-between gap-x-3;
}

@media (min-width: 768px) {
  .institution-account {
    grid-template-columns: minmax(0, 1.5fr) repeat(2, minmax(0, 1fr)) auto;
  }

  .institution-account svg {
    @apply col-start-4;
  }

  .balance {
    @apply col-auto block text-right;
  }
}
</style>
