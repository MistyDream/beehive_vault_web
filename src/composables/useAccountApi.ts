import type {
  Account,
  AccountCollection,
  AccountId,
  AccountListFilters,
  Balance,
  BalanceId,
  CreateAccountRequest,
  CreateBalanceRequest,
  UpdateAccountRequest,
  UpdateBalanceRequest,
} from '~/types/account';
import type {
  CsvConfirmation,
  CsvConfirmationRequest,
  CsvPreview,
  CsvPreviewRequest,
} from '~/types/csv';
import type { HouseholdId } from '~/types/household';

export function useAccountApi() {
  const { $api } = useNuxtApp();

  return {
    list: (householdId: HouseholdId, filters: AccountListFilters = {}) =>
      $api<AccountCollection>(`/households/${householdId}/accounts`, {
        query: filters,
      }),
    get: (householdId: HouseholdId, accountId: AccountId) =>
      $api<Account>(`/households/${householdId}/accounts/${accountId}`),
    previewCsv: (
      householdId: HouseholdId,
      accountId: AccountId,
      body: CsvPreviewRequest,
    ) =>
      $api<CsvPreview>(
        `/households/${householdId}/accounts/${accountId}/imports/csv/preview`,
        { method: 'POST', body },
      ),
    confirmCsv: async (
      householdId: HouseholdId,
      accountId: AccountId,
      body: CsvConfirmationRequest,
    ) => {
      const result = await $api<CsvConfirmation>(
        `/households/${householdId}/accounts/${accountId}/imports/csv/confirm`,
        { method: 'POST', body },
      );
      // An incomplete response leaves the outcome of the whole import unknown.
      if (
        result?.accountId !== accountId ||
        !Array.isArray(result.rows) ||
        result.rows.length !== body.rows.length ||
        !result.rows.every(
          (row, index) =>
            row?.line === body.rows[index]?.line &&
            (row.status === 'imported' || row.status === 'duplicate') &&
            typeof row.transactionId === 'string' &&
            row.transactionId.length > 0,
        )
      ) {
        throw new Error('Invalid CSV confirmation response');
      }
      return result;
    },
    listBalances: (householdId: HouseholdId, accountId: AccountId) =>
      $api<Balance[]>(
        `/households/${householdId}/accounts/${accountId}/balances`,
      ),
    create: (householdId: HouseholdId, request: CreateAccountRequest) =>
      $api<Account>(`/households/${householdId}/accounts`, {
        method: 'POST',
        body: request,
      }),
    update: (
      householdId: HouseholdId,
      accountId: AccountId,
      request: UpdateAccountRequest,
    ) =>
      $api<Account>(`/households/${householdId}/accounts/${accountId}`, {
        method: 'PATCH',
        body: request,
      }),
    archive: (householdId: HouseholdId, accountId: AccountId) =>
      $api<undefined>(`/households/${householdId}/accounts/${accountId}`, {
        method: 'DELETE',
      }),
    restore: (householdId: HouseholdId, accountId: AccountId) =>
      $api<Account>(
        `/households/${householdId}/accounts/${accountId}/restore`,
        {
          method: 'POST',
        },
      ),
    createBalance: (
      householdId: HouseholdId,
      accountId: AccountId,
      request: CreateBalanceRequest,
    ) =>
      $api<Balance>(
        `/households/${householdId}/accounts/${accountId}/balances`,
        {
          method: 'POST',
          body: request,
        },
      ),
    updateBalance: (
      householdId: HouseholdId,
      accountId: AccountId,
      balanceId: BalanceId,
      request: UpdateBalanceRequest,
    ) =>
      $api<Balance>(
        `/households/${householdId}/accounts/${accountId}/balances/${balanceId}`,
        { method: 'PATCH', body: request },
      ),
  };
}
