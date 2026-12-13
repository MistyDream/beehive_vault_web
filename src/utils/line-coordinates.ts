import type { DecimalString } from '~/types/http';

export function lineCoordinates(amounts: (DecimalString | null)[]) {
  const precision = amounts.reduce(
    (max, amount) => Math.max(max, amount?.split('.')[1]?.length ?? 0),
    0,
  );
  let extent = 0n;
  const units = amounts.map((amount) => {
    if (amount === null) return null;
    const [whole, fraction = ''] = amount.split('.');
    const value = BigInt(`${whole}${fraction.padEnd(precision, '0')}`);
    const magnitude = value < 0n ? -value : value;
    if (magnitude > extent) extent = magnitude;
    return value;
  });

  // Keep even the smallest unit nonzero. Only the ratio in [-1, 1]
  // crosses into floating point, never the source decimal.
  const places = extent.toString().length + 8;
  const scale = 10n ** BigInt(places);
  return units.map((value) => {
    if (value === null) return null;
    if (value === 0n) return 0;
    return Number(`${(value * scale) / extent}e-${places}`);
  });
}
