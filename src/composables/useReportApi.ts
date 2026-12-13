import { REQUEST_TIMEOUT } from '~/constants/http';
import type { HouseholdId } from '~/types/household';
import type { MonthString } from '~/types/http';
import type {
  MonthlyFlowReport,
  NetWorthByInstitution,
  NetWorthHistory,
  NetWorthHistoryQuery,
  NetWorthSummary,
} from '~/types/report';

export function useReportApi() {
  const { $api } = useNuxtApp();

  return {
    getNetWorthSummary: (householdId: HouseholdId) =>
      $api<NetWorthSummary>(`/households/${householdId}/summary`),
    getNetWorthByInstitution: (householdId: HouseholdId) =>
      $api<NetWorthByInstitution>(
        `/households/${householdId}/net-worth/by-institution`,
      ),
    getNetWorthHistory: (
      householdId: HouseholdId,
      query: NetWorthHistoryQuery,
      signal: AbortSignal,
    ) =>
      $api<NetWorthHistory>(`/households/${householdId}/net-worth/history`, {
        query: { ...query },
        // ofetch skips its configured timeout when a signal is supplied.
        signal: AbortSignal.any([
          signal,
          AbortSignal.timeout(REQUEST_TIMEOUT.DEFAULT),
        ]),
        retry: 0,
      }),
    getMonthlyFlowReport: (householdId: HouseholdId, month: MonthString) =>
      $api<MonthlyFlowReport>(
        `/households/${householdId}/monthly-flows/${month}`,
      ),
  };
}
