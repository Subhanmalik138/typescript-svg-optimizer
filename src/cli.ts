// SvgMin CLI: optimize one or more SVG files, from stdin, or in place.
// Reports go to stderr so stdout stays clean for piped SVG output.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { optimizeSvg, DEFAULT_OPTIONS, type OptimizeOptions } from './optimizer.js';

export const VERSION = '1.0.0';

export interface FileReport {
  file: string;
  originalBytes: number;
  optimizedBytes: number;
  savedBytes: number;
  savedPercent: number;
  savings: Record<string, number>;
}

export interface Report {
  files: FileReport[];
  totalOriginalBytes: number;
  totalOptimizedBytes: number;
  totalSavedBytes: number;
  totalSavedPercent: number;
  changed: boolean;
}

const USAGE = `svgmin — zero-dependency SVG optimizer

Usage:
  svgmin [options] <file...>        optimize files (stdout for a single file)
  svgmin [options] -                 read SVG from stdin, write to stdout

Options:
  --out <dir>           write optimized files to <dir> (same file names)
  --in-place, -i        overwrite the input files
  --precision <n>       decimal places kept in coordinates (default 3)
  --strip-metadata      remove <metadata>, <desc> and <title> elements
  --strip-dimensions    remove width/height from root <svg> when a viewBox exists
  --check               exit 1 if any file would change; writes nothing
  --json                print a machine-readable report instead of text (with --json the SVG is only written with --out / --in-place)
  --help, -h            show this help
  --version             show the version

Exit codes: 0 success, 1 error or --check found changes, 2 bad usage.
`;

export function parseArgs(argv: string[]): {
  files: string[];
  options: OptimizeOptions;
  outDir?: string;
  inPlace: boolean;
  check: boolean;
  json: boolean;
} {
  const files: string[] = [];
  const options: OptimizeOptions = { ...DEFAULT_OPTIONS };
  let outDir: string | undefined;
  let inPlace = false;
  let check = false;
  let json = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === '--out') {
      const next = argv[++i];
      if (!next) throw new Error('--out needs a directory');
      outDir = next;
    } else if (arg === '--in-place' || arg === '-i') {
      inPlace = true;
    } else if (arg === '--precision') {
      const raw = argv[++i];
      const n = Number(raw);
      if (!Number.isInteger(n) || n < 0 || n > 10) throw new Error('--precision needs an integer 0-10');
      options.precision = n;
    } else if (arg === '--strip-metadata') {
      options.stripMetadata = true;
    } else if (arg === '--strip-dimensions') {
      options.stripDimensions = true;
    } else if (arg === '--check') {
      check = true;
    } else if (arg === '--json') {
      json = true;
    } else if (arg === '--help' || arg === '-h') {
      process.stdout.write(USAGE);
      process.exit(0);
    } else if (arg === '--version') {
      process.stdout.write(`svgmin ${VERSION}\n`);
      process.exit(0);
    } else if (arg.startsWith('-') && arg !== '-') {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      files.push(arg);
    }
  }

  if (files.length === 0) throw new Error('No input files. Pass file paths, or - for stdin.');
  if (outDir && inPlace) throw new Error('--out and --in-place cannot be combined');
  if (check && (outDir || inPlace)) throw new Error('--check writes nothing; drop --out / --in-place');
  if (files.length > 1 && !outDir && !inPlace && !check) {
    throw new Error('Multiple files need --out or --in-place (or --check)');
  }
  return { files, options, outDir, inPlace, check, json };
}

function optimizeOne(input: string, options: OptimizeOptions): Omit<FileReport, 'file'> & { svg: string } {
  const originalBytes = Buffer.byteLength(input, 'utf8');
  const { svg, savings } = optimizeSvg(input, options);
  const optimizedBytes = Buffer.byteLength(svg, 'utf8');
  const savedBytes = originalBytes - optimizedBytes;
  return {
    svg,
    originalBytes,
    optimizedBytes,
    savedBytes,
    savedPercent: originalBytes === 0 ? 0 : Math.round((savedBytes / originalBytes) * 1000) / 10,
    savings,
  };
}

function textLine(r: FileReport): string {
  const sign = r.savedBytes >= 0 ? '-' : '+';
  return `${r.file}: ${r.originalBytes} → ${r.optimizedBytes} bytes (${sign}${Math.abs(r.savedPercent)}%)`;
}

export function main(argv: string[]): number {
  let parsed;
  try {
    parsed = parseArgs(argv);
  } catch (err) {
    process.stderr.write(`svgmin: ${(err as Error).message}\n\n${USAGE}`);
    return 2;
  }
  const { files, options, outDir, inPlace, check, json } = parsed;

  const reports: FileReport[] = [];
  let changed = false;

  for (const file of files) {
    let input: string;
    try {
      input = file === '-' ? readFileSync(0, 'utf8') : readFileSync(file, 'utf8');
    } catch {
      process.stderr.write(`svgmin: cannot read ${file === '-' ? 'stdin' : file}\n`);
      return 1;
    }

    let result;
    try {
      result = optimizeOne(input, options);
    } catch (err) {
      process.stderr.write(`svgmin: ${file}: ${(err as Error).message}\n`);
      return 1;
    }
    const { svg, ...report } = result;
    reports.push({ file, ...report });
    if (result.savedBytes !== 0) changed = true;

    if (check) continue;
    if (json) continue; // with --json the report owns stdout; SVG needs --out / --in-place
    if (file === '-' || (!outDir && !inPlace)) {
      // Single file / stdin: SVG goes to stdout, report to stderr.
      process.stdout.write(svg);
      if (!svg.endsWith('\n')) process.stdout.write('\n');
    } else if (inPlace) {
      writeFileSync(file, svg);
    } else if (outDir) {
      mkdirSync(outDir, { recursive: true });
      writeFileSync(join(outDir, basename(file)), svg);
    }
  }

  const totalOriginal = reports.reduce((s, r) => s + r.originalBytes, 0);
  const totalOptimized = reports.reduce((s, r) => s + r.optimizedBytes, 0);
  const totalSaved = totalOriginal - totalOptimized;
  const report: Report = {
    files: reports,
    totalOriginalBytes: totalOriginal,
    totalOptimizedBytes: totalOptimized,
    totalSavedBytes: totalSaved,
    totalSavedPercent: totalOriginal === 0 ? 0 : Math.round((totalSaved / totalOriginal) * 1000) / 10,
    changed,
  };

  if (json) {
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  } else if (files.length > 1 || outDir || inPlace || check) {
    for (const r of reports) process.stderr.write(textLine(r) + '\n');
    process.stderr.write(
      `Total: ${totalOriginal} → ${totalOptimized} bytes (${totalSaved >= 0 ? '-' : '+'}${Math.abs(report.totalSavedPercent)}%)\n`,
    );
  } else if (files[0] !== '-') {
    process.stderr.write(textLine(reports[0]!) + '\n');
  }

  if (check && changed) return 1;
  return 0;
}

// Entry point when run as `node dist/src/cli.js` / the `svgmin` bin.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exit(main(process.argv.slice(2)));
}
