import { createInterface, emitKeypressEvents, type Interface } from 'node:readline';
import { applyKeypress, type EditorOptions, type Keypress } from './line-editor.js';

/** Raised when input ends (EOF / Ctrl+D) or the user presses Ctrl+C. */
export class InputClosedError extends Error {
  override readonly name = 'InputClosedError';

  constructor(readonly reason: 'eof' | 'interrupt') {
    super(reason === 'eof' ? 'Input stream closed' : 'Interrupted by user');
  }
}

export interface AskOptions {
  maxLength?: number;
}

/**
 * All terminal I/O goes through this class.
 *
 * - Interactive (TTY): raw-mode line editor, so PINs can be masked with `*`.
 * - Scripted (piped stdin): reads one line per prompt from a queue, so the app
 *   can be driven by `printf '...' | atm-cli` in demos and end-to-end tests.
 *   The answer is echoed so the transcript reads like a real session.
 */
export class Terminal {
  readonly interactive: boolean;
  readonly #input: NodeJS.ReadStream;
  readonly #output: NodeJS.WriteStream;

  // Scripted mode state.
  #reader: Interface | null = null;
  readonly #lines: string[] = [];
  readonly #waiting: Array<{ resolve: (line: string) => void; reject: (e: Error) => void }> = [];
  #closed = false;

  // Interactive mode state.
  #rawMode = false;
  #activeKeypress: ((str: string | undefined, key: Keypress | undefined) => void) | null = null;
  /** Keys typed while no prompt was waiting (type-ahead), replayed in order. */
  readonly #pendingKeys: Array<[string | undefined, Keypress | undefined]> = [];
  readonly #onIdleInterrupt: (() => void) | undefined;

  constructor(
    options: {
      input?: NodeJS.ReadStream;
      output?: NodeJS.WriteStream;
      /** Called when Ctrl+C is pressed in raw mode while no prompt is active. */
      onIdleInterrupt?: () => void;
    } = {},
  ) {
    const { input = process.stdin, output = process.stdout } = options;
    this.#input = input;
    this.#output = output;
    this.#onIdleInterrupt = options.onIdleInterrupt;
    this.interactive = input.isTTY === true && output.isTTY === true;
  }

  write(text: string): void {
    this.#output.write(text);
  }

  line(text = ''): void {
    this.#output.write(`${text}\n`);
  }

  ask(prompt: string, options: AskOptions = {}): Promise<string> {
    return this.#read(prompt, { ...options, mask: false });
  }

  askSecret(prompt: string, options: AskOptions = {}): Promise<string> {
    return this.#read(prompt, { ...options, mask: true });
  }

  /** Releases stdin so the process can exit. */
  close(): void {
    this.#reader?.close();
    this.#reader = null;
    this.#activeKeypress = null;
    // Stop reading *before* leaving raw mode: on Windows, switching a tty
    // that is still being read back to line mode starts a blocking line read
    // that would keep the process alive.
    this.#input.pause();
    if (this.#rawMode) {
      this.#input.off('keypress', this.#onKeypress);
      this.#input.setRawMode(false);
      this.#rawMode = false;
    }
  }

  async #read(prompt: string, options: EditorOptions): Promise<string> {
    this.write(prompt);
    if (this.interactive) return this.#readRaw(options);
    const answer = await this.#readScripted();
    const shown = options.mask ? '*'.repeat(answer.length) : answer;
    this.line(shown);
    return answer.trim();
  }

  #readRaw(options: EditorOptions): Promise<string> {
    this.#startRawMode();
    return new Promise((resolve, reject) => {
      let value = '';
      this.#activeKeypress = (str, key) => {
        const result = applyKeypress(value, str, key, options);
        value = result.value;
        if (result.echo) this.write(result.echo);
        if (result.status === 'editing') return;

        this.#activeKeypress = null;
        if (result.status === 'submit') resolve(value.trim());
        else reject(new InputClosedError(result.status));
      };
      this.#drainPendingKeys();
    });
  }

  /**
   * Raw mode is switched on once and kept on for the whole session: toggling
   * it between prompts drops keystrokes on Windows consoles. Keys pressed
   * while no prompt is active are queued (type-ahead), except Ctrl+C.
   */
  #startRawMode(): void {
    if (this.#rawMode) return;
    this.#rawMode = true;
    const input = this.#input;
    emitKeypressEvents(input);
    input.setRawMode(true);
    input.on('keypress', this.#onKeypress);
    input.resume();
  }

  readonly #onKeypress = (str: string | undefined, key: Keypress | undefined): void => {
    if (this.#activeKeypress) {
      this.#activeKeypress(str, key);
    } else if (key?.ctrl && key.name === 'c') {
      this.#onIdleInterrupt?.();
    } else {
      this.#pendingKeys.push([str, key]);
    }
  };

  #drainPendingKeys(): void {
    while (this.#activeKeypress && this.#pendingKeys.length > 0) {
      const [str, key] = this.#pendingKeys.shift() ?? [];
      this.#activeKeypress(str, key);
    }
  }

  #readScripted(): Promise<string> {
    this.#ensureReader();
    const next = this.#lines.shift();
    if (next !== undefined) return Promise.resolve(next);
    if (this.#closed) return Promise.reject(new InputClosedError('eof'));
    return new Promise((resolve, reject) => this.#waiting.push({ resolve, reject }));
  }

  #ensureReader(): void {
    if (this.#reader || this.#closed) return;
    const reader = createInterface({ input: this.#input, terminal: false, crlfDelay: Infinity });
    reader.on('line', (line) => {
      const waiter = this.#waiting.shift();
      if (waiter) waiter.resolve(line);
      else this.#lines.push(line);
    });
    reader.on('close', () => {
      this.#closed = true;
      for (const waiter of this.#waiting.splice(0)) waiter.reject(new InputClosedError('eof'));
    });
    this.#reader = reader;
  }
}
