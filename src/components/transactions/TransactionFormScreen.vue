<template>
  <div class="transaction-editor">
    <BHButton
      variant="ghost"
      class="justify-self-start"
      :disabled="saving"
      @click="cancel"
    >
      <LucideArrowLeft :size="18" aria-hidden="true" />
      {{ t(backLabel) }}
    </BHButton>
    <h1 ref="title" tabindex="-1">
      {{ t(titleLabel) }}
    </h1>
    <BHSurface class="min-w-0 p-4 sm:p-6">
      <div v-if="error" role="alert" class="grid justify-items-start gap-3">
        <p>{{ t('transactions.form.load_error') }}</p>
        <BHButton variant="secondary" @click="refresh()">
          {{ t('common.retry') }}
        </BHButton>
      </div>
      <p v-else-if="!data" role="status">{{ t('transactions.loading') }}</p>
      <p v-else-if="data.missing" role="alert">
        {{ t('transactions.detail.not_found') }}
      </p>
      <p v-else-if="!operationId && !data.accounts.length" role="status">
        {{ t('transactions.form.no_accounts') }}
      </p>
      <TransactionForm
        v-else
        v-model:saving="saving"
        :household="household"
        :accounts="data.accounts"
        :categories="data.categories"
        :transaction="data.transaction"
        :transfer="data.transfer"
        :initial-account-id="filters.accountId"
        @cancel="cancel"
        @saved="saved"
      />
    </BHSurface>
  </div>
</template>

<script setup lang="ts">
import { ApiError } from '~/types/api';
import type { Operation } from '~/types/operation';
import type { TransactionId } from '~/types/transaction';
import type { TransferId } from '~/types/transfer';
import {
  readTransactionFilters,
  transactionFilterQuery,
} from '~/utils/transaction-filters';

const { transactionId, transferId } = defineProps<{
  transactionId?: TransactionId;
  transferId?: TransferId;
}>();
const operationId = transactionId ?? transferId;
const operationType = transferId ? 'transfer' : 'transaction';
const backLabel = transferId
  ? 'transactions.form.transfer.back'
  : transactionId
    ? 'transactions.form.back'
    : 'transactions.detail.back';
const titleLabel = transferId
  ? 'transactions.form.transfer.edit'
  : transactionId
    ? 'transactions.form.edit'
    : 'transactions.form.add';
const { t } = useI18n();
useHead({ title: () => t(titleLabel) });
const localePath = useLocalePath();
const router = useRouter();
const route = useRoute();
const listReturn = useTransactionListReturn();
const toast = useToast();
const title = ref<HTMLElement>();
const saving = ref(false);
const filters = computed(() => readTransactionFilters(route.query));
const { activeHousehold } = useActiveHousehold();
const household = activeHousehold.value;
if (!household) {
  throw createError({
    statusCode: 500,
    statusMessage: 'Active household is required',
  });
}

const accountApi = useAccountApi();
const categoryApi = useCategoryApi();
const transactionApi = useTransactionApi();
const { data, error, refresh } = useLazyAsyncData(
  `transaction-form:${household.id}:${operationType}:${operationId ?? 'new'}`,
  async () => {
    try {
      const [accounts, categories, transaction, transfer] = await Promise.all([
        accountApi.list(household.id, { status: 'active' }),
        transferId ? [] : categoryApi.list(household.id),
        transactionId
          ? transactionApi.getTransaction(household.id, transactionId)
          : undefined,
        transferId
          ? transactionApi.getTransfer(household.id, transferId)
          : undefined,
      ]);
      const active = accounts.items.filter((account) => !account.archivedAt);
      if (transfer) {
        const missingIds = [transfer.source, transfer.destination]
          .map(({ accountId }) => accountId)
          .filter((id) => !active.some((account) => account.id === id));
        const archived = await Promise.all(
          missingIds.map((id) => accountApi.get(household.id, id)),
        );
        active.push(...archived);
      }
      return {
        missing: false as const,
        accounts: active,
        categories: categories.filter((category) => !category.archivedAt),
        transaction,
        transfer,
      };
    } catch (cause) {
      if (
        cause instanceof ApiError &&
        (cause.code === 'transaction_not_found' ||
          cause.code === 'transfer_not_found')
      ) {
        return { missing: true as const };
      }
      throw cause;
    }
  },
);

onMounted(() => title.value?.focus({ preventScroll: true }));

function returnTo(
  id?: string,
  type: Operation['operationType'] = operationType,
) {
  const target = localePath({
    path: id
      ? `/transactions/${type}/${encodeURIComponent(id)}`
      : '/transactions',
    query: transactionFilterQuery(filters.value),
  });
  if (
    (!id && listReturn.canGoBack(household.id)) ||
    router.options.history.state.back === target
  ) {
    router.back();
  } else {
    return router.replace(target);
  }
}

function cancel() {
  return returnTo(operationId);
}

function saved(type: Operation['operationType'], id: string) {
  toast.success(
    t(
      type === 'transfer'
        ? 'transactions.form.transfer.saved'
        : 'transactions.form.saved',
    ),
  );
  return returnTo(id, type);
}
</script>

<style lang="css" scoped>
.transaction-editor {
  @apply mx-auto grid w-full max-w-3xl grid-cols-1 gap-5 px-4 py-6 sm:px-6 lg:py-8;
}

.transaction-editor h1 {
  @apply font-poppins text-2xl font-semibold sm:text-3xl;
}

[role='alert'] {
  @apply text-theme-status-error-strong;
}
</style>
