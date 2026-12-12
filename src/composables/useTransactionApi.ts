import type { HouseholdId } from '~/types/household';
import type { OperationPage } from '~/types/operation';
import type {
  CreateTransactionRequest,
  TransactionId,
  TransactionListFilters,
  TransactionOperation,
  UpdateTransactionRequest,
} from '~/types/transaction';
import type {
  CreateTransferRequest,
  Transfer,
  TransferId,
  UpdateTransferRequest,
} from '~/types/transfer';

export function useTransactionApi() {
  const { $api } = useNuxtApp();
  const collection = (householdId: HouseholdId) =>
    `/households/${householdId}/transactions`;
  const item = (householdId: HouseholdId, transactionId: TransactionId) =>
    `${collection(householdId)}/${encodeURIComponent(transactionId)}`;
  const transfers = (householdId: HouseholdId) =>
    `/households/${householdId}/transfers`;
  const transfer = (householdId: HouseholdId, transferId: TransferId) =>
    `${transfers(householdId)}/${encodeURIComponent(transferId)}`;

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
    deleteTransaction: (householdId: HouseholdId, id: TransactionId) =>
      $api<undefined>(item(householdId, id), { method: 'DELETE' }),
    getTransfer: (householdId: HouseholdId, transferId: TransferId) =>
      $api<Transfer>(transfer(householdId, transferId)),
    createTransfer: (householdId: HouseholdId, body: CreateTransferRequest) =>
      $api<Transfer>(transfers(householdId), { method: 'POST', body }),
    updateTransfer: (
      householdId: HouseholdId,
      transferId: TransferId,
      body: UpdateTransferRequest,
    ) =>
      $api<Transfer>(transfer(householdId, transferId), {
        method: 'PATCH',
        body,
      }),
    deleteTransfer: (householdId: HouseholdId, transferId: TransferId) =>
      $api<undefined>(transfer(householdId, transferId), { method: 'DELETE' }),
  };
}
