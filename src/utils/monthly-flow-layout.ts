import type { DecimalString } from '~/types/http';
import type { MonthlyFlowReport, MonthlyFlowSection } from '~/types/report';

export function getMonthlyFlowLayout(report: MonthlyFlowReport) {
  const { income, expenses, netFlow } = report;
  const amounts = [
    income.total,
    expenses.total,
    netFlow,
    ...income.categories.map(({ amount }) => amount),
    ...expenses.categories.map(({ amount }) => amount),
  ];
  const precision = amounts.reduce(
    (max, amount) => Math.max(max, amount.split('.')[1]?.length ?? 0),
    0,
  );

  // Align decimal places only for geometry. Never round the API amounts or
  // reconstruct section totals from their categories.
  function units(amount: DecimalString) {
    const [whole, fraction = ''] = amount.split('.');
    return BigInt(`${whole}${fraction.padEnd(precision, '0')}`);
  }

  function bars(section: MonthlyFlowSection) {
    const total = units(section.total);
    const values = section.categories.map(({ amount }) => units(amount));
    // Corrections make shares of the total misleading. Compare magnitudes
    // against the largest bar instead and distinguish reversals visually.
    const reference =
      total > 0n && values.every((value) => value >= 0n)
        ? total
        : values.reduce((max, value) => {
            const magnitude = value < 0n ? -value : value;
            return magnitude > max ? magnitude : max;
          }, 0n);

    return values.map((value) => ({
      negative: value < 0n,
      width: ratio(value < 0n ? -value : value, reference) * 100,
    }));
  }

  const net = units(netFlow);
  const reference = units(net < 0n ? expenses.total : income.total);
  const compatible =
    reference > 0n &&
    [income, expenses].every(
      (section) =>
        units(section.total) >= 0n &&
        section.categories.every(({ amount }) => units(amount) >= 0n),
    );

  return {
    precision,
    income: bars(income),
    expense: bars(expenses),
    sankey: compatible
      ? {
          deficit: net < 0n,
          width: (amount: DecimalString) => ratio(units(amount), reference),
        }
      : null,
  };
}

function ratio(value: bigint, reference: bigint) {
  if (!reference || !value) return 0;
  // Only the dimensionless ratio becomes a number. Keep small flows nonzero
  // even when a large household total dwarfs the category.
  const places = reference.toString().length + 8;
  const scaled = (value * 10n ** BigInt(places)) / reference;
  return Number(`${scaled}e-${places}`);
}
