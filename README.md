# ATM CLI · TypeScript

[![CI](https://github.com/abdullah-alam-dev/atm-cli-typescript/actions/workflows/ci.yml/badge.svg)](https://github.com/abdullah-alam-dev/atm-cli-typescript/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18.18-339933?logo=node.js&logoColor=white)
![Runtime dependencies](https://img.shields.io/badge/runtime%20dependencies-0-brightgreen)
![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)

**An interactive ATM simulator for your terminal.** Sign in with a masked PIN, withdraw cash with a real note breakdown, deposit, transfer between accounts, change your PIN and print a mini statement or receipt. Balances are saved between runs. Amounts are shown in Pakistani Rupees.

It's written in strict TypeScript with **zero runtime dependencies**. The banking rules live in a pure domain layer with no I/O, and **70 automated tests** cover it, from unit tests up to end-to-end runs of the real CLI.

> This project started as a 46-line assignment script in which the username, the PIN, the menu choice and the amount were all hard-coded and the only output came from `console.log`. It has since been rebuilt into a working, tested and documented application. Abdullah's demo PIN is still `67825`, the same as in the original script.

---

## Features

**Banking**
- **Secure sign-in.** Sign in with an account number or a username. The PIN is masked as `*****` while you type it.
- **Lockout after 3 wrong PINs.** The account is locked for 15 minutes, and the lock is saved, so restarting the app doesn't clear it. A wrong PIN on the *Change PIN* screen also counts toward the lockout.
- **Balance inquiry.** Shows the available balance and how much you can still withdraw today.
- **Cash withdrawal.**
  - The amount must be a multiple of Rs 500.
  - One withdrawal can't be more than Rs 25,000.
  - The daily withdrawal limit is Rs 100,000.
  - You can't withdraw more than your balance.
  - The machine prints a breakdown of the 5000, 1000 and 500 rupee notes it dispenses.
- **Fast cash.** Withdraw with one keypress using presets from Rs 1,000 to Rs 25,000.
- **Cash deposit.** The amount must be a multiple of Rs 100, and you confirm it before it's credited.
- **Fund transfer.** The machine looks up the recipient and shows their name so you can confirm it. A transfer is all-or-nothing, and one reference number ties together both the debit and the credit.
- **Change PIN.** You must re-enter your current PIN. The new PIN must be 4–6 digits, can't be easy to guess (`1111`, `1234`, `9876`) and can't be the same as the old one.
- **Mini statement.** Lists your 10 most recent transactions, newest first, with a timestamp, reference number, running balance and a +/- amount for each.
- **Printed receipts.** Withdrawals, deposits and transfers can print a receipt in a box.

**Engineering**
- **Clean layers.**
  - `domain/` holds `Account`, `Bank` and `Atm`. These are plain classes with no I/O, and the clock is injected.
  - `cli/` gathers input and draws the screens.
  - `storage/` saves the data.
- **PINs are never stored in plain text.** Each PIN is hashed with `scrypt` using its own salt, and checked with a constant-time comparison.
- **Saved between runs.** Data goes to `~/.atm-cli/bank.json`. Each save writes a temporary file and then renames it, so a crash can't leave a half-written file. Use `--reset` to get the demo accounts back, or `--ephemeral` to keep everything in memory.
- **Errors have codes.** Every rule violation is an `AtmError` with a code such as `INSUFFICIENT_FUNDS` or `DAILY_LIMIT_EXCEEDED`, so the UI and the tests check the code instead of the message text.
- **Terminal UX.**
  - Colors, boxes and tables are drawn with plain ANSI escape codes. The app honors `NO_COLOR` and `FORCE_COLOR`.
  - A spinner shows while a request is processing.
  - Keys typed ahead aren't lost.
  - **Ctrl+C** exits cleanly with a goodbye message.
- **Scriptable.** When input is piped in, each line answers one prompt and the answer is echoed, with PINs shown as `*`. The end-to-end tests and the demo below both use this.

## Demo

The session below was captured from `npm start` by piping in keystrokes. Colors are stripped, and the main menu is shown in full only the first time. Typed interactively, it looks the same, except the PIN appears as `*` characters while you type it.

```text
  ╭────────────────────────────────────────────────────╮
  │       SMIT BANK  ·  AUTOMATED TELLER MACHINE       │
  │       Saylani Welfare, Bahadurabad, Karachi        │
  │               Terminal SMIT-ATM-0042               │
  ╰────────────────────────────────────────────────────╯
  Data: ~/.atm-cli/bank.json

  Welcome! Please sign in.
  ? Account number or username (q to quit): abdullah
  ? PIN: *****
  ✖ Incorrect PIN. 2 attempts left before the account is locked.
  ? PIN: *****

  ✔ Welcome back, Abdullah! Signed in to account ****2345.

  ╭─ Main Menu ────────────────────────────────────────╮
  │ Abdullah Alam  ·  ****2345                         │
  ├────────────────────────────────────────────────────┤
  │ 1  Balance inquiry      6  Mini statement          │
  │ 2  Fast cash            7  Change PIN              │
  │ 3  Withdraw cash        8  Logout                  │
  │ 4  Deposit cash         0  Exit                    │
  │ 5  Transfer funds                                  │
  ╰────────────────────────────────────────────────────╯
  ? Select an option: 3

  Notes available: Rs 5,000, Rs 1,000, Rs 500. Max Rs 25,000 per transaction.
  ? Amount to withdraw (multiple of 500, 0 to cancel): 7500

  ┌──────────┬─────────┬──────────┐
  │ Note     │   Count │   Amount │
  ├──────────┼─────────┼──────────┤
  │ Rs 5,000 │     x 1 │ Rs 5,000 │
  │ Rs 1,000 │     x 2 │ Rs 2,000 │
  │ Rs 500   │     x 1 │   Rs 500 │
  │ Total    │ 4 notes │ Rs 7,500 │
  └──────────┴─────────┴──────────┘
  ✔ Please collect your cash: Rs 7,500.
  ℹ Remaining balance: Rs 142,500
  ? Print a receipt? (y/n): y

  ╭────────────────────────────────────────────╮
  │                 SMIT BANK                  │
  │            Transaction Receipt             │
  ├────────────────────────────────────────────┤
  │  Date & time   28 Nov 2026 04:09           │
  │  ATM ID        SMIT-ATM-0042               │
  │  Reference     TX000004                    │
  │  Account       ****2345                    │
  │  Transaction   Cash withdrawal             │
  │  Amount        Rs 7,500                    │
  │  Balance       Rs 142,500                  │
  ├────────────────────────────────────────────┤
  │       Thank you for banking with us!       │
  ╰────────────────────────────────────────────╯

  ( ...main menu shown again... )
  ? Select an option: 5

  ? Recipient account number or username (0 to cancel): ayesha
  ℹ Recipient: Ayesha Khan (****3456)
  ? Amount to transfer (0 to cancel): 2,500
  ? Send Rs 2,500 to Ayesha Khan? (y/n): y

  ✔ Rs 2,500 sent to Ayesha Khan. Reference TX000005.
  ℹ Remaining balance: Rs 140,000
  ? Print a receipt? (y/n): n

  ( ...main menu shown again... )
  ? Select an option: 6

  Mini Statement  ·  Abdullah Alam  ·  ****2345
  ┌───────────────────┬──────────┬──────────────────────┬──────────────┬────────────┐
  │ Date & time       │ Ref      │ Description          │       Amount │    Balance │
  ├───────────────────┼──────────┼──────────────────────┼──────────────┼────────────┤
  │ 28 Nov 2026 04:09 │ TX000005 │ Transfer to ****3456 │   - Rs 2,500 │ Rs 140,000 │
  │ 28 Nov 2026 04:09 │ TX000004 │ Cash withdrawal      │   - Rs 7,500 │ Rs 142,500 │
  │ 28 Nov 2026 04:09 │ TX000001 │ Cash deposit         │ + Rs 150,000 │ Rs 150,000 │
  └───────────────────┴──────────┴──────────────────────┴──────────────┴────────────┘
  Showing the last 3 transaction(s), newest first.

  ( ...main menu shown again... )
  ? Select an option: 0

  ℹ Thank you for banking with SMIT Bank, Abdullah. Please take your card. Goodbye!
```

## Demo accounts

All three accounts are created on the first run and restored with `--reset`.

| Account no. | Username   | PIN     | Holder        | Opening balance |
| ----------- | ---------- | ------- | ------------- | --------------- |
| `10012345`  | `abdullah` | `67825` | Abdullah Alam | Rs 150,000      |
| `10023456`  | `ayesha`   | `2580`  | Ayesha Khan   | Rs 85,000       |
| `10034567`  | `bilal`    | `7391`  | Bilal Ahmed   | Rs 12,500       |

At the sign-in prompt you can enter either the account number or the username.

## Getting started

Requires **Node.js 18.18 or later** (CI runs on Node 20).

```bash
git clone https://github.com/abdullah-alam-dev/atm-cli-typescript.git
cd atm-cli-typescript
npm install
npm run build
npm start
```

| Command             | What it does                                            |
| ------------------- | ------------------------------------------------------- |
| `npm start`         | Run the compiled CLI (`dist/index.js`)                  |
| `npm run dev`       | Run straight from TypeScript with `tsx` (no build step) |
| `npm run build`     | Compile `src/` to `dist/` with `tsc`                    |
| `npm test`          | Run the full test suite                                 |
| `npm run typecheck` | Type-check the source and the tests                     |

### CLI options

```text
npm start -- --help         # usage and demo credentials
npm start -- --reset        # restore the demo accounts (wipes saved balances)
npm start -- --ephemeral    # don't read or write the data file
npm start -- --no-color     # plain output
```

To keep data in a different folder, set `ATM_DATA_DIR`. To install the CLI globally as the `atm-cli` command, run `npm install -g .`.

### Scripted runs

Input can be piped in, which is useful for demos and CI:

```bash
printf 'abdullah\n67825\n2\n3\nn\n0\n' | npm start --silent
```

This signs in, chooses Fast Cash and then Rs 5,000, declines the receipt, and exits.

## Testing

```bash
npm test
```

The suite uses Node's built-in test runner, `node:test`, through `tsx`. The tests:

| File                       | Covers                                                                                                |
| -------------------------- | ----------------------------------------------------------------------------------------------------- |
| `test/bank.test.ts`        | Sign-in, 3-attempt lockout and its expiry, deposits, overdraft protection, the daily limit and its reset at midnight, atomic transfers, PIN changes, snapshot round-trips |
| `test/atm.test.ts`         | Session guard, note breakdown, the per-transaction cap, deposit rules, recipient lookup, a lockout ending the session, mini statement order |
| `test/money.test.ts`       | PKR formatting, fewest-notes breakdown, parsing amounts like `Rs 5,000`                               |
| `test/pin.test.ts`         | Salted hashing, PIN format, rejection of weak PINs                                                    |
| `test/line-editor.test.ts` | Masked input, backspace, max length, Ctrl+C and Ctrl+D handling                                       |
| `test/file-store.test.ts`  | Saving and loading data, missing or corrupt files, `ATM_DATA_DIR`                                     |
| `test/cli.e2e.test.ts`     | The **real CLI** run with scripted stdin: withdraw, persist, transfer, deposit, validation messages, lockout, change PIN, EOF, `--help` |

Time-based rules such as the lockout window and the daily limit are tested with a fake injected clock, so no test waits on real time.

## Tech stack

- **TypeScript 5** with the strictest useful compiler settings: `strict`, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. Private state uses ES `#private` fields.
- **Node.js** standard library only at runtime: `node:readline` for keypresses, `node:crypto` for scrypt, `node:fs`, `node:util` for `parseArgs`, and `Intl.NumberFormat` for formatting PKR.
- **tsx** and **node:test** for development and testing.
- **GitHub Actions** runs CI: install, type-check, build, test and a smoke run of the built CLI.

## Project structure

```text
atm-cli-typescript/
├── src/
│   ├── index.ts              # Entry point: flags, loading/saving, wiring
│   ├── domain/               # Pure business logic (no I/O)
│   │   ├── account.ts        # Balance, PIN hash, lockout state, history
│   │   ├── bank.ts           # Authentication, lockout policy, daily limit, transfers
│   │   ├── atm.ts            # Session + machine rules (notes, per-transaction caps)
│   │   ├── money.ts          # PKR formatting, note breakdown, amount parsing
│   │   ├── pin.ts            # scrypt hashing, PIN strength rules
│   │   ├── errors.ts         # AtmError with typed error codes
│   │   ├── seed.ts           # Demo accounts
│   │   └── types.ts          # Transaction / snapshot types, Clock
│   ├── cli/                  # Presentation layer
│   │   ├── app.ts            # Screens and menu flows
│   │   ├── terminal.ts       # Raw-mode TTY input with masking; scripted stdin mode
│   │   ├── line-editor.ts    # Pure keypress → line-editing reducer
│   │   ├── layout.ts         # Boxes, tables, key/value rows
│   │   ├── format.ts         # Dates and transaction labels
│   │   └── ansi.ts           # Colors and ANSI-aware string widths
│   └── storage/
│       └── file-store.ts     # JSON persistence with atomic writes
├── test/                     # Unit + end-to-end tests
├── .github/workflows/ci.yml
├── tsconfig.json             # Strict type-checking for src + test
└── tsconfig.build.json       # Emits dist/ from src/
```

## Design notes

- **Bank or ATM.** Each rule belongs to one of the two. The bank owns the rules that apply to an account wherever it's used: the PIN lockout, the daily withdrawal limit and overdraft protection. The ATM owns the rules of the machine itself: which notes it holds and the limits on a single transaction. This is how real banking systems split responsibility, and it keeps each class small.
- **Every transaction is recorded.** Each one stores the balance after it and a timestamp, so the daily limit is worked out from the transaction history rather than from a separate counter.
- **The UI never changes data directly.** `AtmApp` only calls methods on `Atm` and catches `AtmError`, so the whole CLI layer could be replaced with a web or GUI front end without touching any business rules.

## About

Built by [Abdullah Alam](https://github.com/abdullah-alam-dev) as part of the **Saylani Mass IT Training (SMIT)** program. The original assignment was to build an ATM machine in TypeScript.

Licensed under the [MIT License](LICENSE).
