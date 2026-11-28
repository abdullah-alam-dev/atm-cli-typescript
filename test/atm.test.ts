import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Atm } from '../src/domain/atm.js';
import { isAtmError } from '../src/domain/errors.js';
import { ALICE, BOB, makeBank } from './helpers.js';

function signedInAtm(options: Parameters<typeof makeBank>[0] = {}) {
  const { bank, clock } = makeBank(options);
  const atm = new Atm(bank);
  assert.equal(atm.login('alice', ALICE.pin).ok, true);
  return { atm, bank, clock };
}

describe('Atm sessions', () => {
  it('requires a signed-in customer for every operation', () => {
    const { bank } = makeBank();
    const atm = new Atm(bank);
    const notSignedIn = (e: unknown) => isAtmError(e, 'NOT_AUTHENTICATED');
    assert.throws(() => atm.balance(), notSignedIn);
    assert.throws(() => atm.withdraw(500), notSignedIn);
    assert.throws(() => atm.deposit(500), notSignedIn);
    assert.throws(() => atm.transfer(BOB.number, 500), notSignedIn);
    assert.throws(() => atm.miniStatement(), notSignedIn);
    assert.throws(() => atm.changePin(ALICE.pin, '7391'), notSignedIn);
  });

  it('starts a session on login and ends it on logout', () => {
    const { atm } = signedInAtm();
    assert.equal(atm.isAuthenticated, true);
    assert.equal(atm.customer.holder, ALICE.holder);
    assert.equal(atm.customer.maskedNumber, '****0001');
    atm.logout();
    assert.equal(atm.isAuthenticated, false);
  });

  it('a failed login does not leave a previous session open', () => {
    const { atm } = signedInAtm();
    assert.equal(atm.login('bob', '0000').ok, false);
    assert.equal(atm.isAuthenticated, false);
  });
});

describe('Atm.withdraw', () => {
  it('dispenses the amount with a note breakdown', () => {
    const { atm } = signedInAtm();
    const { transaction, notes } = atm.withdraw(16_500);
    assert.deepEqual(notes, [
      { note: 5000, count: 3 },
      { note: 1000, count: 1 },
      { note: 500, count: 1 },
    ]);
    assert.equal(transaction.balanceAfter, 33_500);
    assert.equal(atm.balance(), 33_500);
  });

  it('only accepts multiples of the smallest note', () => {
    const { atm } = signedInAtm();
    assert.throws(() => atm.withdraw(1_250), (e) => isAtmError(e, 'INVALID_DENOMINATION'));
    assert.equal(atm.balance(), 50_000);
  });

  it('caps a single withdrawal at the machine limit', () => {
    const { atm } = signedInAtm();
    assert.throws(() => atm.withdraw(25_500), (e) => isAtmError(e, 'LIMIT_EXCEEDED'));
    assert.doesNotThrow(() => atm.withdraw(25_000));
  });

  it('surfaces insufficient funds and the daily limit from the bank', () => {
    const { atm } = signedInAtm({ balances: [3_000, 0] });
    assert.throws(() => atm.withdraw(5_000), (e) => isAtmError(e, 'INSUFFICIENT_FUNDS'));

    const rich = signedInAtm({ balances: [1_000_000, 0], policy: { dailyWithdrawalLimit: 30_000 } }).atm;
    rich.withdraw(25_000);
    assert.equal(rich.remainingDailyLimit(), 5_000);
    assert.throws(() => rich.withdraw(10_000), (e) => isAtmError(e, 'DAILY_LIMIT_EXCEEDED'));
  });

  it('offers fast cash presets that are all dispensable', () => {
    const { atm } = signedInAtm({ balances: [1_000_000, 0] });
    for (const amount of atm.config.fastCash) {
      assert.doesNotThrow(() => atm.previewWithdrawal(amount), String(amount));
    }
  });
});

describe('Atm.deposit', () => {
  it('accepts multiples of Rs 100 up to the machine limit', () => {
    const { atm } = signedInAtm();
    assert.equal(atm.deposit(2_300).balanceAfter, 52_300);
    assert.throws(() => atm.deposit(2_350), (e) => isAtmError(e, 'INVALID_DENOMINATION'));
    assert.throws(() => atm.deposit(500_100), (e) => isAtmError(e, 'LIMIT_EXCEEDED'));
    assert.throws(() => atm.deposit(0), (e) => isAtmError(e, 'INVALID_AMOUNT'));
    assert.equal(atm.balance(), 52_300);
  });
});

describe('Atm.transfer', () => {
  it('looks up the recipient by username or account number', () => {
    const { atm } = signedInAtm();
    assert.deepEqual(atm.findRecipient('bob'), { number: BOB.number, holder: BOB.holder });
    assert.deepEqual(atm.findRecipient(BOB.number), { number: BOB.number, holder: BOB.holder });
    assert.throws(() => atm.findRecipient('alice'), (e) => isAtmError(e, 'SAME_ACCOUNT'));
    assert.throws(() => atm.findRecipient('zed'), (e) => isAtmError(e, 'ACCOUNT_NOT_FOUND'));
  });

  it('transfers from the signed-in account', () => {
    const { atm, bank } = signedInAtm();
    atm.transfer(BOB.number, 5_000);
    assert.equal(atm.balance(), 45_000);
    assert.equal(bank.get(BOB.number).balance, 15_000);
  });

  it('caps a single transfer at the machine limit', () => {
    const { atm } = signedInAtm({ balances: [1_000_000, 0] });
    assert.throws(() => atm.transfer(BOB.number, 250_001), (e) => isAtmError(e, 'LIMIT_EXCEEDED'));
  });
});

describe('Atm.changePin', () => {
  it('changes the PIN for the signed-in customer', () => {
    const { atm } = signedInAtm();
    atm.changePin(ALICE.pin, '7391');
    atm.logout();
    assert.equal(atm.login('alice', '7391').ok, true);
  });

  it('ends the session when wrong PINs lock the account', () => {
    const { atm } = signedInAtm();
    assert.throws(() => atm.changePin('0000', '7391'), (e) => isAtmError(e, 'INVALID_PIN'));
    assert.throws(() => atm.changePin('0000', '7391'), (e) => isAtmError(e, 'INVALID_PIN'));
    assert.equal(atm.isAuthenticated, true);
    assert.throws(() => atm.changePin('0000', '7391'), (e) => isAtmError(e, 'ACCOUNT_LOCKED'));
    assert.equal(atm.isAuthenticated, false);
  });
});

describe('Atm.miniStatement', () => {
  it('lists the most recent transactions first, with timestamps', () => {
    const { atm, clock } = signedInAtm();
    atm.deposit(1_000);
    clock.advanceMinutes(5);
    atm.withdraw(500);
    clock.advanceMinutes(5);
    atm.transfer(BOB.number, 200);

    const statement = atm.miniStatement();
    assert.deepEqual(
      statement.map((t) => t.type),
      ['TRANSFER_OUT', 'WITHDRAWAL', 'DEPOSIT'],
    );
    const newest = Date.parse(statement[0]?.timestamp ?? '');
    const oldest = Date.parse(statement[2]?.timestamp ?? '');
    assert.equal(newest - oldest, 10 * 60_000);
  });

  it('respects the limit', () => {
    const { atm } = signedInAtm();
    for (let i = 0; i < 12; i++) atm.deposit(100);
    assert.equal(atm.miniStatement(10).length, 10);
    assert.equal(atm.miniStatement(5).length, 5);
  });
});
