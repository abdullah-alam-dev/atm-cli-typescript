import { AtmError } from './errors.js';
import { assertValidAmount, formatPKR } from './money.js';
import { hashPin, verifyPin, type PinHash } from './pin.js';
import type { AccountSnapshot, Transaction, TransactionType } from './types.js';

/** Keeps the persisted history bounded; a mini statement only needs the tail. */
export const MAX_HISTORY = 200;

export interface NewAccount {
  number: string;
  holder: string;
  username: string;
  pin: string;
  balance?: number;
}

/**
 * A single bank account. It owns its balance, PIN hash, lockout state and
 * transaction history, and guarantees the balance can never go negative.
 * It knows nothing about ATMs, terminals or files.
 */
export class Account {
  readonly number: string;
  readonly holder: string;
  readonly username: string;

  #balance: number;
  #pin: PinHash;
  #failedPinAttempts: number;
  #lockedUntil: Date | null;
  #transactions: Transaction[];

  private constructor(snapshot: AccountSnapshot) {
    this.number = snapshot.number;
    this.holder = snapshot.holder;
    this.username = snapshot.username;
    this.#balance = snapshot.balance;
    this.#pin = { ...snapshot.pin };
    this.#failedPinAttempts = snapshot.failedPinAttempts;
    this.#lockedUntil = snapshot.lockedUntil ? new Date(snapshot.lockedUntil) : null;
    this.#transactions = [...snapshot.transactions];
  }

  static open({ number, holder, username, pin, balance = 0 }: NewAccount): Account {
    if (!Number.isSafeInteger(balance) || balance < 0) {
      throw new AtmError('INVALID_AMOUNT', 'Opening balance must be a non-negative whole number.');
    }
    return new Account({
      number,
      holder,
      username: username.toLowerCase(),
      balance,
      pin: hashPin(pin),
      failedPinAttempts: 0,
      lockedUntil: null,
      transactions: [],
    });
  }

  static fromSnapshot(snapshot: AccountSnapshot): Account {
    return new Account(snapshot);
  }

  get balance(): number {
    return this.#balance;
  }

  get failedPinAttempts(): number {
    return this.#failedPinAttempts;
  }

  get lockedUntil(): Date | null {
    return this.#lockedUntil;
  }

  /** `****2345` style masking for receipts. */
  get maskedNumber(): string {
    return `****${this.number.slice(-4)}`;
  }

  get transactions(): readonly Transaction[] {
    return this.#transactions;
  }

  isLocked(now: Date): boolean {
    return this.#lockedUntil !== null && this.#lockedUntil.getTime() > now.getTime();
  }

  checkPin(pin: string): boolean {
    return verifyPin(pin, this.#pin);
  }

  setPin(pin: string): void {
    this.#pin = hashPin(pin);
  }

  /** Records a wrong PIN; returns the number of consecutive failures. */
  registerFailedPin(): number {
    this.#failedPinAttempts += 1;
    return this.#failedPinAttempts;
  }

  lockUntil(until: Date): void {
    this.#lockedUntil = until;
  }

  clearFailedPins(): void {
    this.#failedPinAttempts = 0;
    this.#lockedUntil = null;
  }

  credit(amount: number, type: TransactionType, meta: TransactionMeta): Transaction {
    assertValidAmount(amount);
    this.#balance += amount;
    return this.#record(type, amount, meta);
  }

  debit(amount: number, type: TransactionType, meta: TransactionMeta): Transaction {
    assertValidAmount(amount);
    if (amount > this.#balance) {
      throw new AtmError(
        'INSUFFICIENT_FUNDS',
        `Insufficient funds. Available balance is ${formatPKR(this.#balance)}.`,
        { balance: this.#balance, requested: amount },
      );
    }
    this.#balance -= amount;
    return this.#record(type, amount, meta);
  }

  /** Total cash withdrawn on the same local calendar day as `day`. */
  withdrawnOn(day: Date): number {
    const key = day.toDateString();
    return this.#transactions
      .filter((t) => t.type === 'WITHDRAWAL' && new Date(t.timestamp).toDateString() === key)
      .reduce((sum, t) => sum + t.amount, 0);
  }

  /** Most recent transactions first. */
  recentTransactions(limit: number): Transaction[] {
    return this.#transactions.slice(-limit).reverse();
  }

  toSnapshot(): AccountSnapshot {
    return {
      number: this.number,
      holder: this.holder,
      username: this.username,
      balance: this.#balance,
      pin: { ...this.#pin },
      failedPinAttempts: this.#failedPinAttempts,
      lockedUntil: this.#lockedUntil ? this.#lockedUntil.toISOString() : null,
      transactions: [...this.#transactions],
    };
  }

  #record(type: TransactionType, amount: number, meta: TransactionMeta): Transaction {
    const transaction: Transaction = {
      reference: meta.reference,
      type,
      amount,
      balanceAfter: this.#balance,
      timestamp: meta.at.toISOString(),
      ...(meta.counterparty !== undefined ? { counterparty: meta.counterparty } : {}),
    };
    this.#transactions.push(transaction);
    if (this.#transactions.length > MAX_HISTORY) {
      this.#transactions.splice(0, this.#transactions.length - MAX_HISTORY);
    }
    return transaction;
  }
}

export interface TransactionMeta {
  reference: string;
  at: Date;
  counterparty?: string;
}
