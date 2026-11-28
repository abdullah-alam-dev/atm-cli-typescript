/**
 * A minimal, pure line editor used for interactive (raw-mode) input.
 * Keeping it free of I/O means masking, backspace and Ctrl+C handling are
 * unit-testable without a real terminal.
 */

/** Shape of the `key` argument emitted by Node's `keypress` events. */
export interface Keypress {
  name?: string | undefined;
  ctrl?: boolean | undefined;
  meta?: boolean | undefined;
  sequence?: string | undefined;
}

export interface EditorOptions {
  /** Echo `*` instead of the typed characters. */
  mask?: boolean;
  maxLength?: number;
}

export type EditorResult =
  | { status: 'editing'; value: string; echo: string }
  | { status: 'submit'; value: string; echo: string }
  | { status: 'interrupt'; value: string; echo: string }
  | { status: 'eof'; value: string; echo: string };

export function applyKeypress(
  value: string,
  str: string | undefined,
  key: Keypress | undefined,
  options: EditorOptions = {},
): EditorResult {
  const name = key?.name;

  if (key?.ctrl && name === 'c') return { status: 'interrupt', value, echo: '\n' };
  if (key?.ctrl && name === 'd' && value === '') return { status: 'eof', value, echo: '\n' };
  if (name === 'return' || name === 'enter') return { status: 'submit', value, echo: '\n' };

  if (name === 'backspace') {
    if (value === '') return { status: 'editing', value, echo: '' };
    const chars = [...value];
    chars.pop();
    return { status: 'editing', value: chars.join(''), echo: '\b \b' };
  }
  if (key?.ctrl && name === 'u') {
    const erase = '\b \b'.repeat([...value].length);
    return { status: 'editing', value: '', echo: erase };
  }

  if (str === undefined || key?.ctrl || key?.meta || !isPrintable(str)) {
    return { status: 'editing', value, echo: '' };
  }

  const room = (options.maxLength ?? Number.POSITIVE_INFINITY) - [...value].length;
  const accepted = [...str].slice(0, Math.max(room, 0)).join('');
  if (accepted === '') return { status: 'editing', value, echo: '' };
  return {
    status: 'editing',
    value: value + accepted,
    echo: options.mask ? '*'.repeat([...accepted].length) : accepted,
  };
}

function isPrintable(str: string): boolean {
  return [...str].every((ch) => {
    const code = ch.codePointAt(0) ?? 0;
    return code >= 0x20 && code !== 0x7f;
  });
}
