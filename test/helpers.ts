import { Bank, type BankPolicy } from '../src/domain/bank.js';

/** A controllable clock for deterministic time-based tests. */
export function fakeClock(start = new Date('2026-01-15T10:00:00')) {
  let now = new Date(start);
  return {
    now: () => new Date(now),
    advanceMinutes(minutes: number) {
      now = new Date(now.getTime() + minutes * 60_000);
    },
    set(date: Date) {
      now = new Date(date);
    },
  };
}

export const ALICE = { number: '20000001', holder: 'Alice Ahmed', username: 'alice', pin: '4826' };
export const BOB = { number: '20000002', holder: 'Bob Baig', username: 'bob', pin: '9157' };

export function makeBank(options: { balances?: [number, number]; policy?: Partial<BankPolicy> } = {}) {
  const clock = fakeClock();
  const [a = 50_000, b = 10_000] = options.balances ?? [];
  const bank = Bank.withAccounts(
    [
      { ...ALICE, balance: a },
      { ...BOB, balance: b },
    ],
    { clock: clock.now, ...(options.policy ? { policy: options.policy } : {}) },
  );
  return { bank, clock };
}
