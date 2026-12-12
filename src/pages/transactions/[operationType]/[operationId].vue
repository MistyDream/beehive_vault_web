<template>
  <article class="transaction-detail">
    <NuxtLink :to="listTo" class="transaction-back" @click.capture="backToList">
      <LucideArrowLeft :size="18" aria-hidden="true" />
      {{ t('transactions.detail.back') }}
    </NuxtLink>
    <header>
      <h1 ref="title" tabindex="-1">
        {{
          transaction?.label ??
          t(
            transfer
              ? 'transactions.natures.transfer'
              : 'transactions.detail.title',
          )
        }}
      </h1>
      <p v-if="transaction" class="transaction-detail__metadata">
        {{ t(`transactions.natures.${transaction.nature}`) }} ·
        {{ transaction.category?.name ?? t('transactions.uncategorized') }}
      </p>
    </header>

    <BHSurface
      v-if="status === 'idle' || status === 'pending'"
      class="transaction-detail__panel"
      role="status"
    >
      {{ t('transactions.detail.loading') }}
    </BHSurface>
    <BHSurface
      v-else-if="error || detail?.kind === 'missing'"
      class="transaction-detail__panel"
    >
      <p role="alert">
        {{
          t(
            detail?.kind === 'missing'
              ? 'transactions.detail.not_found'
              : 'transactions.detail.load_error',
          )
        }}
      </p>
      <BHButton v-if="error" variant="secondary" @click="refresh()">{{
        t('common.retry')
      }}</BHButton>
    </BHSurface>

    <template v-else-if="transaction">
      <BHButton :to="editTo" variant="secondary" class="justify-self-start">
        <LucidePencil :size="16" aria-hidden="true" />
        {{ t('transactions.form.edit') }}
      </BHButton>
      <BHSurface class="transaction-detail__panel">
        <p>{{ t('transactions.detail.economic_amount') }}</p>
        <BHCurrencyDisplay
          :amount="transaction.economicAmount"
          :currency="household.baseCurrency"
          minimum-fraction-digits="currency"
          :maximum-fraction-digits="4"
          size="lg"
          show-sign
        />
        <p>{{ t(`transactions.detail.effects.${transaction.effect}`) }}</p>
      </BHSurface>
      <BHSurface
        as="section"
        class="transaction-detail__panel"
        :aria-labelledby="informationId"
      >
        <h2 :id="informationId">{{ t('transactions.detail.information') }}</h2>
        <dl class="transaction-detail__fields">
          <div>
            <dt>{{ t('transactions.detail.date') }}</dt>
            <dd>
              <time :datetime="transaction.bookingDate">{{
                formatCalendarDate(transaction.bookingDate)
              }}</time>
            </dd>
          </div>
          <div>
            <dt>{{ t('transactions.account') }}</dt>
            <dd>
              <NuxtLink :to="accountTo(transaction.account.id)">
                {{ transaction.account.name }}
              </NuxtLink>
            </dd>
          </div>
          <div>
            <dt>{{ t('transactions.category') }}</dt>
            <dd>
              {{
                transaction.category?.name ?? t('transactions.uncategorized')
              }}
            </dd>
          </div>
          <div>
            <dt>{{ t('transactions.detail.origin') }}</dt>
            <dd>
              {{ t(`transactions.detail.origins.${transaction.origin}`) }}
            </dd>
          </div>
          <div>
            <dt>{{ t('transactions.detail.nominal_amount') }}</dt>
            <dd>
              <BHCurrencyDisplay
                :amount="transaction.amount"
                :currency="household.baseCurrency"
                minimum-fraction-digits="currency"
                :maximum-fraction-digits="4"
              />
            </dd>
          </div>
          <div>
            <dt>{{ t('transactions.detail.account_amount') }}</dt>
            <dd>
              <BHCurrencyDisplay
                :amount="transaction.accountAmount"
                :currency="household.baseCurrency"
                minimum-fraction-digits="currency"
                :maximum-fraction-digits="4"
                show-sign
              />
            </dd>
          </div>
          <div v-if="transaction.note" class="transaction-detail__note">
            <dt>{{ t('transactions.detail.note') }}</dt>
            <dd>{{ transaction.note }}</dd>
          </div>
        </dl>
      </BHSurface>
    </template>

    <template v-else-if="transfer">
      <BHSurface class="transaction-detail__panel">
        <p>{{ t('transactions.detail.nominal_amount') }}</p>
        <BHCurrencyDisplay
          :amount="transfer.amount"
          :currency="household.baseCurrency"
          minimum-fraction-digits="currency"
          :maximum-fraction-digits="4"
          size="lg"
        />
      </BHSurface>
      <section
        class="transaction-detail__movements"
        :aria-labelledby="informationId"
      >
        <h2 :id="informationId">{{ t('transactions.detail.movements') }}</h2>
        <div class="transaction-detail__movement-grid">
          <BHSurface
            v-for="{ role, movement, account } in transfer.movements"
            :key="role"
            as="article"
            class="transaction-detail__panel transaction-movement"
          >
            <h3>{{ t(`transactions.detail.${role}`) }}</h3>
            <NuxtLink :to="accountTo(account.id)">{{ account.name }}</NuxtLink>
            <dl class="transaction-detail__fields">
              <div>
                <dt>{{ t('transactions.detail.account_amount') }}</dt>
                <dd>
                  <BHCurrencyDisplay
                    :amount="movement.amount"
                    :currency="account.currency"
                    minimum-fraction-digits="currency"
                    :maximum-fraction-digits="4"
                    show-sign
                  />
                </dd>
              </div>
              <div>
                <dt>{{ t('transactions.detail.date') }}</dt>
                <dd>
                  <time :datetime="movement.bookingDate">{{
                    formatCalendarDate(movement.bookingDate)
                  }}</time>
                </dd>
              </div>
              <div>
                <dt>{{ t('transactions.detail.label') }}</dt>
                <dd>{{ movement.label }}</dd>
              </div>
              <div v-if="movement.note" class="transaction-detail__note">
                <dt>{{ t('transactions.detail.note') }}</dt>
                <dd>{{ movement.note }}</dd>
              </div>
            </dl>
          </BHSurface>
        </div>
      </section>
    </template>
  </article>
