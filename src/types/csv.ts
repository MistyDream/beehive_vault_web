import type { AccountId } from './account';
import type { CurrencyCode } from './household';
import type { DateString, DecimalString } from './http';

export type CsvColumn = 'bookingDate' | 'label' | 'amount';
export type CsvOption = Exclude<keyof CsvFormat, 'columns'>;
export type CsvField = 'accountId' | 'file' | CsvOption | CsvColumn;
export type CsvErrors = Partial<Record<CsvField, string>>;

export interface CsvFormat {
  delimiter: 'comma' | 'semicolon' | 'tab';
  dateFormat: 'year_month_day' | 'day_month_year' | 'month_day_year';
  decimalSeparator: 'dot' | 'comma';
  columns: Record<CsvColumn, string>;
}

export interface CsvPreviewRequest {
  csv: string;
  format: CsvFormat;
}

export type CsvRow =
  | {
      status: 'valid';
      line: number;
      bookingDate: DateString;
      label: string;
      signedAmount: DecimalString;
    }
  | {
      status: 'rejected';
      line: number;
      errors: {
        code:
          | 'column_count_mismatch'
          | 'invalid_date'
          | 'date_in_future'
          | 'invalid_length'
          | 'invalid_amount';
        field?: CsvColumn | null;
      }[];
    };

export interface CsvPreview {
  accountId: AccountId;
  currency: CurrencyCode;
  rows: CsvRow[];
}
