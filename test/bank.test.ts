import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Bank } from '../src/domain/bank.js';
import { isAtmError } from '../src/domain/errors.js';
import { ALICE, BOB, makeBank } from './helpers.js';

describe('Bank.authenticate', () => {
  it('signs in by account number or case-insensitive username', () => {
    const { bank } = makeBank();
    assert.equal(bank.authenticate(ALICE.number, ALICE.pin).ok, true);
    assert.equal(bank.authenticate('ALICE', ALICE.pin).ok, true);
    assert.equal(bank.authenticate(' 2000-0001 ', ALICE.pin).ok, true);
  });

  it('reports unknown accounts', () => {
    const { bank } = makeBank();
    assert.deepEqual(bank.authenticate('nobody', '1111'), { ok: false, reason: 'ACCOUNT_NOT_FOUND' });
  });

  it('counts down remaining attempts and locks after the third wrong PIN', () => {
    const { bank } = makeBank();
    assert.deepEqual(bank.authenticate('alice', '0000'), { ok: false, reason: 'INVALID_PIN', attemptsLeft: 2 });
    assert.deepEqual(bank.authenticate('alice', '0000'), { ok: false, reason: 'INVALID_PIN', attemptsLeft: 1 });

    const third = bank.authenticate('alice', '0000');
    assert.equal(third.ok, false);
    assert.equal(!third.ok && third.reason, 'ACCOUNT_LOCKED');

    // Even the correct PIN is refused while locked.
    const locked = bank.authenticate('alice', ALICE.pin);
    assert.equal(!locked.ok && locked.reason, 'ACCOUNT_LOCKED');
  });

  it('unlocks once the lockout period has passed', () => {
    const { bank, clock } = makeBank();
    for (let i = 0; i < 3; i++) bank.authenticate('alice', '0000');

    clock.advanceMinutes(14);
    assert.equal(bank.authenticate('alice', ALICE.pin).ok, false);

    clock.advanceMinutes(1);
    assert.equal(bank.authenticate('alice', ALICE.pin).ok, true);
    assert.equal(bank.get(ALICE.number).failedPinAttempts, 0);
  });

  it('gives a full set of attempts again after a lock expires', () => {
    const { bank, clock } = makeBank();
    for (let i = 0; i < 3; i++) bank.authenticate('alice', '0000');
    clock.advanceMinutes(16);
    assert.deepEqual(bank.authenticate('alice', '0000'), { ok: false, reason: 'INVALID_PIN', attemptsLeft: 2 });
  });

  it('resets the failure counter after a successful sign-in', () => {
    const { bank } = makeBank();
    bank.authenticate('alice', '0000');
    bank.authenticate('alice', '0000');
    assert.equal(bank.authenticate('alice', ALICE.pin).ok, true);
    assert.deepEqual(bank.authenticate('alice', '0000'), { ok: false, reason: 'INVALID_PIN', attemptsLeft: 2 });
  });

  it('keeps lockouts per account', () => {
    const { bank } = makeBank();
    for (let i = 0; i < 3; i++) bank.authenticate('alice', '0000');
    assert.equal(bank.authenticate('bob', BOB.pin).ok, true);
  });

  it('honours a custom policy', () => {
    const { bank } = makeBank({ policy: { maxPinAttempts: 5 } });
    for (let i = 0; i < 4; i++) bank.authenticate('alice', '0000');
    const result = bank.authenticate('alice', '0000');
    assert.equal(!result.ok && result.reason, 'ACCOUNT_LOCKED');
  });
});

describe('Bank deposits and withdrawals', () => {
  it('deposits increase the balance and are recorded', () => {
    const { bank } = makeBank();
    const tx = bank.deposit(ALICE.number, 2_500);
    assert.equal(bank.get(ALICE.number).balance, 52_500);
    assert.equal(tx.type, 'DEPOSIT');
    assert.equal(tx.amount, 2_500);
    assert.equal(tx.balanceAfter, 52_500);
    assert.match(tx.reference, /^TX\d{6}$/);
  });

  it('rejects non-positive or fractional deposits', () => {
    const { bank } = makeBank();
    for (const amount of [0, -100, 10.5, Number.NaN]) {
      assert.throws(() => bank.deposit(ALICE.number, amount), (e) => isAtmError(e, 'INVALID_AMOUNT'));
    }
    assert.equal(bank.get(ALICE.number).balance, 50_000);
  });

  it('withdrawals decrease the balance', () => {
    const { bank } = makeBank();
    const tx = bank.withdraw(ALICE.number, 20_000);
    assert.equal(tx.balanceAfter, 30_000);
    assert.equal(bank.get(ALICE.number).balance, 30_000);
  });

  it('refuses to overdraw and leaves the balance untouched', () => {
    const { bank } = makeBank();
    assert.throws(() => bank.withdraw(BOB.number, 10_500), (e) => isAtmError(e, 'INSUFFICIENT_FUNDS'));
    assert.equal(bank.get(BOB.number).balance, 10_000);
    assert.equal(bank.get(BOB.number).transactions.length, 0);
  });

  it('allows withdrawing the exact balance', () => {
    const { bank } = makeBank();
    bank.withdraw(BOB.number, 10_000);
    assert.equal(bank.get(BOB.number).balance, 0);
  });

  it('enforces the daily withdrawal limit across transactions', () => {
    const { bank } = makeBank({ balances: [500_000, 0], policy: { dailyWithdrawalLimit: 50_000 } });
    bank.withdraw(ALICE.number, 25_000);
    bank.withdraw(ALICE.number, 20_000);
    assert.equal(bank.remainingDailyLimit(ALICE.number), 5_000);
    assert.throws(
      () => bank.withdraw(ALICE.number, 10_000),
      (e) => isAtmError(e, 'DAILY_LIMIT_EXCEEDED') && e.details['remaining'] === 5_000,
    );
    bank.withdraw(ALICE.number, 5_000);
    assert.equal(bank.remainingDailyLimit(ALICE.number), 0);
  });

  it('resets the daily limit on the next calendar day', () => {
    const { bank, clock } = makeBank({ balances: [500_000, 0], policy: { dailyWithdrawalLimit: 50_000 } });
    bank.withdraw(ALICE.number, 50_000);
    assert.throws(() => bank.withdraw(ALICE.number, 500), (e) => isAtmError(e, 'DAILY_LIMIT_EXCEEDED'));
    clock.set(new Date('2026-01-16T00:01:00'));
    assert.doesNotThrow(() => bank.withdraw(ALICE.number, 50_000));
  });

  it('does not count deposits or transfers towards the withdrawal limit', () => {
    const { bank } = makeBank({ balances: [500_000, 0], policy: { dailyWithdrawalLimit: 10_000 } });
    bank.transfer(ALICE.number, BOB.number, 100_000);
    bank.deposit(ALICE.number, 5_000);
    assert.equal(bank.remainingDailyLimit(ALICE.number), 10_000);
  });
});

