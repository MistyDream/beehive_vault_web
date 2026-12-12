import type { HouseholdId } from '~/types/household';
import type { Operation } from '~/types/operation';

export function useOperationRefresh(householdId: HouseholdId) {
  const listReturn = useTransactionListReturn();
  const { payload } = useNuxtApp();

  return function refreshOperation(
    type: Operation['operationType'],
    id: string,
    deleted = false,
  ) {
    listReturn.invalidate(householdId);
    // A write can finish after the user has navigated to another view.
    const keys = Object.keys(payload.data).filter(
      (key) =>
        key.startsWith(`account-detail:${householdId}:`) ||
        key.startsWith(`accounts:${householdId}:`) ||
        key.startsWith(`overview:${householdId}:`) ||
        (type === 'transaction' &&
          key.startsWith(`monthly-report:${householdId}:`)),
    );
    keys.push(`transaction-list:${householdId}`);
    const detail = `transaction-detail:${householdId}:${type}:${id}`;
    if (deleted) clearNuxtData(detail);
    else keys.push(detail);
    return refreshNuxtData(keys);
  };
}
