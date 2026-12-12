import { describe, expect, it } from 'vitest';
import { inspectCsv } from '../../src/utils/csv-structure';

describe('CSV structure', () => {
  it('reads the first non-empty record without altering the source', () => {
    const csv =
      '\uFEFF\r\n"Booked; on";"The ""label""\ncolumn"; Amount ;amount\r\n';
    expect(inspectCsv(csv, 'semicolon')).toEqual({
      headers: ['Booked; on', 'The "label"\ncolumn', 'Amount', 'amount'],
    });
  });

  it('counts records, ignoring empty lines, quoted newlines and row errors', () => {
    const csv = 'A\tB\tC\n' + '\n1\t"two\nlines"\t3\r\n'.repeat(4999);
    expect(inspectCsv(csv + '1\t2', 'tab')).toEqual({
      headers: ['A', 'B', 'C'],
    });
    expect(inspectCsv(csv + '1\t2\n3', 'tab').error).toBe('csv_row_limit');
  });

  it.each([
    ['\uFEFF\n\r\n', 'missing_csv_header'],
    ['A,B, A ', 'invalid_csv_header'],
    ['A,,C', 'invalid_csv_header'],
    ['A;B;C', 'missing_csv_column'],
    ['"A"extra,B,C', 'invalid_csv_syntax'],
    ['A,B,C\n1,"two,3', 'invalid_csv_syntax'],
  ])('reports unusable input %s', (csv, error) => {
    expect(inspectCsv(csv, 'comma').error).toBe(error);
  });
});
