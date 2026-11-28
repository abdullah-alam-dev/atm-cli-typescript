/**
 * Every business-rule violation in the domain layer is raised as an `AtmError`
 * with a machine-readable `code`, so the UI can decide how to present it and
 * tests can assert on the exact failure without matching message strings.
 */
export type AtmErrorCode =
  | 'NOT_AUTHENTICATED'
  | 'ACCOUNT_NOT_FOUND'
  | 'ACCOUNT_LOCKED'
  | 'INVALID_PIN'
  | 'INVALID_PIN_FORMAT'
  | 'WEAK_PIN'
  | 'SAME_PIN'
  | 'INVALID_AMOUNT'
  | 'INVALID_DENOMINATION'
  | 'LIMIT_EXCEEDED'
  | 'DAILY_LIMIT_EXCEEDED'
  | 'INSUFFICIENT_FUNDS'
  | 'SAME_ACCOUNT';

export class AtmError extends Error {
  override readonly name = 'AtmError';

  constructor(
    readonly code: AtmErrorCode,
    message: string,
    readonly details: Readonly<Record<string, unknown>> = {},
  ) {
    super(message);
  }
}

export function isAtmError(error: unknown, code?: AtmErrorCode): error is AtmError {
  return error instanceof AtmError && (code === undefined || error.code === code);
}
