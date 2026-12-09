import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { optimizePathData, tokenizePath } from '../src/path.js';

describe('tokenizePath', () => {
  it('splits commands and numbers, including implicit decimals and exponents', () => {
    assert.deepEqual(tokenizePath('M10 20.5-.5e2'), [
      { kind: 'command', value: 'M' },
      { kind: 'number', value: 10 },
      { kind: 'number', value: 20.5 },
      { kind: 'number', value: -50 },
    ]);
  });

  it('rejects unknown commands', () => {
    assert.throws(() => tokenizePath('M10 10 X20'), /Unknown path command/);
  });
});

describe('optimizePathData', () => {
  it('rounds coordinates and drops redundant separators', () => {
    assert.equal(optimizePathData('M 10.1234 20.5678 L 30.1 40.2', 2), 'M10.12 20.57L30.1 40.2');
  });

  it('uses leading-dot and minus separators instead of spaces', () => {
    assert.equal(optimizePathData('M 0.5 0.5 L -1 -2', 3), 'M.5.5L-1-2');
  });

  it('turns coordinate pairs after M into implicit linetos', () => {
    assert.equal(optimizePathData('M 10 10 20 20 30 30', 3), 'M10 10 20 20 30 30');
  });

  it('collapses repeated closepath commands', () => {
    assert.equal(optimizePathData('M10 10L20 20ZZ', 3), 'M10 10L20 20Z');
  });

  it('keeps arc flags as single digits', () => {
    assert.equal(optimizePathData('M10 10 A 5 5 0 0 1 20 20', 3), 'M10 10A5 5 0 0 1 20 20');
  });

  it('rounds curve control points', () => {
    assert.equal(
      optimizePathData('M 10.1234 50.9876 C 40.1111 10.2222, 80.3333 90.4444, 110.5555 50.6666', 2),
      'M10.12 50.99C40.11 10.22 80.33 90.44 110.56 50.67',
    );
  });

  it('leaves an unparseable path untouched rather than corrupting it', () => {
    assert.equal(optimizePathData('M10 10 @ 20', 3), 'M10 10 @ 20');
    assert.equal(optimizePathData('10 20', 3), '10 20');
  });

  it('handles a path that is only a moveto', () => {
    assert.equal(optimizePathData('M 5.000 5.000', 3), 'M5 5');
  });
});
