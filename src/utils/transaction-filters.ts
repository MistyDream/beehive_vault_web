import type { LocationQuery, LocationQueryRaw } from 'vue-router';

import type { TimeZoneId } from '~/types/household';
import type { TransactionListFilters } from '~/types/transaction';
import { getMonthInTimeZone } from './get-month-in-time-zone';

export type TransactionFilters = Omit<
  TransactionListFilters,
  'page' | 'limit' | 'source'
>;

export function createFilterDraft(filters: TransactionFilters) {
  return {
    period: filters.dateFrom || filters.dateTo ? 'custom' : 'all',
    dateFrom: filters.dateFrom ?? '',
    dateTo: filters.dateTo ?? '',
    accountId: filters.accountId ?? '',
    nature: filters.nature ?? '',
    category: filters.uncategorized
      ? 'uncategorized'
      : (filters.categoryId ?? ''),
  };
}

export function readTransactionFilters(
  query: LocationQuery,
): TransactionFilters {
  const read = (key: string) => {
    const value = query[key];
    return typeof value === 'string' && value !== '' ? value : undefined;
  };
  const nature = read('nature');
  const uncategorized =
    nature !== 'transfer' && read('uncategorized') === 'true';

  return {
    search: read('search')?.trim() || undefined,
    accountId: read('accountId'),
    dateFrom: read('dateFrom'),
    dateTo: read('dateTo'),
    nature:
      nature === 'income' || nature === 'expense' || nature === 'transfer'
        ? nature
        : undefined,
    categoryId:
      nature !== 'transfer' && !uncategorized ? read('categoryId') : undefined,
    uncategorized: uncategorized ? true : undefined,
  };
}

export function transactionFilterQuery(
  filters: TransactionFilters,
): LocationQueryRaw {
  return {
    ...filters,
    uncategorized: filters.uncategorized ? 'true' : undefined,
  };
}

export function getTransactionPeriods(timeZone: TimeZoneId) {
  const currentMonth = getMonthInTimeZone(timeZone);
  const monthStart = new Date(`${currentMonth}-01T00:00:00Z`);
  const monthWithOffset = (offset: number) => {
    const date = new Date(monthStart);
    date.setUTCMonth(date.getUTCMonth() + offset);
    return date;
  };
  const range = (offset: number) => {
    const lastDay = monthWithOffset(offset + 1);
    lastDay.setUTCDate(0);
    return {
      dateFrom: monthWithOffset(offset).toISOString().slice(0, 10),
      dateTo: lastDay.toISOString().slice(0, 10),
    };
  };

  return { current: range(0), previous: range(-1) };
}
