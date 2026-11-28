import type { Account } from './account.js';
import type { AuthResult, Bank, TransferReceipt } from './bank.js';
import { AtmError } from './errors.js';
import { assertValidAmount, breakdownNotes, formatPKR, type NoteBundle } from './money.js';
import type { Transaction } from './types.js';

export interface AtmConfig {
  /** Terminal identifier printed on receipts. */
  id: string;
  location: string;
  /** Notes loaded in the cash cassettes, in rupees. */
  denominations: readonly number[];
  /** Preset amounts offered on the Fast Cash screen. */
  fastCash: readonly number[];
  maxWithdrawalPerTransaction: number;
  maxDepositPerTransaction: number;
  /** Smallest unit accepted by the deposit slot. */
  depositMultiple: number;
  maxTransferPerTransaction: number;
}

export const DEFAULT_ATM_CONFIG: AtmConfig = {
  id: 'SMIT-ATM-0042',
  location: 'Saylani Welfare, Bahadurabad, Karachi',
  denominations: [5000, 1000, 500],
  fastCash: [1000, 2000, 5000, 10000, 15000, 25000],
  maxWithdrawalPerTransaction: 25_000,
  maxDepositPerTransaction: 500_000,
  depositMultiple: 100,
  maxTransferPerTransaction: 250_000,
};

export interface WithdrawalResult {
  readonly transaction: Transaction;
  readonly notes: NoteBundle[];
}

/** Read-only view of the signed-in customer, safe to hand to the UI. */
export interface CustomerView {
  readonly number: string;
  readonly maskedNumber: string;
  readonly holder: string;
  readonly balance: number;
}

/**
 * The ATM is a session on top of the bank: one customer at a time, with
 * machine-level rules (note denominations, per-transaction caps). Every
 * operation requires an authenticated session.
 */
export class Atm {
  readonly config: AtmConfig;
  readonly #bank: Bank;
  #session: Account | null = null;

  constructor(bank: Bank, config: Partial<AtmConfig> = {}) {
    this.#bank = bank;
    this.config = { ...DEFAULT_ATM_CONFIG, ...config };
  }

  get isAuthenticated(): boolean {
    return this.#session !== null;
  }

  get customer(): CustomerView {
    const account = this.#requireSession();
    return {
      number: account.number,
      maskedNumber: account.maskedNumber,
      holder: account.holder,
      balance: account.balance,
    };
  }

  now(): Date {
    return this.#bank.now();
  }

  login(identifier: string, pin: string): AuthResult {
    this.#session = null;
    const result = this.#bank.authenticate(identifier, pin);
    if (result.ok) this.#session = result.account;
    return result;
  }

  logout(): void {
    this.#session = null;
  }

  balance(): number {
    return this.#requireSession().balance;
  }

  remainingDailyLimit(): number {
    return this.#bank.remainingDailyLimit(this.#requireSession().number);
  }

  /** Validates an amount against machine rules without dispensing anything. */
  previewWithdrawal(amount: number): NoteBundle[] {
    this.#requireSession();
    assertValidAmount(amount);
    if (amount > this.config.maxWithdrawalPerTransaction) {
      throw new AtmError(
        'LIMIT_EXCEEDED',
        `This ATM dispenses at most ${formatPKR(this.config.maxWithdrawalPerTransaction)} per transaction.`,
        { max: this.config.maxWithdrawalPerTransaction },
      );
    }
    return breakdownNotes(amount, this.config.denominations);
  }

  withdraw(amount: number): WithdrawalResult {
    const account = this.#requireSession();
    const notes = this.previewWithdrawal(amount);
    const transaction = this.#bank.withdraw(account.number, amount);
    return { transaction, notes };
  }

  deposit(amount: number): Transaction {
    const account = this.#requireSession();
    assertValidAmount(amount);
    if (amount % this.config.depositMultiple !== 0) {
      throw new AtmError(
        'INVALID_DENOMINATION',
        `Deposits must be in multiples of ${formatPKR(this.config.depositMultiple)}.`,
      );
    }
    if (amount > this.config.maxDepositPerTransaction) {
      throw new AtmError(
        'LIMIT_EXCEEDED',
        `Maximum deposit is ${formatPKR(this.config.maxDepositPerTransaction)} per transaction.`,
      );
    }
    return this.#bank.deposit(account.number, amount);
  }

  /** Looks up a transfer recipient so the customer can confirm the name first. */
  findRecipient(identifier: string): { number: string; holder: string } {
    const account = this.#requireSession();
    const recipient = this.#bank.find(identifier);
    if (!recipient) throw new AtmError('ACCOUNT_NOT_FOUND', 'Recipient account not found.');
    if (recipient.number === account.number) {
      throw new AtmError('SAME_ACCOUNT', 'You cannot transfer money to your own account.');
    }
    return { number: recipient.number, holder: recipient.holder };
  }

  transfer(toAccountNumber: string, amount: number): TransferReceipt {
    const account = this.#requireSession();
    assertValidAmount(amount);
    if (amount > this.config.maxTransferPerTransaction) {
      throw new AtmError(
        'LIMIT_EXCEEDED',
        `Maximum transfer is ${formatPKR(this.config.maxTransferPerTransaction)} per transaction.`,
      );
    }
    return this.#bank.transfer(account.number, toAccountNumber, amount);
  }

  /** On a lockout the session is terminated, like an ATM retaining the card. */
  changePin(currentPin: string, newPin: string): void {
    const account = this.#requireSession();
    try {
      this.#bank.changePin(account.number, currentPin, newPin);
    } catch (error) {
      if (error instanceof AtmError && error.code === 'ACCOUNT_LOCKED') this.logout();
      throw error;
    }
  }

  miniStatement(limit = 10): Transaction[] {
    return this.#requireSession().recentTransactions(limit);
  }

  #requireSession(): Account {
    if (!this.#session) {
      throw new AtmError('NOT_AUTHENTICATED', 'Please sign in first.');
    }
    return this.#session;
  }
}
