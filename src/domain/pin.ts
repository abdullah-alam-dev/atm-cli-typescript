import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { AtmError } from './errors.js';

export interface PinHash {
  readonly salt: string;
  readonly hash: string;
}

const KEY_LENGTH = 32;

/**
 * PINs are never stored in plain text. Each account gets a random salt and the
 * PIN is stretched with scrypt, so a leaked data file does not reveal PINs.
 */
export function hashPin(pin: string, salt: string = randomBytes(16).toString('hex')): PinHash {
  const hash = scryptSync(pin, salt, KEY_LENGTH).toString('hex');
  return { salt, hash };
}

export function verifyPin(pin: string, stored: PinHash): boolean {
  const expected = Buffer.from(stored.hash, 'hex');
  const actual = scryptSync(pin, stored.salt, expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function isPinFormatValid(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

/** Rejects PINs that are trivially guessable: 1111, 1234, 9876, ... */
export function isWeakPin(pin: string): boolean {
  if (/^(\d)\1+$/.test(pin)) return true;
  const digits = [...pin].map(Number);
  const steps = digits.slice(1).map((d, i) => d - (digits[i] ?? 0));
  return steps.every((s) => s === 1) || steps.every((s) => s === -1);
}

/** Validates a PIN that a customer wants to set. */
export function assertAcceptablePin(pin: string): void {
  if (!isPinFormatValid(pin)) {
    throw new AtmError('INVALID_PIN_FORMAT', 'PIN must be 4 to 6 digits.');
  }
  if (isWeakPin(pin)) {
    throw new AtmError(
      'WEAK_PIN',
      'PIN is too easy to guess (avoid repeated or sequential digits).',
    );
  }
}
