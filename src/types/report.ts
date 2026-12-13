import type { Account } from '~/types/account';
import type { CategoryId } from '~/types/category';
import type { CurrencyCode, TimeZoneId } from '~/types/household';
import type { DateString, DecimalString, MonthString } from '~/types/http';
import type { InstitutionId } from '~/types/institution';

export interface NetWorthSummary {
  currency: CurrencyCode;
  assets: DecimalString;
  liabilities: DecimalString;
  netWorth: DecimalString;
}

export type NetWorthAccount = Pick<
  Account,
  'id' | 'name' | 'kind' | 'calculatedBalance'
> & {
  economicBalance: DecimalString;
};

export interface InstitutionGroup extends Omit<NetWorthSummary, 'currency'> {
  institutionId: InstitutionId | null;
  accounts: NetWorthAccount[];
}

export interface NetWorthByInstitution {
  currency: CurrencyCode;
  groups: InstitutionGroup[];
}

export interface NetWorthHistoryQuery {
  dateFrom: DateString;
  dateTo: DateString;
  granularity: 'day' | 'month';
}

export interface NetWorthHistoryPoint {
  date: DateString;
  missingAccountCount: number;
  assets: DecimalString | null;
  liabilities: DecimalString | null;
  netWorth: DecimalString | null;
}

export interface NetWorthHistory extends NetWorthHistoryQuery {
  currency: CurrencyCode;
  timezone: TimeZoneId;
  complete: boolean;
  points: NetWorthHistoryPoint[];
}

export interface MonthlyFlowCategory {
  categoryId: CategoryId | null;
  categoryName: string | null;
  amount: DecimalString;
  transactionCount: number;
}

export interface MonthlyFlowSection {
  total: DecimalString;
  transactionCount: number;
  categories: MonthlyFlowCategory[];
}

export interface MonthlyFlowReport {
  month: MonthString;
  dateFrom: DateString;
  dateTo: DateString;
  currency: CurrencyCode;
  income: MonthlyFlowSection;
  expenses: MonthlyFlowSection;
  netFlow: DecimalString;
}
