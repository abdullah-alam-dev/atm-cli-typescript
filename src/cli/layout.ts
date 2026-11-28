import { c, center, padEnd, padStart, visibleWidth } from './ansi.js';

/** A full-width horizontal rule inside a box. */
export const RULE = Symbol('rule');
export type BoxLine = string | typeof RULE;

export interface BoxOptions {
  title?: string;
  /** Inner width; grows automatically to fit the content. */
  width?: number;
  align?: 'left' | 'center';
  color?: (text: string) => string;
  indent?: number;
}

/** Draws a rounded box around the given lines. */
export function box(lines: readonly BoxLine[], options: BoxOptions = {}): string {
  const { title, align = 'left', color = c.cyan, indent = 2 } = options;
  const contentWidth = Math.max(
    0,
    ...lines.map((line) => (line === RULE ? 0 : visibleWidth(line))),
  );
  const width = Math.max(options.width ?? 0, contentWidth + 2, title ? visibleWidth(title) + 4 : 0);
  const pad = ' '.repeat(indent);

  const top = title
    ? color('╭─ ') + c.bold(title) + color(` ${'─'.repeat(width - visibleWidth(title) - 3)}╮`)
    : color(`╭${'─'.repeat(width)}╮`);
  const out = [top];

  for (const line of lines) {
    if (line === RULE) {
      out.push(color(`├${'─'.repeat(width)}┤`));
      continue;
    }
    const inner = align === 'center' ? center(line, width) : ` ${padEnd(line, width - 1)}`;
    out.push(`${color('│')}${inner}${color('│')}`);
  }
  out.push(color(`╰${'─'.repeat(width)}╯`));
  return out.map((line) => pad + line).join('\n');
}

export type Align = 'left' | 'right';

export interface Column {
  header: string;
  align?: Align;
}

/** Renders rows as a bordered table with per-column alignment. */
export function table(columns: readonly Column[], rows: readonly string[][], indent = 2): string {
  const widths = columns.map((col, i) =>
    Math.max(visibleWidth(col.header), ...rows.map((row) => visibleWidth(row[i] ?? ''))),
  );
  const pad = ' '.repeat(indent);
  const line = (left: string, mid: string, right: string) =>
    c.gray(left + widths.map((w) => '─'.repeat(w + 2)).join(mid) + right);
  const cells = (values: readonly string[]) =>
    c.gray('│') +
    values
      .map((value, i) => {
        const width = widths[i] ?? 0;
        const text = columns[i]?.align === 'right' ? padStart(value, width) : padEnd(value, width);
        return ` ${text} `;
      })
      .join(c.gray('│')) +
    c.gray('│');

  return [
    line('┌', '┬', '┐'),
    cells(columns.map((col) => c.bold(col.header))),
    line('├', '┼', '┤'),
    ...rows.map((row) => cells(row)),
    line('└', '┴', '┘'),
  ]
    .map((l) => pad + l)
    .join('\n');
}

/** `label ........ value` pairs, aligned for use inside boxes. */
export function keyValues(pairs: ReadonlyArray<readonly [string, string]>, labelWidth?: number): string[] {
  const width = labelWidth ?? Math.max(...pairs.map(([label]) => visibleWidth(label)));
  return pairs.map(([label, value]) => `${c.gray(padEnd(label, width))}  ${value}`);
}
