import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { Bank } from '../src/domain/bank.js';
import { createDemoBank, DEMO_ACCOUNTS } from '../src/domain/seed.js';
import { defaultDataFile, FileStore, StorageError } from '../src/storage/file-store.js';

const dir = mkdtempSync(join(tmpdir(), 'atm-store-'));
after(() => rmSync(dir, { recursive: true, force: true }));

const [abdullah] = DEMO_ACCOUNTS;
if (!abdullah) throw new Error('demo accounts missing');

describe('FileStore', () => {
  it('returns null when no data file exists yet', () => {
    assert.equal(new FileStore(join(dir, 'missing', 'bank.json')).load(), null);
  });

  it('saves and restores a bank, creating folders as needed', () => {
    const store = new FileStore(join(dir, 'nested', 'bank.json'));
    const bank = createDemoBank();
    bank.withdraw(abdullah.number, 5_000);
    store.save(bank.toSnapshot());

    const snapshot = store.load();
    assert.ok(snapshot);
    const restored = Bank.fromSnapshot(snapshot);
    assert.equal(restored.get(abdullah.number).balance, abdullah.openingBalance - 5_000);
    assert.equal(restored.authenticate(abdullah.username, abdullah.pin).ok, true);
  });

  it('clear() removes the data file', () => {
    const store = new FileStore(join(dir, 'clear.json'));
    store.save(createDemoBank().toSnapshot());
    store.clear();
    assert.equal(store.load(), null);
  });

  it('rejects corrupt or unexpected files with a StorageError', () => {
    const corrupt = join(dir, 'corrupt.json');
    writeFileSync(corrupt, '{ not json');
    assert.throws(() => new FileStore(corrupt).load(), StorageError);

    const wrongShape = join(dir, 'wrong.json');
    writeFileSync(wrongShape, JSON.stringify({ version: 99, accounts: [] }));
    assert.throws(() => new FileStore(wrongShape).load(), StorageError);
  });

  it('uses ATM_DATA_DIR when set', () => {
    assert.equal(defaultDataFile({ ATM_DATA_DIR: dir }), join(dir, 'bank.json'));
    assert.match(defaultDataFile({}), /\.atm-cli[\\/]bank\.json$/);
  });
});
