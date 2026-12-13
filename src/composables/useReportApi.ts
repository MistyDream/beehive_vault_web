import type { HouseholdId } from '~/types/household';
import type { MonthString } from '~/types/http';
import type {
  MonthlyFlowReport,
  NetWorthByInstitution,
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
    getMonthlyFlowReport: (householdId: HouseholdId, month: MonthString) =>
      $api<MonthlyFlowReport>(
        `/households/${householdId}/monthly-flows/${month}`,
      ),
  };
}