describe('Bank.transfer', () => {
  it('moves money between accounts and records both sides', () => {
    const { bank } = makeBank();
    const { debit, credit, recipient } = bank.transfer(ALICE.number, BOB.number, 7_000);

    assert.equal(bank.get(ALICE.number).balance, 43_000);
    assert.equal(bank.get(BOB.number).balance, 17_000);
    assert.equal(recipient.holder, BOB.holder);

    assert.equal(debit.type, 'TRANSFER_OUT');
    assert.equal(debit.counterparty, BOB.number);
    assert.equal(credit.type, 'TRANSFER_IN');
    assert.equal(credit.counterparty, ALICE.number);
    assert.equal(debit.reference, credit.reference, 'both legs share one reference');
  });

  it('is all-or-nothing when funds are insufficient', () => {
    const { bank } = makeBank();
    assert.throws(() => bank.transfer(BOB.number, ALICE.number, 20_000), (e) => isAtmError(e, 'INSUFFICIENT_FUNDS'));
    assert.equal(bank.get(ALICE.number).balance, 50_000);
    assert.equal(bank.get(BOB.number).balance, 10_000);
  });

  it('rejects transfers to the same account or to unknown accounts', () => {
    const { bank } = makeBank();
    assert.throws(() => bank.transfer(ALICE.number, ALICE.number, 100), (e) => isAtmError(e, 'SAME_ACCOUNT'));
    assert.throws(() => bank.transfer(ALICE.number, '99999999', 100), (e) => isAtmError(e, 'ACCOUNT_NOT_FOUND'));
    assert.throws(() => bank.transfer(ALICE.number, BOB.number, 0), (e) => isAtmError(e, 'INVALID_AMOUNT'));
  });
});

describe('Bank.changePin', () => {
  it('changes the PIN when the current PIN is correct', () => {
    const { bank } = makeBank();
    bank.changePin(ALICE.number, ALICE.pin, '7391');
    assert.equal(bank.authenticate('alice', '7391').ok, true);
    assert.equal(bank.authenticate('alice', ALICE.pin).ok, false);
  });

  it('rejects an incorrect current PIN and counts it as a failed attempt', () => {
    const { bank } = makeBank();
    assert.throws(
      () => bank.changePin(ALICE.number, '0000', '7391'),
      (e) => isAtmError(e, 'INVALID_PIN') && e.details['attemptsLeft'] === 2,
    );
    assert.throws(() => bank.changePin(ALICE.number, '0000', '7391'), (e) => isAtmError(e, 'INVALID_PIN'));
    assert.throws(() => bank.changePin(ALICE.number, '0000', '7391'), (e) => isAtmError(e, 'ACCOUNT_LOCKED'));
    assert.equal(bank.authenticate('alice', ALICE.pin).ok, false, 'account is now locked');
  });

  it('rejects weak, malformed and unchanged PINs without changing anything', () => {
    const { bank } = makeBank();
    assert.throws(() => bank.changePin(ALICE.number, ALICE.pin, '1234'), (e) => isAtmError(e, 'WEAK_PIN'));
    assert.throws(() => bank.changePin(ALICE.number, ALICE.pin, '12'), (e) => isAtmError(e, 'INVALID_PIN_FORMAT'));
    assert.throws(() => bank.changePin(ALICE.number, ALICE.pin, ALICE.pin), (e) => isAtmError(e, 'SAME_PIN'));
    assert.equal(bank.authenticate('alice', ALICE.pin).ok, true);
  });
});

describe('Bank snapshots', () => {
  it('round-trips balances, PINs, lockouts, history and the reference sequence', () => {
    const { bank, clock } = makeBank();
    bank.withdraw(ALICE.number, 1_000);
    bank.transfer(ALICE.number, BOB.number, 2_000);
    bank.authenticate('bob', '0000');

    const json = JSON.parse(JSON.stringify(bank.toSnapshot()));
    assert.ok(!JSON.stringify(json).includes(ALICE.pin), 'PINs are not stored in plain text');

    const restored = Bank.fromSnapshot(json, { clock: clock.now });
    assert.equal(restored.get(ALICE.number).balance, 47_000);
    assert.equal(restored.get(BOB.number).balance, 12_000);
    assert.equal(restored.get(ALICE.number).transactions.length, 2);
    assert.equal(restored.get(BOB.number).failedPinAttempts, 1);
    assert.equal(restored.authenticate('alice', ALICE.pin).ok, true);
    assert.equal(restored.deposit(BOB.number, 100).reference, 'TX000003');
  });
});
