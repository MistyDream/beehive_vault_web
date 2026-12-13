import type { Account } from '~/types/account';
import type { CategoryId } from '~/types/category';
import type { CurrencyCode } from '~/types/household';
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
