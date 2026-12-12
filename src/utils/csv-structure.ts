import type { CsvFormat } from '../types/csv';

const separators = { comma: ',', semicolon: ';', tab: '\t' };

export interface CsvStructure {
  headers?: string[];
  error?:
    | 'missing_csv_header'
    | 'invalid_csv_header'
    | 'missing_csv_column'
    | 'invalid_csv_syntax'
    | 'csv_row_limit';
}

// Only extract column names and count logical records. The API owns row
// validation, including field counts, dates and signed decimal amounts.
export function inspectCsv(
  csv: string,
  delimiter: CsvFormat['delimiter'],
): CsvStructure {
  const separator = separators[delimiter];
  const headers = new Set<string>();
  let records = 0;
  let index = csv.startsWith('\uFEFF') ? 1 : 0;
  let recordStart = index;
  let fieldStart = index;
  let state: 'plain' | 'quoted' | 'closed' = 'plain';

  for (; index <= csv.length; index++) {
    const char = csv[index];
    if (state === 'quoted') {
      if (char === '"') {
        if (csv[index + 1] === '"') index++;
        else state = 'closed';
      }
      continue;
    }
    if (char === '"' && index === fieldStart) {
      state = 'quoted';
      continue;
    }

    const crlf = char === '\r' && csv[index + 1] === '\n';
    const end = crlf || char === '\n' || index === csv.length;
    if (!end && char !== separator) {
      if (state === 'closed' && char?.trim()) {
        return { error: 'invalid_csv_syntax' };
      }
      continue;
    }

    if (index !== recordStart || !end) {
      if (!records) {
        const raw = csv.slice(fieldStart, index).trim();
        const name =
          state === 'closed'
            ? raw.slice(1, -1).replaceAll('""', '"').trim()
            : raw;
        if (!name || headers.has(name)) return { error: 'invalid_csv_header' };
        headers.add(name);
      }
      if (end && ++records > 5001) return { error: 'csv_row_limit' };
    }
    if (crlf) index++;
    state = 'plain';
    fieldStart = index + 1;
    if (end) recordStart = fieldStart;
  }

  if (state === 'quoted') return { error: 'invalid_csv_syntax' };
  if (!records) return { error: 'missing_csv_header' };
  if (headers.size < 3) return { error: 'missing_csv_column' };
  return { headers: [...headers] };
}
