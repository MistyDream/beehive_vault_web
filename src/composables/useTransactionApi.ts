import type { HouseholdId } from '~/types/household';
import type { OperationPage } from '~/types/operation';
import type {
  CreateTransactionRequest,
  TransactionId,
  TransactionListFilters,
  TransactionOperation,
  UpdateTransactionRequest,
} from '~/types/transaction';
import type { Transfer, TransferId } from '~/types/transfer';

export function useTransactionApi() {
  const { $api } = useNuxtApp();
  const collection = (householdId: HouseholdId) =>
    `/households/${householdId}/transactions`;
  const item = (householdId: HouseholdId, transactionId: TransactionId) =>
    `${collection(householdId)}/${encodeURIComponent(transactionId)}`;

  return {
    list: (householdId: HouseholdId, filters: TransactionListFilters = {}) =>
      $api<OperationPage>(collection(householdId), { query: filters }),
    getTransaction: (householdId: HouseholdId, transactionId: TransactionId) =>
      $api<TransactionOperation>(item(householdId, transactionId)),
    create: (householdId: HouseholdId, body: CreateTransactionRequest) =>
      $api<TransactionOperation>(collection(householdId), {
        method: 'POST',
        body,
      }),
    update: (
      householdId: HouseholdId,
      transactionId: TransactionId,
      body: UpdateTransactionRequest,
    ) =>
      $api<TransactionOperation>(item(householdId, transactionId), {
        method: 'PATCH',
        body,
      }),
    getTransfer: (householdId: HouseholdId, transferId: TransferId) =>
      $api<Transfer>(
        `/households/${householdId}/transfers/${encodeURIComponent(transferId)}`,
      ),
  };
}
