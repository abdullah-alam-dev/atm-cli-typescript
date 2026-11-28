import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { applyKeypress, type EditorOptions, type Keypress } from '../src/cli/line-editor.js';

/** Feeds a sequence of keypresses through the editor, collecting the echo. */
function type(keys: Array<[string | undefined, Keypress]>, options?: EditorOptions) {
  let value = '';
  let echo = '';
  let status = 'editing';
  for (const [str, key] of keys) {
    const result = applyKeypress(value, str, key, options);
    value = result.value;
    echo += result.echo;
    status = result.status;
    if (status !== 'editing') break;
  }
  return { value, echo, status };
}

const char = (ch: string): [string, Keypress] => [ch, { name: ch, sequence: ch }];
const enter: [string, Keypress] = ['\r', { name: 'return', sequence: '\r' }];
const backspace: [string, Keypress] = ['\b', { name: 'backspace', sequence: '\b' }];

describe('applyKeypress', () => {
  it('echoes typed characters and submits on Enter', () => {
    assert.deepEqual(type([char('4'), char('2'), enter]), { value: '42', echo: '42\n', status: 'submit' });
  });

  it('masks secret input with asterisks', () => {
    const result = type([char('6'), char('7'), char('8'), char('2'), char('5'), enter], { mask: true });
    assert.equal(result.value, '67825');
    assert.equal(result.echo, '*****\n');
  });

  it('supports backspace, and ignores it on an empty line', () => {
    const result = type([backspace, char('1'), char('2'), backspace, char('3'), enter], { mask: true });
    assert.equal(result.value, '13');
    assert.equal(result.echo, '**\b \b*\n');
  });

  it('stops accepting characters at maxLength', () => {
    const keys = '12345678'.split('').map(char);
    assert.equal(type([...keys, enter], { maxLength: 6 }).value, '123456');
  });

  it('reports Ctrl+C as an interrupt and Ctrl+D on an empty line as EOF', () => {
    assert.equal(type([char('1'), [undefined, { name: 'c', ctrl: true }]]).status, 'interrupt');
    assert.equal(type([[undefined, { name: 'd', ctrl: true }]]).status, 'eof');
    assert.equal(type([char('1'), [undefined, { name: 'd', ctrl: true }]]).status, 'editing');
  });

  it('ignores arrow keys and other non-printable input', () => {
    const result = type([
      char('a'),
      [undefined, { name: 'left', sequence: '\u001b[D' }],
      ['\t', { name: 'tab', sequence: '\t' }],
      enter,
    ]);
    assert.equal(result.value, 'a');
  });
});
