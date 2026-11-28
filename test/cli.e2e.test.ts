import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

/**
 * End-to-end tests: run the real CLI with scripted stdin, exactly as a user
 * would by piping input into `npm start`, against a throwaway data folder.
 * The tests share one data file and run in order, so state carries over.
 */
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = mkdtempSync(join(tmpdir(), 'atm-e2e-'));
after(() => rmSync(dataDir, { recursive: true, force: true }));

function runCli(lines: string[], args: string[] = []) {
  const env: NodeJS.ProcessEnv = { ...process.env, ATM_DATA_DIR: dataDir, NO_COLOR: '1' };
  delete env['FORCE_COLOR'];
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/index.ts', ...args], {
    cwd: root,
    input: lines.map((l) => `${l}\n`).join(''),
    encoding: 'utf8',
    env,
    timeout: 30_000,
  });
  return { stdout: result.stdout, stderr: result.stderr, status: result.status };
}

describe('atm-cli (end to end)', { concurrency: false }, () => {
  it('signs in, withdraws with a note breakdown, prints a statement and exits', () => {
    const { stdout, status } = runCli(['abdullah', '67825', '3', '7500', 'y', '6', '0'], ['--reset']);
    assert.equal(status, 0);
    assert.match(stdout, /Welcome back, Abdullah!/);
    assert.match(stdout, /PIN: \*{5}\r?\n/, 'PIN is masked in the transcript');
    assert.ok(!stdout.includes('67825'), 'PIN never appears in the output');
    assert.match(stdout, /Rs 5,000 │ +x 1/);
    assert.match(stdout, /Rs 1,000 │ +x 2/);
    assert.match(stdout, /Please collect your cash: Rs 7,500/);
    assert.match(stdout, /Transaction Receipt/);
    assert.match(stdout, /Cash withdrawal +│ +- Rs 7,500 │ Rs 142,500/);
    assert.match(stdout, /Goodbye!/);
  });

  it('persists balances between runs', () => {
    const { stdout } = runCli(['abdullah', '67825', '1', '0']);
    assert.match(stdout, /Available balance +Rs 142,500/);
  });

  it('transfers money and deposits cash', () => {
    const { stdout } = runCli(['ayesha', '2580', '5', 'bilal', '5,000', 'y', 'n', '4', '1500', 'y', 'n', '1', '0']);
    assert.match(stdout, /Recipient: Bilal Ahmed \(\*\*\*\*4567\)/);
    assert.match(stdout, /Rs 5,000 sent to Bilal Ahmed/);
    assert.match(stdout, /Rs 1,500 deposited successfully/);
    assert.match(stdout, /Available balance +Rs 81,500/);
  });

  it('validates input and explains what went wrong', () => {
    const { stdout } = runCli(['bilal', '7391', '9', '3', '750', '30000', '20000', '0']);
    assert.match(stdout, /Please choose one of the numbers shown in the menu/);
    assert.match(stdout, /Amount must be a multiple of Rs 500/);
    assert.match(stdout, /at most Rs 25,000 per transaction/);
    assert.match(stdout, /Insufficient funds\. Available balance is Rs 17,500/);
  });

  it('locks the account after three wrong PINs', () => {
    const { stdout, status } = runCli(['ayesha', '1111', '2222', '3333', 'ayesha', '2580', 'q']);
    assert.equal(status, 0);
    assert.match(stdout, /Incorrect PIN\. 2 attempts left/);
    assert.match(stdout, /Incorrect PIN\. 1 attempt left/);
    const lockedMessages = stdout.match(/This account is locked/g) ?? [];
    assert.equal(lockedMessages.length, 2, 'locked on the 3rd attempt and still locked afterwards');
  });

  it('changes the PIN', () => {
    const { stdout } = runCli(['bilal', '7391', '7', '7391', '4826', '4826', '8', 'bilal', '4826', '0']);
    assert.match(stdout, /Your PIN has been changed/);
    assert.match(stdout, /Signed out of \*\*\*\*4567/);
    assert.equal((stdout.match(/Welcome back, Bilal!/g) ?? []).length, 2);
  });

  it('ends gracefully when input runs out mid-session', () => {
    const { stdout, status } = runCli(['abdullah', '67825']);
    assert.equal(status, 0);
    assert.match(stdout, /Session ended safely/);
  });

  it('prints help with the demo credentials', () => {
    const { stdout, status } = runCli([], ['--help']);
    assert.equal(status, 0);
    assert.match(stdout, /--reset/);
    assert.match(stdout, /abdullah +PIN 67825/);
  });

  it('rejects unknown flags', () => {
    const { stderr, status } = runCli([], ['--bogus']);
    assert.equal(status, 2);
    assert.match(stderr, /bogus/);
  });
});
