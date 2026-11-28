/**
 * Tiny zero-dependency ANSI styling helper. Colours are enabled only when
 * writing to a real terminal, and honour the NO_COLOR / FORCE_COLOR conventions.
 */

let colorEnabled = detectColorSupport();

export function detectColorSupport(
  env: NodeJS.ProcessEnv = process.env,
  stream: { isTTY?: boolean } = process.stdout,
): boolean {
  if (env['NO_COLOR'] !== undefined && env['NO_COLOR'] !== '') return false;
  if (env['FORCE_COLOR'] !== undefined) return env['FORCE_COLOR'] !== '0';
  return stream.isTTY === true && env['TERM'] !== 'dumb';
}

export function setColorEnabled(enabled: boolean): void {
  colorEnabled = enabled;
}

type Style = (text: string) => string;

const style =
  (open: number, close: number): Style =>
  (text) =>
    colorEnabled ? `\u001b[${open}m${text}\u001b[${close}m` : text;

export const c = {
  bold: style(1, 22),
  dim: style(2, 22),
  italic: style(3, 23),
  red: style(31, 39),
  green: style(32, 39),
  yellow: style(33, 39),
  blue: style(34, 39),
  magenta: style(35, 39),
  cyan: style(36, 39),
  gray: style(90, 39),
} satisfies Record<string, Style>;

const ANSI_PATTERN = /\u001b\[[0-9;?]*[A-Za-z]/g;

export function stripAnsi(text: string): string {
  return text.replace(ANSI_PATTERN, '');
}

/** Printable width of a string, ignoring ANSI escape codes. */
export function visibleWidth(text: string): number {
  return [...stripAnsi(text)].length;
}

export function padEnd(text: string, width: number): string {
  return text + ' '.repeat(Math.max(width - visibleWidth(text), 0));
}

export function padStart(text: string, width: number): string {
  return ' '.repeat(Math.max(width - visibleWidth(text), 0)) + text;
}

export function center(text: string, width: number): string {
  const space = Math.max(width - visibleWidth(text), 0);
  const left = Math.floor(space / 2);
  return ' '.repeat(left) + text + ' '.repeat(space - left);
}
