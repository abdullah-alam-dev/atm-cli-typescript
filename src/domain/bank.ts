import { Account, type NewAccount, type TransactionMeta } from './account.js';
import { AtmError } from './errors.js';
import { assertValidAmount, formatPKR } from './money.js';
import { assertAcceptablePin } from './pin.js';
import { systemClock, type BankSnapshot, type Clock, type Transaction } from './types.js';

export interface BankPolicy {
  /** Consecutive wrong PINs before the account is locked. */
  maxPinAttempts: number;
  /** How long a lock lasts. */
  lockoutMinutes: number;
  /** Maximum cash that can be withdrawn per account per calendar day. */
  dailyWithdrawalLimit: number;
}

export const DEFAULT_POLICY: BankPolicy = {
  maxPinAttempts: 3,
  lockoutMinutes: 15,
  dailyWithdrawalLimit: 100_000,
};

export type AuthResult =
  | { ok: true; account: Account }
  | { ok: false; reason: 'ACCOUNT_NOT_FOUND' }
  | { ok: false; reason: 'INVALID_PIN'; attemptsLeft: number }
  | { ok: false; reason: 'ACCOUNT_LOCKED'; lockedUntil: Date };

type PinFailure = Extract<AuthResult, { reason: 'INVALID_PIN' | 'ACCOUNT_LOCKED' }>;

export interface BankOptions {
  policy?: Partial<BankPolicy>;
  clock?: Clock;
  /** Last used transaction sequence number (restored from a snapshot). */
  sequence?: number;
}

export interface TransferReceipt {
  readonly debit: Transaction;
  readonly credit: Transaction;
  readonly recipient: Account;
}

/**
 * The bank is the system of record: it looks accounts up, authenticates them,
 * applies account-level rules (lockout, daily limit) and moves money.
 * Pure in-memory logic; persistence is handled elsewhere via snapshots.
 */
export class Bank {
  readonly policy: BankPolicy;
  readonly #accounts = new Map<string, Account>();
  readonly #clock: Clock;
  #sequence: number;

  constructor(accounts: Iterable<Account>, options: BankOptions = {}) {
    this.policy = { ...DEFAULT_POLICY, ...options.policy };
    this.#clock = options.clock ?? systemClock;
    this.#sequence = options.sequence ?? 0;
    for (const account of accounts) this.#accounts.set(account.number, account);
  }

  static withAccounts(accounts: readonly NewAccount[], options?: BankOptions): Bank {
    return new Bank(
      accounts.map((a) => Account.open(a)),
      options,
    );
  }

  static fromSnapshot(snapshot: BankSnapshot, options: Omit<BankOptions, 'sequence'> = {}): Bank {
    return new Bank(
      snapshot.accounts.map((a) => Account.fromSnapshot(a)),
      { ...options, sequence: snapshot.sequence },
    );
  }

  now(): Date {
    return this.#clock();
  }

  /** Finds an account by account number (spaces/dashes ignored) or case-insensitive username. */
  find(identifier: string): Account | undefined {
    const key = identifier.trim();
    if (key === '') return undefined;
    const byNumber = this.#accounts.get(key.replace(/[\s-]/g, ''));
    if (byNumber) return byNumber;
    const username = key.toLowerCase();
    for (const account of this.#accounts.values()) {
      if (account.username === username) return account;
    }
    return undefined;
  }

  get(accountNumber: string): Account {
    const account = this.#accounts.get(accountNumber);
    if (!account) throw new AtmError('ACCOUNT_NOT_FOUND', 'Account not found.');
    return account;
  }

  authenticate(identifier: string, pin: string): AuthResult {
    const account = this.find(identifier);
    if (!account) return { ok: false, reason: 'ACCOUNT_NOT_FOUND' };

    const now = this.now();
    const lockedUntil = account.lockedUntil;
    if (lockedUntil !== null && account.isLocked(now)) {
      return { ok: false, reason: 'ACCOUNT_LOCKED', lockedUntil };
    }
    if (lockedUntil !== null) {
      // The previous lock has expired: start again with a clean slate.
      account.clearFailedPins();
    }

    if (account.checkPin(pin)) {
      account.clearFailedPins();
      return { ok: true, account };
    }
    return this.#failPin(account, now);
  }

