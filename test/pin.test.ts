import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isAtmError } from '../src/domain/errors.js';
import { assertAcceptablePin, hashPin, isPinFormatValid, isWeakPin, verifyPin } from '../src/domain/pin.js';

describe('PIN hashing', () => {
  it('never stores the PIN in plain text and verifies correctly', () => {
    const stored = hashPin('4826');
    assert.ok(!stored.hash.includes('4826'));
    assert.equal(verifyPin('4826', stored), true);
    assert.equal(verifyPin('4827', stored), false);
  });

  it('salts each hash so equal PINs produce different hashes', () => {
    assert.notEqual(hashPin('4826').hash, hashPin('4826').hash);
  });
});

describe('PIN rules', () => {
  it('accepts 4 to 6 digits only', () => {
    assert.equal(isPinFormatValid('4826'), true);
    assert.equal(isPinFormatValid('67825'), true);
    assert.equal(isPinFormatValid('482615'), true);
    assert.equal(isPinFormatValid('482'), false);
    assert.equal(isPinFormatValid('4826157'), false);
    assert.equal(isPinFormatValid('48a6'), false);
  });

  it('flags repeated and sequential PINs as weak', () => {
    for (const pin of ['0000', '1111', '1234', '4321', '56789', '987654']) {
      assert.equal(isWeakPin(pin), true, pin);
    }
    for (const pin of ['4826', '1243', '2580', '67825']) {
      assert.equal(isWeakPin(pin), false, pin);
    }
  });

  it('assertAcceptablePin reports the specific problem', () => {
    assert.throws(() => assertAcceptablePin('12'), (e) => isAtmError(e, 'INVALID_PIN_FORMAT'));
    assert.throws(() => assertAcceptablePin('1234'), (e) => isAtmError(e, 'WEAK_PIN'));
    assert.doesNotThrow(() => assertAcceptablePin('4826'));
  });
});
