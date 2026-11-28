import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isAtmError } from '../src/domain/errors.js';
import { breakdownNotes, formatPKR, parseAmount } from '../src/domain/money.js';

describe('formatPKR', () => {
  it('formats whole rupees with thousands separators', () => {
    const text = formatPKR(150_000);
    assert.match(text, /150,000/);
    assert.match(text, /Rs|PKR/);
    assert.ok(!text.includes(' '), 'non-breaking spaces are normalised');
  });
});

describe('breakdownNotes', () => {
  const notes = [5000, 1000, 500];

  it('uses the fewest notes possible', () => {
    assert.deepEqual(breakdownNotes(7500, notes), [
      { note: 5000, count: 1 },
      { note: 1000, count: 2 },
      { note: 500, count: 1 },
    ]);
    assert.deepEqual(breakdownNotes(25_000, notes), [{ note: 5000, count: 5 }]);
  });

  it('works regardless of denomination order', () => {
    assert.deepEqual(breakdownNotes(1500, [500, 5000, 1000]), [
      { note: 1000, count: 1 },
      { note: 500, count: 1 },
    ]);
  });

  it('rejects amounts that cannot be dispensed', () => {
    assert.throws(() => breakdownNotes(750, notes), (e) => isAtmError(e, 'INVALID_DENOMINATION'));
    assert.throws(() => breakdownNotes(0, notes), (e) => isAtmError(e, 'INVALID_AMOUNT'));
    assert.throws(() => breakdownNotes(-500, notes), (e) => isAtmError(e, 'INVALID_AMOUNT'));
    assert.throws(() => breakdownNotes(500.5, notes), (e) => isAtmError(e, 'INVALID_AMOUNT'));
  });
});

describe('parseAmount', () => {
  it('accepts plain, comma-separated and Rs-prefixed amounts', () => {
    assert.equal(parseAmount('5000'), 5000);
    assert.equal(parseAmount(' 5,000 '), 5000);
    assert.equal(parseAmount('Rs 12,500'), 12_500);
    assert.equal(parseAmount('rs.700'), 700);
  });

  it('rejects anything that is not a positive whole number', () => {
    for (const input of ['', 'abc', '-500', '12.5', '0', '1e5', '5 000']) {
      assert.equal(parseAmount(input), null, input);
    }
  });
});
