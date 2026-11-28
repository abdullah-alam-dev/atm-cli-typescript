import type { Atm } from '../domain/atm.js';
import { AtmError } from '../domain/errors.js';
import { formatPKR, parseAmount, type NoteBundle } from '../domain/money.js';
import { isPinFormatValid } from '../domain/pin.js';
import type { Transaction } from '../domain/types.js';
import { c, center } from './ansi.js';
import {
  describeTransaction,
  formatDateTime,
  formatTime,
  isCredit,
  maskAccount,
  signedAmount,
  transactionLabel,
} from './format.js';
import { box, keyValues, RULE, table, type BoxLine } from './layout.js';
import { InputClosedError, type Terminal } from './terminal.js';

export const BANK_NAME = 'SMIT Bank';

export interface AppOptions {
  /** Called after anything that changes bank state (balances, PINs, lockouts). */
  persist?: () => void;
  /** Where data is stored, shown on the welcome screen. */
  storageLabel?: string;
}

type SessionOutcome = 'logout' | 'exit';

interface MenuItem {
  key: string;
  label: string;
  run: () => Promise<SessionOutcome | void>;
}

/**
 * The interactive ATM experience. All business rules live in the domain
 * layer; this class only gathers input, calls the `Atm`, and renders results.
 */
export class AtmApp {
  readonly #atm: Atm;
  readonly #term: Terminal;
  readonly #options: AppOptions;

  constructor(atm: Atm, terminal: Terminal, options: AppOptions = {}) {
    this.#atm = atm;
    this.#term = terminal;
    this.#options = options;
  }

