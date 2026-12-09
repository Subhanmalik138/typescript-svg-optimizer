import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const CLI = join(HERE, '..', 'src', 'cli.js');
const EXAMPLES = join(HERE, '..', '..', 'examples');

function run(args: string[], input?: string) {
  return spawnSync(process.execPath, [CLI, ...args], {
    input,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
  });
}

describe('CLI', () => {
  let dir: string;
  before(() => { dir = mkdtempSync(join(tmpdir(), 'svgmin-test-')); });
  after(() => { rmSync(dir, { recursive: true, force: true }); });

  it('optimizes a single file to stdout and reports to stderr', () => {
    const file = join(EXAMPLES, 'logo.svg');
    const res = run([file]);
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /<svg/);
    assert.doesNotMatch(res.stdout, /unused-group/);
    assert.match(res.stderr, /logo\.svg: \d+ → \d+ bytes/);
  });

  it('reads SVG from stdin with -', () => {
    const res = run(['-'], '<svg><rect fill="#ff0000"/></svg>');
    assert.equal(res.status, 0, res.stderr);
    assert.equal(res.stdout.trim(), '<svg><rect fill="red"/></svg>');
  });

  it('writes to --out and leaves the input untouched', () => {
    const src = join(dir, 'a.svg');
    const outDir = join(dir, 'out');
    writeFileSync(src, '<svg><!-- x --><rect fill="#ffffff"/></svg>');
    const res = run(['--out', outDir, src]);
    assert.equal(res.status, 0, res.stderr);
    assert.equal(readFileSync(src, 'utf8'), '<svg><!-- x --><rect fill="#ffffff"/></svg>');
    assert.equal(readFileSync(join(outDir, 'a.svg'), 'utf8'), '<svg><rect fill="#fff"/></svg>');
  });

  it('overwrites in place with --in-place', () => {
    const src = join(dir, 'b.svg');
    writeFileSync(src, '<svg><rect fill="#ff0000"/></svg>');
    const res = run(['--in-place', src]);
    assert.equal(res.status, 0, res.stderr);
    assert.equal(readFileSync(src, 'utf8'), '<svg><rect fill="red"/></svg>');
  });

  it('emits a JSON report with --json', () => {
    const res = run(['--json', join(EXAMPLES, 'waves.svg')]);
    assert.equal(res.status, 0, res.stderr);
    const report = JSON.parse(res.stdout);
    assert.equal(report.files.length, 1);
    assert.ok(report.totalSavedBytes > 0);
    assert.equal(report.files[0].file, join(EXAMPLES, 'waves.svg'));
  });

  it('--check exits 1 when a file would change and 0 when clean', () => {
    const dirty = run(['--check', join(EXAMPLES, 'logo.svg')]);
    assert.equal(dirty.status, 1);
    const cleanFile = join(dir, 'clean.svg');
    writeFileSync(cleanFile, '<svg><rect fill="red"/></svg>');
    const clean = run(['--check', cleanFile]);
    assert.equal(clean.status, 0, clean.stderr);
  });

  it('respects --precision', () => {
    const res = run(['--precision', '1', '-'], '<svg><rect x="1.234"/></svg>');
    assert.equal(res.status, 0, res.stderr);
    assert.equal(res.stdout.trim(), '<svg><rect x="1.2"/></svg>');
  });

  it('applies --strip-metadata and --strip-dimensions', () => {
    const res = run(
      ['--strip-metadata', '--strip-dimensions', '-'],
      '<svg width="10" height="10" viewBox="0 0 10 10"><title>T</title><rect x="1"/></svg>',
    );
    assert.equal(res.status, 0, res.stderr);
    assert.equal(res.stdout.trim(), '<svg viewBox="0 0 10 10"><rect x="1"/></svg>');
  });

  it('fails with exit 1 on a missing file and on malformed SVG', () => {
    assert.equal(run([join(dir, 'nope.svg')]).status, 1);
    assert.equal(run(['-'], '<svg><g></svg>').status, 1);
  });

  it('fails with exit 2 on bad usage', () => {
    assert.equal(run([]).status, 2);
    assert.equal(run(['--bogus', '-']).status, 2);
    assert.equal(run(['--out', dir, '--in-place', join(EXAMPLES, 'logo.svg')]).status, 2);
  });

  it('optimizes multiple files with --out', () => {
    const outDir = join(dir, 'multi');
    const res = run(['--out', outDir, join(EXAMPLES, 'logo.svg'), join(EXAMPLES, 'waves.svg')]);
    assert.equal(res.status, 0, res.stderr);
    assert.match(readFileSync(join(outDir, 'logo.svg'), 'utf8'), /<svg/);
    assert.match(readFileSync(join(outDir, 'waves.svg'), 'utf8'), /<svg/);
  });
});
