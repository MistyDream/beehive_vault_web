import type { HouseholdId } from '~/types/household';
import type { Operation } from '~/types/operation';

// Subscribe during setup, before the first response populates Nuxt's payload.
export function useRefreshOnOperationChange(
  householdId: HouseholdId,
  scope: 'balances' | 'monthly-report',
  refresh: () => Promise<void>,
) {
  useRuntimeHook('app:data:refresh', (keys) => {
    if (keys?.includes(`${scope}:${householdId}`)) return refresh();
  });
}

export function useOperationRefresh(householdId: HouseholdId) {
  const listReturn = useTransactionListReturn();

  return function refreshOperation(
    type: Operation['operationType'],
    id: string,
  ) {
    listReturn.invalidate(householdId);
    const keys = [
      `balances:${householdId}`,
      `transaction-list:${householdId}`,
      `transaction-detail:${householdId}:${type}:${id}`,
    ];
    if (type === 'transaction') keys.push(`monthly-report:${householdId}`);
    return refreshNuxtData(keys);
  };
}
