export type TransactionType = 'DEPOSIT' | 'WITHDRAWAL' | 'TRANSFER_IN' | 'TRANSFER_OUT';

export interface Transaction {
  /** Human-friendly unique reference, e.g. `TX000042`. */
  readonly reference: string;
  readonly type: TransactionType;
  /** Always a positive whole number of rupees; the `type` carries the direction. */
  readonly amount: number;
  readonly balanceAfter: number;
  /** ISO-8601 timestamp. */
  readonly timestamp: string;
  /** Account number of the other party for transfers. */
  readonly counterparty?: string;
}

export interface AccountSnapshot {
  number: string;
  holder: string;
  username: string;
  balance: number;
  pin: { salt: string; hash: string };
  failedPinAttempts: number;
  lockedUntil: string | null;
  transactions: Transaction[];
}

export interface BankSnapshot {
  version: 1;
  sequence: number;
  accounts: AccountSnapshot[];
}

/** A source of "now"; injected everywhere so tests can control time. */
export type Clock = () => Date;

export const systemClock: Clock = () => new Date();
