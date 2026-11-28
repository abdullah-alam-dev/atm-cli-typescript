import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import type { BankSnapshot } from '../domain/types.js';

export class StorageError extends Error {
  override readonly name = 'StorageError';
}

/** `$ATM_DATA_DIR/bank.json`, defaulting to `~/.atm-cli/bank.json`. */
export function defaultDataFile(env: NodeJS.ProcessEnv = process.env): string {
  const dir = env['ATM_DATA_DIR'] || join(homedir(), '.atm-cli');
  return join(dir, 'bank.json');
}

/**
 * Persists bank snapshots as JSON so balances survive restarts.
 * Writes go to a temp file first and are then renamed into place, so a crash
 * mid-write can never leave a half-written data file behind.
 */
export class FileStore {
  constructor(readonly filePath: string) {}

  load(): BankSnapshot | null {
    let raw: string;
    try {
      raw = readFileSync(this.filePath, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new StorageError(`Data file is not valid JSON: ${this.filePath}`);
    }
    if (!isBankSnapshot(data)) {
      throw new StorageError(`Data file has an unexpected format: ${this.filePath}`);
    }
    return data;
  }

  save(snapshot: BankSnapshot): void {
    mkdirSync(dirname(this.filePath), { recursive: true });
    const temp = `${this.filePath}.${process.pid}.tmp`;
    writeFileSync(temp, `${JSON.stringify(snapshot, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
    renameSync(temp, this.filePath);
  }

  clear(): void {
    rmSync(this.filePath, { force: true });
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isBankSnapshot(value: unknown): value is BankSnapshot {
  if (!isRecord(value) || value['version'] !== 1 || typeof value['sequence'] !== 'number') {
    return false;
  }
  const accounts = value['accounts'];
  return (
    Array.isArray(accounts) &&
    accounts.every(
      (a) =>
        isRecord(a) &&
        typeof a['number'] === 'string' &&
        typeof a['holder'] === 'string' &&
        typeof a['username'] === 'string' &&
        typeof a['balance'] === 'number' &&
        isRecord(a['pin']) &&
        typeof a['pin']['salt'] === 'string' &&
        typeof a['pin']['hash'] === 'string' &&
        typeof a['failedPinAttempts'] === 'number' &&
        (a['lockedUntil'] === null || typeof a['lockedUntil'] === 'string') &&
        Array.isArray(a['transactions']),
    )
  );
}