</template>

<script setup lang="ts">
import type { Account, AccountId } from '~/types/account';
import { ApiError } from '~/types/api';
import type { TransactionOperation } from '~/types/transaction';
import type { TransferMovement } from '~/types/transfer';
import type { DecimalString } from '~/types/http';
import {
  readTransactionFilters,
  transactionFilterQuery,
} from '~/utils/transaction-filters';

definePageMeta({
  validate: (route) =>
    route.params.operationType === 'transaction' ||
    route.params.operationType === 'transfer',
});

type Detail =
  | { kind: 'transaction'; transaction: TransactionOperation }
  | {
      kind: 'transfer';
      amount: DecimalString;
      movements: {
        role: 'source' | 'destination';
        movement: TransferMovement;
        account: Account;
      }[];
    }
  | { kind: 'missing' };

const { t } = useI18n();
const localePath = useLocalePath();
const { formatCalendarDate } = useLocaleFormatters();
const route = useRoute();
const { activeHousehold } = useActiveHousehold();
const household = activeHousehold.value;
if (!household) {
  throw createError({
    statusCode: 500,
    statusMessage: 'Active household is required',
  });
}

const transactionApi = useTransactionApi();
const accountApi = useAccountApi();
const listReturn = useTransactionListReturn();
const title = ref<HTMLElement>();
const informationId = useId();
const operationType = route.params.operationType;
const operationId = String(route.params.operationId);
const editTo = computed(() =>
  localePath({
    path: `/transactions/transaction/${encodeURIComponent(operationId)}/edit`,
    query: transactionFilterQuery(readTransactionFilters(route.query)),
  }),
);
const listTo = computed(() =>
  localePath({
    path: '/transactions',
    query: transactionFilterQuery(readTransactionFilters(route.query)),
  }),
);

const {
  data: detail,
  status,
  error,
  refresh,
} = useLazyAsyncData<Detail>(
  `transaction-detail:${household.id}:${operationType}:${operationId}`,
  async () => {
    try {
      if (operationType === 'transaction') {
        return {
          kind: 'transaction',
          transaction: await transactionApi.getTransaction(
            household.id,
            operationId,
          ),
        };
      }
      const { amount, source, destination } = await transactionApi.getTransfer(
        household.id,
        operationId,
      );
      const [sourceAccount, destinationAccount] = await Promise.all([
        accountApi.get(household.id, source.accountId),
        accountApi.get(household.id, destination.accountId),
      ]);
      return {
        kind: 'transfer',
        amount,
        movements: [
          { role: 'source', movement: source, account: sourceAccount },
          {
            role: 'destination',
            movement: destination,
            account: destinationAccount,
          },
        ],
      };
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.code === 'transaction_not_found' ||
          error.code === 'transfer_not_found')
      ) {
        return { kind: 'missing' };
      }
      throw error;
    }
  },
);
const transaction = computed(() =>
  detail.value?.kind === 'transaction' ? detail.value.transaction : undefined,
);
const transfer = computed(() =>
  detail.value?.kind === 'transfer' ? detail.value : undefined,
);

onMounted(() => title.value?.focus({ preventScroll: true }));

function accountTo(accountId: AccountId) {
  return localePath(`/accounts/${encodeURIComponent(accountId)}`);
}

function backToList(event: MouseEvent) {
  listReturn.goBack(event, household.id);
}
</script>

<style lang="css" scoped>
.transaction-detail {
  @apply mx-auto grid w-full max-w-4xl gap-5 px-4 py-6 sm:px-6 lg:gap-6 lg:px-8 lg:py-8;
}

.transaction-detail h1 {
  @apply break-words font-poppins text-2xl font-semibold outline-none sm:text-3xl;
}

.transaction-detail h2,
.transaction-detail h3 {
  @apply break-words font-poppins font-semibold text-theme-text-primary;
}

.transaction-detail__metadata,
.transaction-detail dt {
  @apply text-sm text-theme-text-secondary;
}

.transaction-detail a {
  @apply inline-flex min-h-11 min-w-11 items-center gap-2 rounded-control font-medium text-theme-text-primary;
  @apply hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent-primary;
}

.transaction-back {
  @apply justify-self-start text-sm;
}

.transaction-detail__panel {
  @apply grid min-w-0 justify-items-start gap-3 p-4 sm:p-5;
}

.transaction-detail__fields {
  @apply grid w-full grid-cols-1 items-baseline gap-4 break-words sm:grid-cols-2;
}

.transaction-detail dd {
  @apply font-medium text-theme-text-primary;
}

.transaction-detail__note {
  @apply whitespace-pre-wrap sm:col-span-2;
}

.transaction-detail__movements,
.transaction-detail__movement-grid {
  @apply grid gap-3;
}

.transaction-detail__movement-grid {
  @apply sm:grid-cols-2;
}

[role='alert'] {
  @apply text-theme-status-error-strong;
}
</style>
