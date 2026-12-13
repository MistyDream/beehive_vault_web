import { describe, expect, it } from 'vitest';
import { lineCoordinates } from '../../src/utils/line-coordinates';

describe('line coordinates', () => {
  it('scales signed decimals together and preserves missing dates', () => {
    expect(lineCoordinates(['-2.5', null, '0', '5.0000'])).toEqual([
      -0.5,
      null,
      0,
      1,
    ]);
  });

  it('keeps tiny points distinct from zero next to large amounts', () => {
    const values = lineCoordinates(['9007199254740993.2501', '-0.0001']);
    expect(values[0]).toBe(1);
    expect(values[1]).toBeLessThan(0);
    expect(lineCoordinates(['0', null, '0.00'])).toEqual([0, null, 0]);
  });
});
