import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { optimizeSvg } from '../src/optimizer.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const EXAMPLES = join(HERE, '..', '..', 'examples');

describe('optimizer passes', () => {
  it('removes comments and the DOCTYPE', () => {
    const { svg } = optimizeSvg('<!-- hi --><!DOCTYPE svg><svg><circle r="1"/></svg>');
    assert.equal(svg, '<svg><circle r="1"/></svg>');
  });

  it('keeps the XML declaration', () => {
    const { svg } = optimizeSvg('<?xml version="1.0"?><svg/>');
    assert.equal(svg, '<?xml version="1.0"?><svg/>');
  });

  it('drops default attributes and empty attributes', () => {
    const { svg } = optimizeSvg('<svg><rect fill="#000000" stroke="none" opacity="1.0" class="" width="10"/></svg>');
    assert.equal(svg, '<svg><rect width="10"/></svg>');
  });

  it('shortens colors in presentation attributes', () => {
    const { svg } = optimizeSvg('<svg><rect fill="#ff0000" stroke="rgb(0, 0, 255)"/></svg>');
    assert.equal(svg, '<svg><rect fill="red" stroke="blue"/></svg>');
  });

  it('rounds numeric attributes and transforms', () => {
    const { svg } = optimizeSvg('<svg><g transform="translate(10.1234, 5)"><rect x="1.23456" width="100.5"/></g></svg>');
    assert.equal(svg, '<svg><g transform="translate(10.123, 5)"><rect x="1.235" width="100.5"/></g></svg>');
  });

  it('prunes empty groups and collapses indentation whitespace', () => {
    const { svg } = optimizeSvg('<svg>\n  <g></g>\n  <g>   </g>\n  <rect x="1"/>\n</svg>');
    assert.equal(svg, '<svg><rect x="1"/></svg>');
  });

  it('keeps whitespace inside <text> elements', () => {
    const { svg } = optimizeSvg('<svg><text><tspan>hello</tspan> <tspan>world</tspan></text></svg>');
    assert.equal(svg, '<svg><text><tspan>hello</tspan> <tspan>world</tspan></text></svg>');
  });

  it('removes ids that nothing references, but keeps referenced ones', () => {
    const { svg } = optimizeSvg(
      '<svg><defs><linearGradient id="g1"><stop offset="0"/></linearGradient></defs>' +
      '<rect id="unused" fill="url(#g1)"/></svg>',
    );
    assert.match(svg, /id="g1"/);
    assert.doesNotMatch(svg, /id="unused"/);
  });

  it('keeps every id when a <style> block could reference it', () => {
    const { svg } = optimizeSvg('<svg><style>#a{fill:red}</style><rect id="a"/></svg>');
    assert.match(svg, /id="a"/);
  });

  it('keeps metadata by default and strips it on request', () => {
    const input = '<svg><title>T</title><desc>D</desc><metadata>M</metadata><rect x="1"/></svg>';
    assert.equal(optimizeSvg(input).svg, input);
    const stripped = optimizeSvg(input, { precision: 3, stripMetadata: true, stripDimensions: false });
    assert.equal(stripped.svg, '<svg><rect x="1"/></svg>');
  });

  it('keeps width/height by default and strips them with a viewBox on request', () => {
    const input = '<svg width="120" height="120" viewBox="0 0 120 120"><rect x="1"/></svg>';
    assert.equal(optimizeSvg(input).svg, input);
    const stripped = optimizeSvg(input, { precision: 3, stripMetadata: false, stripDimensions: true });
    assert.equal(stripped.svg, '<svg viewBox="0 0 120 120"><rect x="1"/></svg>');
  });

  it('does not strip dimensions without a viewBox', () => {
    const input = '<svg width="120" height="120"><rect x="1"/></svg>';
    const out = optimizeSvg(input, { precision: 3, stripMetadata: false, stripDimensions: true });
    assert.equal(out.svg, input);
  });

  it('reports per-pass savings that add up to the total', () => {
    const input = '<!-- c --><svg><rect fill="#ff0000" x="1.23456"/></svg>';
    const { svg, savings } = optimizeSvg(input);
    const total = Buffer.byteLength(input, 'utf8') - Buffer.byteLength(svg, 'utf8');
    const summed = Object.values(savings).reduce((a, b) => a + b, 0);
    assert.equal(summed, total);
    assert.ok((savings['comments'] ?? 0) > 0);
    assert.ok((savings['attributes'] ?? 0) > 0);
  });

  it('throws a parse error for malformed SVG', () => {
    assert.throws(() => optimizeSvg('<svg><g></svg>'), /Mismatched closing tag/);
  });
});

describe('optimizer on the example files', () => {
  it('shrinks logo.svg and keeps its structure', () => {
    const input = readFileSync(join(EXAMPLES, 'logo.svg'), 'utf8');
    const { svg } = optimizeSvg(input);
    assert.ok(svg.length < input.length);
    assert.match(svg, /linearGradient id="grad1"/);
    assert.match(svg, /fill="url\(#grad1\)"/);
    assert.doesNotMatch(svg, /unused-group/);
    assert.match(svg, /stop-color="red"/); // gradient stop #ff0000 -> red
    assert.match(svg, /fill="#ff0"/); // star #ffff00 -> #ff0
  });

  it('shrinks waves.svg', () => {
    const input = readFileSync(join(EXAMPLES, 'waves.svg'), 'utf8');
    const { svg } = optimizeSvg(input);
    assert.ok(svg.length < input.length);
    assert.match(svg, /stroke="red"/);
    assert.match(svg, /translate\(100, 10\) scale\(1\)/);
  });
});
