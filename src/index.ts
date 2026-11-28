#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { c, setColorEnabled } from './cli/ansi.js';
import { AtmApp } from './cli/app.js';
import { Terminal } from './cli/terminal.js';
import { Atm } from './domain/atm.js';
import { Bank } from './domain/bank.js';
import { formatPKR } from './domain/money.js';
import { createDemoBank, DEMO_ACCOUNTS } from './domain/seed.js';
import { defaultDataFile, FileStore, StorageError } from './storage/file-store.js';

const help = () => `
${c.bold('atm-cli')} - an interactive ATM simulator for your terminal

${c.bold('Usage')}
  atm-cli [options]

${c.bold('Options')}
  --reset        Restore the demo accounts (erases saved balances and history)
  --ephemeral    Keep everything in memory; nothing is saved to disk
  --no-color     Disable coloured output (NO_COLOR is honoured too)
  -v, --version  Print the version
  -h, --help     Show this help

${c.bold('Data')}
  Accounts are saved to ~/.atm-cli/bank.json (override the folder with ATM_DATA_DIR).

${c.bold('Demo accounts')}
${DEMO_ACCOUNTS.map(
  (a) =>
    `  ${a.number}  ${a.username.padEnd(9)} PIN ${a.pin.padEnd(6)} ${a.holder.padEnd(14)} ${formatPKR(a.openingBalance)}`,
).join('\n')}
`;

function readVersion(): string {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
    version: string;
  };
  return pkg.version;
}

/** `~/.atm-cli/bank.json` instead of the full home path. */
function displayPath(path: string): string {
  const home = resolve(homedir());
  const full = resolve(path);
  return full.startsWith(home + sep) ? `~${full.slice(home.length)}`.split(sep).join('/') : full;
}

async function main(argv: string[]): Promise<number> {
  let values: { reset?: boolean; ephemeral?: boolean; 'no-color'?: boolean; version?: boolean; help?: boolean };
  try {
    ({ values } = parseArgs({
      args: argv,
      strict: true,
      options: {
        reset: { type: 'boolean' },
        ephemeral: { type: 'boolean' },
        'no-color': { type: 'boolean' },
        version: { type: 'boolean', short: 'v' },
        help: { type: 'boolean', short: 'h' },
      },
    }));
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\nRun "atm-cli --help" for usage.\n`);
    return 2;
  }

  if (values['no-color']) setColorEnabled(false);
  if (values.help) {
    process.stdout.write(help());
    return 0;
  }
  if (values.version) {
    process.stdout.write(`${readVersion()}\n`);
    return 0;
  }

  const store = values.ephemeral ? null : new FileStore(defaultDataFile());
  if (values.reset) store?.clear();

  let bank: Bank;
  try {
    const snapshot = store?.load() ?? null;
    bank = snapshot ? Bank.fromSnapshot(snapshot) : createDemoBank();
  } catch (error) {
    if (!(error instanceof StorageError)) throw error;
    process.stderr.write(`${c.red(error.message)}\nRun "atm-cli --reset" to start over with the demo accounts.\n`);
    return 1;
  }

  const persist = () => store?.save(bank.toSnapshot());
  persist();

  const storageLabel = store
    ? `${values.reset ? 'Demo accounts restored. ' : ''}Data: ${displayPath(store.filePath)}`
    : 'Ephemeral mode: nothing will be saved.';

  // Ctrl+C while no prompt is waiting (prompts handle it themselves and let
  // the app say goodbye). Everything is already saved after each action.
  const interrupt = () => {
    persist();
    terminal.close();
    process.stdout.write(`\n\n  ${c.blue('ℹ')} Transaction cancelled. Please take your card. Goodbye!\n`);
    process.exit(130);
  };
  const terminal = new Terminal({ onIdleInterrupt: interrupt });
  process.once('SIGINT', interrupt);

  const app = new AtmApp(new Atm(bank), terminal, { persist, storageLabel });

  const outcome = await app.run();
  terminal.close();
  return outcome === 'interrupt' ? 130 : 0;
}

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    process.stderr.write(`Unexpected error: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`);
    process.exitCode = 1;
  },
);
