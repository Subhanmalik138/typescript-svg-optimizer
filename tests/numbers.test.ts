import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatNumber, roundNumericList, roundTransform, shortenColor, shortenColorsInStyle } from '../src/numbers.js';

describe('formatNumber', () => {
  it('rounds to the requested precision', () => {
    assert.equal(formatNumber(1.23456, 3), '1.235');
    assert.equal(formatNumber(1.23444, 3), '1.234');
    assert.equal(formatNumber(10.5, 0), '11');
  });

  it('drops the leading zero before a decimal point', () => {
    assert.equal(formatNumber(0.5, 3), '.5');
    assert.equal(formatNumber(-0.25, 3), '-.25');
  });

  it('normalizes negative zero and integers', () => {
    assert.equal(formatNumber(-0.0001, 3), '0');
    assert.equal(formatNumber(60, 3), '60');
    assert.equal(formatNumber(2.0, 3), '2');
  });

  it('handles non-finite input defensively', () => {
    assert.equal(formatNumber(NaN, 3), '0');
    assert.equal(formatNumber(Infinity, 3), '0');
  });
});

describe('roundNumericList', () => {
  it('rounds comma- and space-separated values', () => {
    assert.equal(roundNumericList('0 0 120.4567 120', 2), '0 0 120.46 120');
    assert.equal(roundNumericList('10,20,30.555', 1), '10 20 30.6');
  });

  it('leaves non-numeric tokens untouched', () => {
    assert.equal(roundNumericList('a b', 3), 'a b');
  });
});

describe('roundTransform', () => {
  it('rounds numbers inside transform functions', () => {
    assert.equal(roundTransform('translate(100.1234, 10.5) scale(1)', 2), 'translate(100.12, 10.5) scale(1)');
    assert.equal(roundTransform('rotate(45.6789)', 1), 'rotate(45.7)');
  });
});

describe('shortenColor', () => {
  it('collapses #rrggbb to #rgb when pairs repeat', () => {
    assert.equal(shortenColor('#ffffff'), '#fff');
    assert.equal(shortenColor('#112233'), '#123');
  });

  it('prefers a shorter named color', () => {
    assert.equal(shortenColor('#ff0000'), 'red');
    assert.equal(shortenColor('#0000ff'), 'blue');
    assert.equal(shortenColor('#00ff00'), 'lime');
  });

  it('keeps the hex form when no shorter form exists', () => {
    assert.equal(shortenColor('#123456'), '#123456');
    assert.equal(shortenColor('#abcdef'), '#abcdef');
  });

  it('converts rgb() to the shortest hex or name', () => {
    assert.equal(shortenColor('rgb(255, 0, 0)'), 'red');
    assert.equal(shortenColor('rgb(18, 52, 86)'), '#123456');
    assert.equal(shortenColor('rgba(255, 0, 0, 1)'), 'red');
  });

  it('leaves rgba() with real transparency and keywords alone', () => {
    assert.equal(shortenColor('rgba(255, 0, 0, 0.5)'), 'rgba(255, 0, 0, 0.5)');
    assert.equal(shortenColor('currentColor'), 'currentcolor');
    assert.equal(shortenColor('none'), 'none');
  });
});

describe('shortenColorsInStyle', () => {
  it('shortens colors inside a style attribute', () => {
    assert.equal(
      shortenColorsInStyle('fill:#ff0000;stroke:#112233'),
      'fill:red;stroke:#123',
    );
  });
});
