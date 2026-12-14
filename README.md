<div align="center">

# 🏧 ATM CLI · TypeScript

### A whole bank branch, living in your terminal.

Sign in with a masked PIN. Withdraw cash and watch the machine count out
Rs 5,000, Rs 1,000 and Rs 500 notes. Transfer to a friend, print a receipt,
check your mini statement — then quit, come back tomorrow, and your balance
is still there. All in **Pakistani Rupees**, all in **strict TypeScript**,
with **zero runtime dependencies**.

<img src="docs/readme/hero-terminal.svg" alt="Animated ATM CLI terminal session: signing in as abdullah with a masked PIN, withdrawing Rs 7,500 as one Rs 5,000, two Rs 1,000 and one Rs 500 note, leaving a balance of Rs 142,500" width="100%">

[![CI](https://github.com/abdullah-alam-dev/atm-cli-typescript/actions/workflows/ci.yml/badge.svg)](https://github.com/abdullah-alam-dev/atm-cli-typescript/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18.18-339933?logo=node.js&logoColor=white)
![Runtime dependencies](https://img.shields.io/badge/runtime%20dependencies-0-brightgreen)
![Tests](https://img.shields.io/badge/tests-70-brightgreen)
![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)

| 🧪 Tests | 📦 Runtime deps | 🔑 Demo accounts | 💸 Daily limit | 🖥️ Runtime |
|:---:|:---:|:---:|:---:|:---:|
| **70** in 7 files | **0** | **3** ready to use | **Rs 100,000** | Node ≥ 18.18 |

**[✨ First 60 seconds](#-first-60-seconds)** ·
**[🎬 See it run](#-see-it-run)** ·
**[🏧 What it does](#-what-it-does)** ·
**[🧪 Proof](#-proof-not-promises)** ·
**[🚀 Quickstart](#-quickstart)** ·
**[🔑 Demo accounts](#-demo-accounts)** ·
**[🧭 How it works](#-how-it-works)** ·
**[🧱 Architecture](#-architecture)** ·
**[🚧 Honest limitations](#-honest-limitations)** ·
**[🔭 Roadmap](#-roadmap)** ·
**[📄 License](#-license)**

</div>

> 🌱 **Where this came from.** This started as a 46-line SMIT assignment script
> where the username, PIN, menu choice and amount were all hard-coded and the
> only output was `console.log`. It has since been rebuilt — honestly, at
> student-project scale — into a working, tested, documented application.
> Abdullah's demo PIN is still `67825`, the same as in the original script.

---

## ✨ First 60 seconds

```bash
git clone https://github.com/abdullah-alam-dev/atm-cli-typescript.git
cd atm-cli-typescript
npm install
npm run build
npm start
```

Then, at the prompts:

```text
? Account number or username (q to quit): abdullah
? PIN: *****            ← type 67825; it stays masked
```

You're in, with **Rs 150,000**. Press `3`, withdraw `7500`, and the machine
counts your cash out note by note — one Rs 5,000, two Rs 1,000s, one Rs 500 —
offers you a printed receipt, and remembers your new balance of Rs 142,500
for next time. That's the whole magic trick, and it takes under a minute.

No account to create, no server to start, no API key, no card. Three demo
customers are seeded on first run (see [Demo accounts](#-demo-accounts)).

---

## 🎬 See it run

A captured session from `npm start`, keystrokes piped in, colors stripped,
main menu shown in full only the first time. Typed interactively it looks
the same, except the PIN appears as `*` characters while you type it.
Note the deliberate wrong PIN first — the machine counts your attempts.

<div align="center">

<img src="docs/readme/vault-notes.svg" alt="Animated SMIT Bank vault counting out a Rs 7,500 withdrawal in the fewest notes: one Rs 5,000, two Rs 1,000 and one Rs 500" width="100%">

</div>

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

---

## 🏧 What it does

### Banking, the way a real machine behaves

- **🔐 Secure sign-in** — account number *or* username; the PIN is masked
  as `*****` while you type.
- **🔒 3-strike lockout** — three wrong PINs lock the account for
  **15 minutes**, and the lock is persisted, so restarting the app doesn't
  clear it. A wrong PIN on the *Change PIN* screen counts too.
- **💰 Balance inquiry** — available balance plus how much you can still
  withdraw today.
- **💸 Cash withdrawal with a note breakdown** — multiples of Rs 500, max
  **Rs 25,000** per transaction, **Rs 100,000** daily limit, never more
  than your balance, dispensed as the fewest Rs 5,000 / 1,000 / 500 notes.
- **⚡ Fast cash** — one keypress, presets from Rs 1,000 to Rs 25,000.
- **🏦 Cash deposit** — multiples of Rs 100, confirmed before it's credited.
- **↔️ Fund transfer** — the recipient is looked up and their name shown for
  confirmation; the transfer is all-or-nothing, and one reference number
  ties the debit and the credit together.
- **🔢 Change PIN** — current PIN required; the new one must be 4–6 digits,
  not guessable (`1111`, `1234`, `9876` are refused) and not the old one.
- **🧾 Mini statement & receipts** — your 10 most recent transactions,
  newest first, with timestamps, references and running balances; boxed
  receipts for withdrawals, deposits and transfers.

<div align="center">

<img src="docs/readme/pin-lockout.svg" alt="Animated security flow: the PIN appears only as masked stars, three wrong attempts strike out, and the account locks for 15 minutes" width="100%">

</div>

### Engineering, quietly doing the heavy lifting

- **🧩 Clean layers** — `domain/` is pure business logic with no I/O and an
  injected clock; `cli/` draws screens; `storage/` persists. The UI never
  mutates data directly — it calls `Atm` and catches typed errors.
- **🛡️ PINs are never stored in plain text** — each is hashed with
  `scrypt` and its own salt, verified with a constant-time comparison.
- **💾 Saved between runs** — state lives in `~/.atm-cli/bank.json`, written
  via temp-file-then-rename so a crash can't leave a half-written file.
  `--reset` restores the demo accounts; `--ephemeral` keeps it all in memory.
- **🏷️ Errors have codes** — every rule violation is an `AtmError` with a
  code like `INSUFFICIENT_FUNDS` or `DAILY_LIMIT_EXCEEDED`, so the UI and
  the tests assert on the code, not on message text.
- **🎨 Terminal UX from scratch** — colors, boxes and tables drawn with raw
  ANSI codes (honoring `NO_COLOR` / `FORCE_COLOR`), a processing spinner,
  type-ahead that isn't lost, and a clean Ctrl+C goodbye.
- **🤖 Scriptable** — pipe input in and each line answers one prompt, echoed
  back with PINs as `*`. The end-to-end tests and the demo above use this.

---

## 🧪 Proof, not promises

**70 automated tests** across 7 files, run with Node's built-in test runner
(`node:test`) through `tsx` — no test framework dependency. Time-based rules
(the 15-minute lockout, the daily limit resetting at midnight) are tested
against a fake injected clock, so no test ever waits on real time.

| File | Tests | Covers |
|---|---:|---|
| `test/bank.test.ts` | 23 | Sign-in, 3-attempt lockout and its expiry, deposits, overdraft protection, daily limit and midnight reset, atomic transfers, PIN changes, snapshot round-trips |
| `test/atm.test.ts` | 16 | Session guard, note breakdown, per-transaction cap, deposit rules, recipient lookup, lockout ending the session, mini-statement order |
| `test/cli.e2e.test.ts` | 9 | The **real CLI** driven by scripted stdin: withdraw, persist, transfer, deposit, validation messages, lockout, change PIN, EOF, `--help` |
| `test/line-editor.test.ts` | 6 | Masked input, backspace, max length, Ctrl+C / Ctrl+D |
| `test/money.test.ts` | 6 | PKR formatting, fewest-notes breakdown, parsing amounts like `Rs 5,000` |
| `test/file-store.test.ts` | 5 | Save/load, missing or corrupt files, `ATM_DATA_DIR` |
| `test/pin.test.ts` | 5 | Salted hashing, PIN format, weak-PIN rejection |
| **Total** | **70** | |

```bash
npm test            # the full suite
npm run typecheck   # strict tsc over src + tests
```

CI (GitHub Actions, Node 20) installs, type-checks, builds, tests, and
smoke-runs the built CLI on every push and pull request.

**Zero runtime dependencies** is literal: `package.json` has no
`dependencies` at all. The only dev dependencies are `typescript`, `tsx`
and `@types/node`. At runtime it's Node's standard library only —
`node:readline`, `node:crypto`, `node:fs`, `node:util`, `Intl.NumberFormat`.

---

## 🚀 Quickstart

Requires **Node.js 18.18 or later** (CI runs Node 20).

```bash
git clone https://github.com/abdullah-alam-dev/atm-cli-typescript.git
cd atm-cli-typescript
npm install
npm run build
npm start
```

| Command | What it does |
|---|---|
| `npm start` | Run the compiled CLI (`dist/index.js`) |
| `npm run dev` | Run straight from TypeScript with `tsx` (no build step) |
| `npm run build` | Compile `src/` to `dist/` with `tsc` |
| `npm test` | Run the full 70-test suite |
| `npm run typecheck` | Type-check source and tests |

### Options

```text
npm start -- --help         # usage and demo credentials
npm start -- --reset        # restore the demo accounts (wipes saved balances)
npm start -- --ephemeral    # don't read or write the data file
npm start -- --no-color     # plain output
```

Set `ATM_DATA_DIR` to keep data somewhere other than `~/.atm-cli/`.
Prefer a real command? `npm install -g .` installs the `atm-cli` binary
(`bin` → `dist/index.js`).

### Scripted runs

Input can be piped in — handy for demos and CI:

```bash
printf 'abdullah\n67825\n2\n3\nn\n0\n' | npm start --silent
```

That signs in, chooses Fast Cash → Rs 5,000, declines the receipt, and exits.

---

## 🔑 Demo accounts

Created on first run, restored any time with `--reset`. Sign in with either
the account number or the username.

| Account no. | Username | PIN | Holder | Opening balance |
|---|---|---|---|---:|
| `10012345` | `abdullah` | `67825` | Abdullah Alam | Rs 150,000 |
| `10023456` | `ayesha` | `2580` | Ayesha Khan | Rs 85,000 |
| `10034567` | `bilal` | `7391` | Bilal Ahmed | Rs 12,500 |

> These PINs are public on purpose — it's a simulator with play money.
> Try locking Bilal out with three wrong PINs, then restarting the app:
> he's still locked. That's the persistence doing its job.

---

## 🧭 How it works

Every session walks the same state machine — and the lockout branch is a
real, persisted state, not just a message:

```mermaid
stateDiagram-v2
    [*] --> SignedOut
    SignedOut --> SignedIn: correct PIN
    SignedOut --> SignedOut: wrong PIN (attempts left)
    SignedOut --> Locked: 3rd wrong PIN
    Locked --> SignedOut: 15 minutes pass
    SignedIn --> SignedIn: withdraw · deposit · transfer · statement
    SignedIn --> Locked: wrong PIN on Change PIN (3rd strike)
    SignedIn --> SignedOut: logout
    SignedIn --> [*]: exit
    SignedOut --> [*]: quit
```

Rules are split the way real banking splits them:

- **The Bank** owns account-level rules wherever they're used: PIN lockout,
  the daily withdrawal limit, overdraft protection, atomic transfers.
- **The ATM** owns machine-level rules: which notes it holds, the
  per-transaction cap, the session itself.
- **Every transaction is recorded** with its resulting balance and a
  timestamp, so the daily limit is derived from history — no separate
  counter to drift out of sync.

---

## 🧱 Architecture

```mermaid
flowchart LR
    User([👤 You]) --> CLI["src/cli<br/>screens · masking · ANSI"]
    CLI --> ATM["src/domain/atm.ts<br/>session + machine rules"]
    ATM --> Bank["src/domain/bank.ts<br/>auth · lockout · limits"]
    Bank --> Account["src/domain/account.ts<br/>balance · PIN hash · history"]
    CLI -.->|save / load| Store["src/storage/file-store.ts<br/>atomic JSON writes"]
    Store -.-> Disk[("~/.atm-cli/bank.json")]
```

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
│   │   ├── seed.ts           # The three demo accounts
│   │   ├── types.ts          # Transaction / snapshot types, Clock
│   │   └── index.ts          # Domain barrel export
│   ├── cli/                  # Presentation layer
│   │   ├── app.ts            # Screens and menu flows
│   │   ├── terminal.ts       # Raw-mode TTY input with masking; scripted stdin mode
│   │   ├── line-editor.ts    # Pure keypress → line-editing reducer
│   │   ├── layout.ts         # Boxes, tables, key/value rows
│   │   ├── format.ts         # Dates and transaction labels
│   │   └── ansi.ts           # Colors and ANSI-aware string widths
│   └── storage/
│       └── file-store.ts     # JSON persistence with atomic writes
├── test/                     # 70 unit + end-to-end tests
├── .github/workflows/ci.yml  # typecheck · build · test · smoke run
├── tsconfig.json             # Strict type-checking for src + test
└── tsconfig.build.json       # Emits dist/ from src/
```

TypeScript is configured strictly and then some: `strict`,
`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`,
`noUnusedLocals`/`noUnusedParameters`, `verbatimModuleSyntax` — with ES
`#private` fields for state that should stay private.

Because the domain layer has no I/O, the whole CLI could be swapped for a
web or GUI front end without touching a single banking rule.

---

## 🚧 Honest limitations

This is a learning project built for SMIT, and it doesn't pretend otherwise:

- **It's a simulator.** No real bank, no network, no real money — balances
  are play rupees in a local JSON file.
- **Single machine, single user.** State is one file
  (`~/.atm-cli/bank.json`); there's no server, no sync, no concurrency
  story beyond atomic file writes.
- **Demo PINs are public** (they're in the table above). PINs are
  scrypt-hashed at rest, but anyone with the data file and the published
  PINs can sign in — fine for a demo, not a security model.
- **Fixed rules.** Note denominations (500 / 1,000 / 5,000), the
  Rs 25,000 / Rs 100,000 limits and the 15-minute lockout are constants in
  code, not configuration.
- **Terminal only.** No GUI, no card reader, no actual cash — sadly, the
  note breakdown is where the dispensing ends.

---

## 🔭 Roadmap

Ideas, not promises — in roughly the order they'd be fun to build:

- [ ] Configurable limits and denominations (flags or a config file)
- [ ] Export a full statement to CSV
- [ ] Urdu language option for menus and receipts
- [ ] Interest / savings-account simulation over simulated time
- [ ] A second front end (web UI) on the same untouched domain layer —
      the architecture already allows it

---

## 📄 License

Built by [Abdullah Alam](https://github.com/abdullah-alam-dev) as part of
the **Saylani Mass IT Training (SMIT)** program, where the original
assignment was simply: *build an ATM machine in TypeScript.*

Licensed under the [MIT License](LICENSE).

<div align="center">

**🏧 Please take your card. Thank you for banking with SMIT Bank.**

</div>
