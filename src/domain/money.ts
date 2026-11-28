import { AtmError } from './errors.js';

const pkr = new Intl.NumberFormat('en-PK', {
  style: 'currency',
  currency: 'PKR',
  maximumFractionDigits: 0,
});

/** Formats whole rupees as Pakistani currency, e.g. `Rs 150,000`. */
export function formatPKR(amount: number): string {
  // ICU separates the symbol with a non-breaking space; normalise it so
  // terminal column widths stay predictable.
  return pkr.format(amount).replace(/ /g, ' ');
}

/** Throws unless `amount` is a positive whole number of rupees. */
export function assertValidAmount(amount: number): void {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new AtmError('INVALID_AMOUNT', 'Amount must be a positive whole number of rupees.', {
      amount,
    });
  }
}

export interface NoteBundle {
  readonly note: number;
  readonly count: number;
}

/**
 * Splits `amount` into the fewest notes possible using the given
 * denominations. Greedy is optimal here because each denomination divides the
 * next larger one (500 | 1000 | 5000), which is how real ATM cassettes are set up.
 */
export function breakdownNotes(amount: number, denominations: readonly number[]): NoteBundle[] {
  assertValidAmount(amount);
  const sorted = [...denominations].sort((a, b) => b - a);
  const smallest = sorted[sorted.length - 1];
  if (smallest === undefined || amount % smallest !== 0) {
    throw new AtmError(
      'INVALID_DENOMINATION',
      `Amount must be a multiple of ${formatPKR(smallest ?? 0)}.`,
      { amount, smallest },
    );
  }

  const bundles: NoteBundle[] = [];
  let remaining = amount;
  for (const note of sorted) {
    const count = Math.floor(remaining / note);
    if (count > 0) {
      bundles.push({ note, count });
      remaining -= count * note;
    }
  }
  return bundles;
}

/**
 * Parses user-typed amounts such as `5000`, `5,000` or `Rs 5,000`.
 * Returns `null` for anything that is not a positive whole number.
 */
export function parseAmount(input: string): number | null {
  const cleaned = input.trim().replace(/^rs\.?\s*/i, '').replace(/,/g, '');
  if (!/^\d+$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}
