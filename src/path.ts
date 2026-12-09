// SVG path data (`d` attribute) optimizer.
// Tokenizes the command stream, rounds coordinates to the configured
// precision, then re-emits it with the minimum legal separators: a space is
// only kept where two numbers would otherwise run together, and coordinate
// pairs after an initial moveto become implicit linetos.

import { formatNumber } from './numbers.js';

type Token = { kind: 'command'; value: string } | { kind: 'number'; value: number };

const COMMAND_ARITY: Record<string, number> = {
  M: 2, m: 2, L: 2, l: 2, T: 2, t: 2,
  H: 1, h: 1, V: 1, v: 1,
  C: 6, c: 6, S: 4, s: 4, Q: 4, q: 4,
  A: 7, a: 7, Z: 0, z: 0,
};

const NUMBER_RE = /-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;

/** Split path data into command and number tokens. Throws on garbage. */
export function tokenizePath(d: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < d.length) {
    const ch = d[i] ?? '';
    if (ch === ' ' || ch === ',' || ch === '\n' || ch === '\r' || ch === '\t') {
      i++;
      continue;
    }
    if (/[A-Za-z]/.test(ch)) {
      if (!(ch in COMMAND_ARITY)) throw new Error(`Unknown path command "${ch}"`);
      tokens.push({ kind: 'command', value: ch });
      i++;
      continue;
    }
    NUMBER_RE.lastIndex = i;
    const m = NUMBER_RE.exec(d);
    if (!m) throw new Error(`Unexpected character "${ch}" in path data`);
    tokens.push({ kind: 'number', value: Number(m[0]) });
    i += m[0].length;
  }
  return tokens;
}

/** Does the next number need a separator after the previous emitted text? */
function needsSeparator(prev: string, next: string): boolean {
  if (prev === '') return false;
  if (/[A-Za-z]$/.test(prev)) return false;
  // A leading '-' or '.' on the next number separates it from the previous.
  if (next.startsWith('-') || next.startsWith('.')) return false;
  return true;
}

/**
 * Optimize path data. Returns the original string unchanged if it cannot be
 * parsed, so a weird-but-valid path is never corrupted.
 */
export function optimizePathData(d: string, precision: number): string {
  let tokens: Token[];
  try {
    tokens = tokenizePath(d);
  } catch {
    return d;
  }

  let out = '';
  let command = '';
  let remainingInGroup = 0;
  let movetoPairs = 0; // coordinate pairs seen after the current M/m
  let prevWasNumber = false;

  const emitNumber = (n: number): void => {
    const s = formatNumber(n, precision);
    if (prevWasNumber && needsSeparator(out, s)) out += ' ';
    out += s;
    prevWasNumber = true;
  };

  for (const token of tokens) {
    if (token.kind === 'command') {
      const cmd = token.value;
      if ((cmd === 'Z' || cmd === 'z') && out.endsWith('Z')) continue; // drop duplicate closepath
      if (cmd === 'Z' || cmd === 'z') {
        out += 'Z';
        prevWasNumber = false;
        command = '';
        remainingInGroup = 0;
        movetoPairs = 0;
        continue;
      }
      // A new command resets the group; for M/m the following pairs are
      // implicit linetos, so we emit the command once and let numbers flow.
      command = cmd;
      remainingInGroup = COMMAND_ARITY[cmd] ?? 0;
      movetoPairs = 0;
      out += cmd;
      prevWasNumber = false;
      continue;
    }

    // Number token: implicit command repetition when a group is exhausted.
    if (command === '') {
      // Numbers with no command are invalid; leave the path untouched.
      return d;
    }
    if (remainingInGroup === 0) {
      if (command === 'M') command = 'L';
      else if (command === 'm') command = 'l';
      remainingInGroup = COMMAND_ARITY[command] ?? 0;
      // Implicit repetition needs no separator beyond the number rules.
    }
    if ((command === 'M' || command === 'm') && remainingInGroup === COMMAND_ARITY[command]) {
      movetoPairs++;
    }
    emitNumber(token.value);
    remainingInGroup--;
    void movetoPairs;
  }

  return out;
}