  deposit(accountNumber: string, amount: number): Transaction {
    const account = this.get(accountNumber);
    return account.credit(amount, 'DEPOSIT', this.#meta(this.now()));
  }

  withdraw(accountNumber: string, amount: number): Transaction {
    assertValidAmount(amount);
    const account = this.get(accountNumber);
    const now = this.now();
    const remaining = this.#remainingDailyLimit(account, now);
    if (amount > remaining) {
      throw new AtmError(
        'DAILY_LIMIT_EXCEEDED',
        `Daily withdrawal limit is ${formatPKR(this.policy.dailyWithdrawalLimit)}. ` +
          `You can withdraw up to ${formatPKR(remaining)} more today.`,
        { remaining },
      );
    }
    return account.debit(amount, 'WITHDRAWAL', this.#meta(now));
  }

  /** How much more cash this account may withdraw today. */
  remainingDailyLimit(accountNumber: string): number {
    return this.#remainingDailyLimit(this.get(accountNumber), this.now());
  }

  transfer(fromNumber: string, toNumber: string, amount: number): TransferReceipt {
    assertValidAmount(amount);
    const from = this.get(fromNumber);
    const to = this.get(toNumber);
    if (from.number === to.number) {
      throw new AtmError('SAME_ACCOUNT', 'You cannot transfer money to the same account.');
    }
    // Debit first: if it throws (insufficient funds) nothing has changed.
    const meta = this.#meta(this.now(), to.number);
    const debit = from.debit(amount, 'TRANSFER_OUT', meta);
    const credit = to.credit(amount, 'TRANSFER_IN', { ...meta, counterparty: from.number });
    return { debit, credit, recipient: to };
  }

  /**
   * Changes the PIN after re-verifying the current one. A wrong current PIN
   * counts towards the lockout, exactly like a failed login.
   */
  changePin(accountNumber: string, currentPin: string, newPin: string): void {
    const account = this.get(accountNumber);
    const now = this.now();
    if (account.isLocked(now)) {
      throw new AtmError('ACCOUNT_LOCKED', 'Account is locked.', {
        lockedUntil: account.lockedUntil,
      });
    }
    if (!account.checkPin(currentPin)) {
      const failure = this.#failPin(account, now);
      if (failure.reason === 'ACCOUNT_LOCKED') {
        throw new AtmError(
          'ACCOUNT_LOCKED',
          'Too many incorrect PIN attempts. Your account has been locked.',
          { lockedUntil: failure.lockedUntil },
        );
      }
      throw new AtmError(
        'INVALID_PIN',
        `Current PIN is incorrect. ${failure.attemptsLeft} attempt(s) left.`,
        { attemptsLeft: failure.attemptsLeft },
      );
    }
    account.clearFailedPins();
    assertAcceptablePin(newPin);
    if (newPin === currentPin) {
      throw new AtmError('SAME_PIN', 'New PIN must be different from the current PIN.');
    }
    account.setPin(newPin);
  }

  accounts(): Account[] {
    return [...this.#accounts.values()];
  }

  toSnapshot(): BankSnapshot {
    return {
      version: 1,
      sequence: this.#sequence,
      accounts: this.accounts().map((a) => a.toSnapshot()),
    };
  }

  #remainingDailyLimit(account: Account, now: Date): number {
    return Math.max(this.policy.dailyWithdrawalLimit - account.withdrawnOn(now), 0);
  }

  #failPin(account: Account, now: Date): PinFailure {
    const failures = account.registerFailedPin();
    if (failures >= this.policy.maxPinAttempts) {
      const until = new Date(now.getTime() + this.policy.lockoutMinutes * 60_000);
      account.lockUntil(until);
      return { ok: false, reason: 'ACCOUNT_LOCKED', lockedUntil: until };
    }
    return {
      ok: false,
      reason: 'INVALID_PIN',
      attemptsLeft: this.policy.maxPinAttempts - failures,
    };
  }

  #meta(at: Date, counterparty?: string): TransactionMeta {
    this.#sequence += 1;
    return {
      reference: `TX${String(this.#sequence).padStart(6, '0')}`,
      at,
      ...(counterparty !== undefined ? { counterparty } : {}),
    };
  }
}
