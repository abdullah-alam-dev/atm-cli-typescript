import { Bank, type BankOptions } from './bank.js';

export interface DemoAccount {
  number: string;
  holder: string;
  username: string;
  pin: string;
  openingBalance: number;
}

/**
 * Demo customers available on first run (and after `--reset`).
 * Abdullah keeps the PIN from the original hard-coded assignment: 67825.
 */
export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  { number: '10012345', holder: 'Abdullah Alam', username: 'abdullah', pin: '67825', openingBalance: 150_000 },
  { number: '10023456', holder: 'Ayesha Khan', username: 'ayesha', pin: '2580', openingBalance: 85_000 },
  { number: '10034567', holder: 'Bilal Ahmed', username: 'bilal', pin: '7391', openingBalance: 12_500 },
];

/** Builds a fresh bank whose accounts start with an opening deposit on record. */
export function createDemoBank(options: Omit<BankOptions, 'sequence'> = {}): Bank {
  const bank = Bank.withAccounts(
    DEMO_ACCOUNTS.map(({ number, holder, username, pin }) => ({ number, holder, username, pin })),
    options,
  );
  for (const { number, openingBalance } of DEMO_ACCOUNTS) {
    bank.deposit(number, openingBalance);
  }
  return bank;
}