  /** Runs until the customer exits or input ends. Resolves with the exit reason. */
  async run(): Promise<'exit' | 'eof' | 'interrupt'> {
    this.#banner();
    try {
      for (;;) {
        if (!(await this.#login())) {
          this.#goodbye();
          return 'exit';
        }
        if ((await this.#session()) === 'exit') return 'exit';
      }
    } catch (error) {
      if (error instanceof InputClosedError) {
        this.#atm.logout();
        this.#term.line();
        this.#info(
          error.reason === 'interrupt'
            ? 'Transaction cancelled. Please take your card. Goodbye!'
            : 'No more input. Session ended safely. Goodbye!',
        );
        return error.reason;
      }
      throw error;
    } finally {
      this.#persist();
    }
  }

  // ───────────────────────────── screens ─────────────────────────────

  #banner(): void {
    const lines: BoxLine[] = [
      c.bold(c.yellow(`${BANK_NAME.toUpperCase()}  ·  AUTOMATED TELLER MACHINE`)),
      c.gray(this.#atm.config.location),
      c.gray(`Terminal ${this.#atm.config.id}`),
    ];
    this.#term.line();
    this.#term.line(box(lines, { align: 'center', width: 52, color: c.yellow }));
    if (this.#options.storageLabel) this.#term.line(c.gray(`  ${this.#options.storageLabel}`));
  }

  async #login(): Promise<boolean> {
    for (;;) {
      this.#term.line();
      this.#term.line(c.bold('  Welcome! Please sign in.'));
      const identifier = await this.#term.ask(
        `  ${c.cyan('?')} Account number or username ${c.gray('(q to quit)')}: `,
      );
      if (identifier === '') continue;
      if (/^(q|quit|exit)$/i.test(identifier)) return false;

      if (await this.#authenticate(identifier)) return true;
    }
  }

  /** Asks for the PIN until success, lockout, or an unknown account. */
  async #authenticate(identifier: string): Promise<boolean> {
    for (;;) {
      const pin = await this.#term.askSecret(`  ${c.cyan('?')} PIN: `, { maxLength: 6 });
      if (!isPinFormatValid(pin)) {
        this.#error('A PIN is 4 to 6 digits. Please try again.');
        continue;
      }
      await this.#processing('Verifying');
      const result = this.#atm.login(identifier, pin);
      this.#persist();

      if (result.ok) {
        const firstName = result.account.holder.split(' ')[0] ?? result.account.holder;
        this.#term.line();
        this.#success(`Welcome back, ${c.bold(firstName)}! Signed in to account ${result.account.maskedNumber}.`);
        return true;
      }
      switch (result.reason) {
        case 'ACCOUNT_NOT_FOUND':
          this.#error(`No account found for "${identifier}".`);
          return false;
        case 'INVALID_PIN':
          this.#error(
            `Incorrect PIN. ${result.attemptsLeft} attempt${result.attemptsLeft === 1 ? '' : 's'} left before the account is locked.`,
          );
          continue;
        case 'ACCOUNT_LOCKED':
          this.#error(
            `This account is locked after too many incorrect PINs. Try again after ${formatTime(result.lockedUntil)}.`,
          );
          return false;
      }
    }
  }

  async #session(): Promise<SessionOutcome> {
    const menu: MenuItem[] = [
      { key: '1', label: 'Balance inquiry', run: () => this.#balance() },
      { key: '2', label: 'Fast cash', run: () => this.#fastCash() },
      { key: '3', label: 'Withdraw cash', run: () => this.#withdraw() },
      { key: '4', label: 'Deposit cash', run: () => this.#deposit() },
      { key: '5', label: 'Transfer funds', run: () => this.#transfer() },
      { key: '6', label: 'Mini statement', run: () => this.#statement() },
      { key: '7', label: 'Change PIN', run: () => this.#changePin() },
      { key: '8', label: 'Logout', run: async () => 'logout' },
      { key: '0', label: 'Exit', run: async () => 'exit' },
    ];

    while (this.#atm.isAuthenticated) {
      this.#term.line();
      this.#term.line(this.#menuBox(menu));
      const choice = await this.#term.ask(`  ${c.cyan('?')} Select an option: `);
      const item = menu.find((m) => m.key === choice);
      if (!item) {
        this.#error('Please choose one of the numbers shown in the menu.');
        continue;
      }
      let outcome: SessionOutcome | void = undefined;
      try {
        outcome = await item.run();
      } catch (error) {
        if (!(error instanceof AtmError)) throw error;
        this.#error(error.message);
      }
      this.#persist();
      if (outcome) {
        const { holder, maskedNumber } = this.#atm.customer;
        this.#atm.logout();
        this.#term.line();
        if (outcome === 'logout') {
          this.#info(`Signed out of ${maskedNumber}. Please take your card.`);
        } else {
          this.#info(`Thank you for banking with ${BANK_NAME}, ${holder.split(' ')[0]}. Please take your card. Goodbye!`);
        }
        return outcome;
      }
    }
    // The ATM ended the session itself (e.g. locked out while changing PIN).
    return 'logout';
  }

  #menuBox(menu: readonly MenuItem[]): string {
    const { holder, maskedNumber } = this.#atm.customer;
    const half = Math.ceil(menu.length / 2);
    const entry = (m: MenuItem | undefined) =>
      m ? `${c.yellow(m.key)}  ${m.label.padEnd(18)}` : ''.padEnd(21);
    const rows = Array.from({ length: half }, (_, i) => `${entry(menu[i])}   ${entry(menu[i + half])}`);
    return box([c.gray(`${holder}  ·  ${maskedNumber}`), RULE, ...rows], {
      title: 'Main Menu',
      width: 52,
    });
  }

  async #balance(): Promise<void> {
    await this.#processing('Fetching balance');
    const lines = keyValues([
      ['Account holder', this.#atm.customer.holder],
      ['Account', this.#atm.customer.maskedNumber],
      ['Available balance', c.bold(c.green(formatPKR(this.#atm.balance())))],
      ['Cash left today', formatPKR(this.#atm.remainingDailyLimit())],
    ]);
    this.#term.line();
    this.#term.line(box(lines, { title: 'Balance Inquiry', width: 52 }));
  }

  async #fastCash(): Promise<void> {
    const presets = this.#atm.config.fastCash;
    this.#term.line();
    const half = Math.ceil(presets.length / 2);
    const entry = (i: number) => {
      const amount = presets[i];
      return amount === undefined ? '' : `${c.yellow(String(i + 1))}  ${formatPKR(amount).padEnd(12)}`;
    };
    const rows = Array.from({ length: half }, (_, i) => `${entry(i)}      ${entry(i + half)}`);
    this.#term.line(box([...rows, RULE, `${c.yellow('0')}  Back to main menu`], { title: 'Fast Cash', width: 52 }));

    for (;;) {
      const choice = await this.#term.ask(`  ${c.cyan('?')} Choose an amount: `);
      if (choice === '0' || choice === '') return;
      const amount = presets[Number(choice) - 1];
      if (!/^\d+$/.test(choice) || amount === undefined) {
        this.#error(`Choose 1-${presets.length}, or 0 to go back.`);
        continue;
      }
      return this.#dispense(amount);
    }
  }

  async #withdraw(): Promise<void> {
    const { denominations, maxWithdrawalPerTransaction } = this.#atm.config;
    const smallest = Math.min(...denominations);
    this.#term.line();
    this.#term.line(
      c.gray(
        `  Notes available: ${denominations.map(formatPKR).join(', ')}. ` +
          `Max ${formatPKR(maxWithdrawalPerTransaction)} per transaction.`,
      ),
    );
    const amount = await this.#askAmount(
      `Amount to withdraw ${c.gray(`(multiple of ${smallest}, 0 to cancel)`)}: `,
      (value) => void this.#atm.previewWithdrawal(value),
    );
    if (amount !== null) await this.#dispense(amount);
  }

  async #dispense(amount: number): Promise<void> {
    await this.#processing('Counting notes');
    const { transaction, notes } = this.#atm.withdraw(amount);
    this.#term.line();
    this.#term.line(this.#notesTable(notes));
    this.#success(`Please collect your cash: ${c.bold(formatPKR(amount))}.`);
    this.#info(`Remaining balance: ${c.bold(formatPKR(transaction.balanceAfter))}`);
    await this.#offerReceipt(transaction);
  }

  #notesTable(notes: readonly NoteBundle[]): string {
    const rows = notes.map(({ note, count }) => [formatPKR(note), `x ${count}`, formatPKR(note * count)]);
    const total = notes.reduce((sum, { note, count }) => sum + note * count, 0);
    const pieces = notes.reduce((sum, { count }) => sum + count, 0);
    rows.push([c.bold('Total'), c.bold(`${pieces} notes`), c.bold(formatPKR(total))]);
    return table(
      [{ header: 'Note' }, { header: 'Count', align: 'right' }, { header: 'Amount', align: 'right' }],
      rows,
    );
  }

  async #deposit(): Promise<void> {
    const { depositMultiple, maxDepositPerTransaction } = this.#atm.config;
    this.#term.line();
    this.#term.line(
      c.gray(
        `  Insert cash in multiples of ${formatPKR(depositMultiple)}. ` +
          `Max ${formatPKR(maxDepositPerTransaction)} per transaction.`,
      ),
    );
    const amount = await this.#askAmount(`Amount to deposit ${c.gray('(0 to cancel)')}: `, (value) => {
      if (value % depositMultiple !== 0) {
        throw new AtmError('INVALID_DENOMINATION', `Deposits must be in multiples of ${formatPKR(depositMultiple)}.`);
      }
      if (value > maxDepositPerTransaction) {
        throw new AtmError('LIMIT_EXCEEDED', `Maximum deposit is ${formatPKR(maxDepositPerTransaction)}.`);
      }
    });
    if (amount === null) return;
    if (!(await this.#confirm(`Deposit ${c.bold(formatPKR(amount))} into ${this.#atm.customer.maskedNumber}?`))) {
      return this.#info('Deposit cancelled.');
    }
    await this.#processing('Counting deposited notes');
    const transaction = this.#atm.deposit(amount);
    this.#term.line();
    this.#success(`${formatPKR(amount)} deposited successfully.`);
    this.#info(`New balance: ${c.bold(formatPKR(transaction.balanceAfter))}`);
    await this.#offerReceipt(transaction);
  }

  async #transfer(): Promise<void> {
    this.#term.line();
    let recipient: { number: string; holder: string } | null = null;
    while (!recipient) {
      const identifier = await this.#term.ask(
        `  ${c.cyan('?')} Recipient account number or username ${c.gray('(0 to cancel)')}: `,
      );
      if (identifier === '0' || identifier === '') return;
      try {
        recipient = this.#atm.findRecipient(identifier);
      } catch (error) {
        if (!(error instanceof AtmError)) throw error;
        this.#error(error.message);
      }
    }
    this.#info(`Recipient: ${c.bold(recipient.holder)} (${maskAccount(recipient.number)})`);

    const { maxTransferPerTransaction } = this.#atm.config;
    const amount = await this.#askAmount(`Amount to transfer ${c.gray('(0 to cancel)')}: `, (value) => {
      if (value > maxTransferPerTransaction) {
        throw new AtmError('LIMIT_EXCEEDED', `Maximum transfer is ${formatPKR(maxTransferPerTransaction)}.`);
      }
    });
    if (amount === null) return;
    if (!(await this.#confirm(`Send ${c.bold(formatPKR(amount))} to ${recipient.holder}?`))) {
      return this.#info('Transfer cancelled.');
    }
    await this.#processing('Transferring');
    const { debit } = this.#atm.transfer(recipient.number, amount);
    this.#term.line();
    this.#success(`${formatPKR(amount)} sent to ${recipient.holder}. Reference ${debit.reference}.`);
    this.#info(`Remaining balance: ${c.bold(formatPKR(debit.balanceAfter))}`);
    await this.#offerReceipt(debit, recipient.holder);
  }

  async #statement(): Promise<void> {
    await this.#processing('Loading statement');
    const transactions = this.#atm.miniStatement(10);
    this.#term.line();
    this.#term.line(c.bold(`  Mini Statement  ·  ${this.#atm.customer.holder}  ·  ${this.#atm.customer.maskedNumber}`));
    if (transactions.length === 0) {
      this.#info('No transactions yet.');
      return;
    }
    const rows = transactions.map((t) => [
      formatDateTime(new Date(t.timestamp)),
      t.reference,
      describeTransaction(t),
      isCredit(t.type) ? c.green(signedAmount(t)) : c.red(signedAmount(t)),
      formatPKR(t.balanceAfter),
    ]);
    this.#term.line(
      table(
        [
          { header: 'Date & time' },
          { header: 'Ref' },
          { header: 'Description' },
          { header: 'Amount', align: 'right' },
          { header: 'Balance', align: 'right' },
        ],
        rows,
      ),
    );
    this.#term.line(c.gray(`  Showing the last ${transactions.length} transaction(s), newest first.`));
  }

  async #changePin(): Promise<void> {
    this.#term.line();
    const current = await this.#term.askSecret(`  ${c.cyan('?')} Current PIN: `, { maxLength: 6 });
    const next = await this.#term.askSecret(`  ${c.cyan('?')} New PIN (4-6 digits): `, { maxLength: 6 });
    const confirm = await this.#term.askSecret(`  ${c.cyan('?')} Re-enter new PIN: `, { maxLength: 6 });
    if (next !== confirm) {
      this.#error('The new PINs do not match. Your PIN was not changed.');
      return;
    }
    await this.#processing('Updating PIN');
    try {
      this.#atm.changePin(current, next);
    } catch (error) {
      if (error instanceof AtmError && error.code === 'ACCOUNT_LOCKED') {
        this.#error(`${error.message} Please take your card.`);
        return;
      }
      throw error;
    }
    this.#success('Your PIN has been changed. Use the new PIN next time you sign in.');
  }

  // ───────────────────────────── helpers ─────────────────────────────

  /**
   * Prompts until a valid amount is entered; `validate` should throw an
   * `AtmError` to reject a value. Returns `null` if the user cancels with 0.
   */
  async #askAmount(prompt: string, validate: (amount: number) => void): Promise<number | null> {
    for (;;) {
      const raw = await this.#term.ask(`  ${c.cyan('?')} ${prompt}`);
      if (raw === '0' || raw === '') return null;
      const amount = parseAmount(raw);
      if (amount === null) {
        this.#error('Please enter a whole number of rupees, e.g. 5000.');
        continue;
      }
      try {
        validate(amount);
        return amount;
      } catch (error) {
        if (!(error instanceof AtmError)) throw error;
        this.#error(error.message);
      }
    }
  }

  async #confirm(question: string): Promise<boolean> {
    for (;;) {
      const answer = (await this.#term.ask(`  ${c.cyan('?')} ${question} ${c.gray('(y/n)')}: `)).toLowerCase();
      if (answer === 'y' || answer === 'yes') return true;
      if (answer === 'n' || answer === 'no') return false;
      this.#error('Please answer y or n.');
    }
  }

  async #offerReceipt(transaction: Transaction, counterpartyName?: string): Promise<void> {
    if (!(await this.#confirm('Print a receipt?'))) return;
    const { config } = this.#atm;
    const details: Array<readonly [string, string]> = [
      ['Date & time', formatDateTime(new Date(transaction.timestamp))],
      ['ATM ID', config.id],
      ['Reference', transaction.reference],
      ['Account', this.#atm.customer.maskedNumber],
      ['Transaction', transactionLabel(transaction.type)],
    ];
    if (transaction.counterparty) {
      const who = counterpartyName ? `${counterpartyName} ` : '';
      details.push([transaction.type === 'TRANSFER_OUT' ? 'To' : 'From', `${who}${maskAccount(transaction.counterparty)}`]);
    }
    details.push(['Amount', c.bold(formatPKR(transaction.amount))], ['Balance', formatPKR(transaction.balanceAfter)]);

    const width = 44;
    const centered = (text: string) => center(text, width - 2);
    const lines: BoxLine[] = [
      centered(c.bold(BANK_NAME.toUpperCase())),
      centered(c.gray('Transaction Receipt')),
      RULE,
      ...keyValues(details, 12).map((l) => ` ${l}`),
      RULE,
      centered(c.gray('Thank you for banking with us!')),
    ];
    this.#term.line();
    this.#term.line(box(lines, { width, color: c.gray }));
  }

  async #processing(label: string): Promise<void> {
    if (!this.#term.interactive) return;
    const frames = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
    for (let i = 0; i < 8; i++) {
      this.#term.write(`\r  ${c.cyan(frames[i % frames.length] ?? '')} ${c.gray(`${label}...`)}`);
      await new Promise((resolve) => setTimeout(resolve, 70));
    }
    this.#term.write('\r\u001b[2K');
  }

  #goodbye(): void {
    this.#term.line();
    this.#info(`Thank you for using ${BANK_NAME}. Goodbye!`);
  }

  #persist(): void {
    this.#options.persist?.();
  }

  #success(message: string): void {
    this.#term.line(`  ${c.green('✔')} ${message}`);
  }

  #error(message: string): void {
    this.#term.line(`  ${c.red('✖')} ${c.red(message)}`);
  }

  #info(message: string): void {
    this.#term.line(`  ${c.blue('ℹ')} ${message}`);
  }
}
