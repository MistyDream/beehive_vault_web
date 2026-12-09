import type { HouseholdId } from '~/types/household';
import type { OperationPage } from '~/types/operation';
import type {
  TransactionId,
  TransactionListFilters,
  TransactionOperation,
} from '~/types/transaction';
import type { Transfer, TransferId } from '~/types/transfer';

export function useTransactionApi() {
  const { $api } = useNuxtApp();

  return {
    list: (householdId: HouseholdId, filters: TransactionListFilters = {}) =>
      $api<OperationPage>(`/households/${householdId}/transactions`, {
        query: filters,
      }),
    getTransaction: (householdId: HouseholdId, transactionId: TransactionId) =>
      $api<TransactionOperation>(
        `/households/${householdId}/transactions/${encodeURIComponent(transactionId)}`,
      ),
    getTransfer: (householdId: HouseholdId, transferId: TransferId) =>
      $api<Transfer>(
        `/households/${householdId}/transfers/${encodeURIComponent(transferId)}`,
      ),
  };
}
