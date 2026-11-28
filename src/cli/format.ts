import type { Transaction, TransactionType } from '../domain/types.js';
import { formatPKR } from '../domain/money.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const two = (n: number) => String(n).padStart(2, '0');

/** `28 Nov 2026 14:05` in local time; stable across ICU versions. */
export function formatDateTime(date: Date): string {
  return `${two(date.getDate())} ${MONTHS[date.getMonth()]} ${date.getFullYear()} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

/** `14:05` in local time. */
export function formatTime(date: Date): string {
  return `${two(date.getHours())}:${two(date.getMinutes())}`;
}

export function maskAccount(number: string): string {
  return `****${number.slice(-4)}`;
}

const LABELS: Record<TransactionType, string> = {
  DEPOSIT: 'Cash deposit',
  WITHDRAWAL: 'Cash withdrawal',
  TRANSFER_IN: 'Transfer received',
  TRANSFER_OUT: 'Transfer sent',
};

export function transactionLabel(type: TransactionType): string {
  return LABELS[type];
}

/** Short statement description, e.g. `Transfer to ****3456`. */
export function describeTransaction(t: Transaction): string {
  if (t.type === 'TRANSFER_OUT' && t.counterparty) return `Transfer to ${maskAccount(t.counterparty)}`;
  if (t.type === 'TRANSFER_IN' && t.counterparty) return `Transfer from ${maskAccount(t.counterparty)}`;
  return LABELS[t.type];
}

export function isCredit(type: TransactionType): boolean {
  return type === 'DEPOSIT' || type === 'TRANSFER_IN';
}

export function signedAmount(t: Transaction): string {
  return `${isCredit(t.type) ? '+' : '-'} ${formatPKR(t.amount)}`;
}
