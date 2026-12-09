# SvgMin — SVG Optimizer CLI

Zero-dependency SVG optimizer written in TypeScript. It parses SVG into a
real XML tree, applies a set of safe minification passes, and prints the
result — smaller files, identical rendering.

```sh
npx svgmin logo.svg > logo.min.svg
svgmin --in-place icons/*.svg
svgmin --check --json src/**/*.svg   # CI gate: exit 1 if anything is unoptimized
```

## What it optimizes

| Pass | What it does |
| --- | --- |
| Comments | Removes `<!-- -->` comments and `DOCTYPE` declarations |
| Empty nodes | Prunes empty `<g>`, `<defs>`, … containers and indentation whitespace |
| Default attributes | Drops attributes set to the SVG default (`fill="#000000"`, `stroke="none"`, `opacity="1"`, …) |
| Colors | `#ff0000` → `red`, `#ffffff` → `#fff`, `rgb(255, 0, 0)` → `red` |
| Numbers | Rounds coordinates to `--precision` decimals (default 3) and prints them short (`.5` not `0.5`) |
| Path data | Rounds path coordinates, drops redundant separators, collapses repeated `Z`, implicit linetos after `M` |
| Unused ids | Removes `id` attributes nothing references via `url(#…)` or `href="#…"` (kept when a `<style>` block exists) |
| Metadata (opt-in) | `--strip-metadata` removes `<metadata>`, `<desc>`, `<title>` |
| Dimensions (opt-in) | `--strip-dimensions` removes `width`/`height` from root `<svg>` when a `viewBox` is present |

Everything is lossless by default: the two opt-in passes are the only ones
that can change rendering in edge cases (accessibility text, or sizing when
the SVG is embedded without CSS), so they stay off unless requested.

## Usage

```sh
svgmin [options] <file...>   # one file → stdout; several files need --out or --in-place
svgmin [options] -            # read from stdin, write to stdout

Options:
  --out <dir>           write optimized files to <dir> (same file names)
  --in-place, -i        overwrite the input files
  --precision <n>       decimal places kept in coordinates (default 3)
  --strip-metadata      remove <metadata>, <desc> and <title> elements
  --strip-dimensions    remove width/height from root <svg> when a viewBox exists
  --check               exit 1 if any file would change; writes nothing
  --json                print a machine-readable report instead of text (with --json the SVG is only written with --out / --in-place)
  --help, -h            show help
  --version             show the version
```

Exit codes: `0` success, `1` error or `--check` found changes, `2` bad usage.

### Example

```sh
$ svgmin examples/logo.svg > /tmp/logo.min.svg
examples/logo.svg: 957 → 621 bytes (-35.1%)

$ svgmin --json examples/waves.svg
{
  "files": [
    {
      "file": "examples/waves.svg",
      "originalBytes": 579,
      "optimizedBytes": 394,
      "savedBytes": 185,
      "savedPercent": 32,
      "savings": { "comments": 45, "empty": 22, "attributes": 115 }
    }
  ],
  "totalOriginalBytes": 579,
  "totalOptimizedBytes": 394,
  "totalSavedBytes": 185,
  "totalSavedPercent": 32,
  "changed": true
}
```

## Design decisions

- **A real XML parser, not regexes.** SVG is XML; a hand-rolled parser with
  position-accurate errors means malformed input is reported, never silently
  mangled — and a path the optimizer cannot parse is left untouched.
- **Passes are independent and measured.** Each pass runs on the tree and
  reports the bytes it saved, so `--json` can show exactly where the savings
  came from.
- **Safe by default.** Id removal skips the whole document when a `<style>`
  block exists (CSS selectors can reference ids), and whitespace inside
  `<text>` is never touched — a space between two `<tspan>`s is content.
- **Zero dependencies.** Only Node's standard library, so the tool installs
  anywhere and the build is one `tsc` invocation.

## Library use

```ts
import { optimizeSvg } from 'typescript-svg-optimizer';

const { svg, savings } = optimizeSvg(input, { precision: 2, stripMetadata: true, stripDimensions: false });
```

## Development

```sh
npm install
npm test        # builds, then runs node:test against dist/
npm run typecheck
```

Requires Node ≥ 22.6. Tests use `node:test` and cover the parser, number and
color shortening, path-data optimization, every optimizer pass, and the CLI
end to end (including `--check` exit codes).
