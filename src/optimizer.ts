// The optimization passes. Each pass is small, independent and safe by
// default: nothing here changes what the SVG renders. Opt-in flags unlock
// the two passes that can change rendering in edge cases (metadata and
// width/height removal).

import {
  getAttribute,
  parseXml,
  removeAttribute,
  rootElement,
  serializeXml,
  setAttribute,
  walkElements,
  type XmlElement,
  type XmlNode,
} from './xml.js';
import { roundNumericList, roundTransform, shortenColor, shortenColorsInStyle } from './numbers.js';
import { optimizePathData } from './path.js';

export interface OptimizeOptions {
  /** Decimal places kept in coordinates and path data. Default 3. */
  precision: number;
  /** Remove <metadata>, <desc> and <title> elements. Default false. */
  stripMetadata: boolean;
  /** Remove width/height on the root <svg> when a viewBox is present. Default false. */
  stripDimensions: boolean;
}

export const DEFAULT_OPTIONS: OptimizeOptions = {
  precision: 3,
  stripMetadata: false,
  stripDimensions: false,
};

export interface OptimizeResult {
  /** The optimized SVG text. */
  svg: string;
  /** Bytes saved, per pass name. */
  savings: Record<string, number>;
}

// Attributes whose listed value is the SVG default and can be dropped.
const DEFAULT_ATTRIBUTES: Record<string, Set<string>> = {
  fill: new Set(['#000000', '#000', 'black']),
  stroke: new Set(['none']),
  'fill-opacity': new Set(['1']),
  'stroke-opacity': new Set(['1']),
  opacity: new Set(['1']),
  'fill-rule': new Set(['nonzero']),
  'clip-rule': new Set(['nonzero']),
  'stroke-width': new Set(['1']),
  'stroke-linecap': new Set(['butt']),
  'stroke-linejoin': new Set(['miter']),
  'stroke-miterlimit': new Set(['4']),
  'stroke-dasharray': new Set(['none']),
  'font-weight': new Set(['normal']),
  'font-style': new Set(['normal']),
  'text-anchor': new Set(['start']),
  'dominant-baseline': new Set(['auto']),
  visibility: new Set(['visible']),
  display: new Set(['inline']),
};

// Attributes whose value is a whitespace/comma-separated list of numbers.
const NUMERIC_LIST_ATTRIBUTES = new Set([
  'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry',
  'width', 'height', 'dx', 'dy', 'points', 'viewBox', 'offset',
  'stroke-dashoffset', 'font-size', 'letter-spacing',
  'startOffset', 'pathLength', 'fx', 'fy', 'fr',
]);

// Attributes that hold a single color value.
const COLOR_ATTRIBUTES = new Set([
  'fill', 'stroke', 'stop-color', 'flood-color', 'lighting-color', 'color',
]);

// Elements that carry no rendering of their own when empty.
const PRUNABLE_EMPTY = new Set(['g', 'defs', 'symbol', 'mask', 'clipPath', 'pattern', 'switch']);

function removeNodes(nodes: XmlNode[], predicate: (n: XmlNode) => boolean): XmlNode[] {
  const kept: XmlNode[] = [];
  for (const node of nodes) {
    if (predicate(node)) continue;
    if (node.type === 'element') {
      node.children = removeNodes(node.children, predicate);
    }
    kept.push(node);
  }
  return kept;
}

/** Collect every id referenced by url(#...), href="#..." or xlink:href. */
function referencedIds(nodes: XmlNode[]): Set<string> {
  const ids = new Set<string>();
  const urlRe = /url\(\s*#([^)'"\s]+)\s*\)/g;
  walkElements(nodes, (el) => {
    for (const [name, value] of el.attributes) {
      for (const m of value.matchAll(urlRe)) ids.add(decodeURIComponent(m[1] ?? ''));
      if ((name === 'href' || name === 'xlink:href') && value.startsWith('#')) {
        ids.add(decodeURIComponent(value.slice(1)));
      }
    }
  });
  return ids;
}

function isWhitespaceOnlyText(node: XmlNode): boolean {
  return node.type === 'text' && node.value.trim() === '';
}

/** Run every pass and return the optimized SVG plus per-pass savings. */
export function optimizeSvg(input: string, options: OptimizeOptions = DEFAULT_OPTIONS): OptimizeResult {
  const savings: Record<string, number> = {};
  let nodes = parseXml(input);
  let before = Buffer.byteLength(serializeXml(nodes), 'utf8');

  const measure = (pass: string, fn: () => void): void => {
    fn();
    const after = Buffer.byteLength(serializeXml(nodes), 'utf8');
    savings[pass] = before - after;
    before = after;
  };

  // 1. Drop comments, DOCTYPE and processing instructions. Comments never
  //    render; the XML declaration is preserved by the parser as a PI only
  //    when it is not the standard `<?xml ...?>` header — we keep that one.
  measure('comments', () => {
    nodes = removeNodes(nodes, (n) =>
      n.type === 'comment' ||
      n.type === 'doctype' ||
      (n.type === 'pi' && n.target !== 'xml'));
  });

  // 2. Drop <metadata>, <desc> and <title> when the user opts in. These
  //    carry accessibility information, so they stay by default.
  if (options.stripMetadata) {
    measure('metadata', () => {
      nodes = removeNodes(nodes, (n) =>
        n.type === 'element' && (n.name === 'metadata' || n.name === 'desc' || n.name === 'title'));
    });
  }

  // 3. Remove width/height from the root <svg> when a viewBox exists
  //    (opt-in: it changes sizing when the SVG is embedded without CSS).
  if (options.stripDimensions) {
    measure('dimensions', () => {
      const root = rootElement(nodes);
      if (root && root.name === 'svg' && getAttribute(root, 'viewBox')) {
        removeAttribute(root, 'width');
        removeAttribute(root, 'height');
      }
    });
  }

  // 4. Prune empty containers (<g>, <defs>, ...) and whitespace-only text
  //    nodes between elements. Whitespace inside <text> content is
  //    significant (it separates words), so it is never touched there.
  measure('empty', () => {
    const TEXT_CONTAINERS = new Set(['text', 'tspan', 'textPath', 'title', 'desc']);
    const prune = (ns: XmlNode[], inText: boolean): XmlNode[] => {
      const kept: XmlNode[] = [];
      for (const node of ns) {
        if (node.type === 'element') {
          const childInText = inText || TEXT_CONTAINERS.has(node.name);
          node.children = prune(node.children, childInText);
          const empty = node.children.length === 0 ||
            node.children.every(isWhitespaceOnlyText);
          if (PRUNABLE_EMPTY.has(node.name) && empty) continue;
          // A whitespace-only child list collapses to no children.
          if (empty && !childInText) {
            node.children = [];
          }
        } else if (isWhitespaceOnlyText(node)) {
          if (!inText) continue;
        }
        kept.push(node);
      }
      return kept;
    };
    nodes = prune(nodes, false);
  });

  // 5. Per-attribute rewrites: defaults, colors, numbers, paths, transforms.
  measure('attributes', () => {
    const used = referencedIds(nodes);
    // Ids may be referenced from a <style> block, which url()/href scanning
    // cannot see — when a <style> element exists, keep every id.
    let hasStyle = false;
    walkElements(nodes, (el) => { if (el.name === 'style') hasStyle = true; });
    const root = rootElement(nodes);
    walkElements(nodes, (el) => {
      for (const [name, value] of [...el.attributes]) {
        const lower = value.trim().toLowerCase();
        const isDefaultOpacity = (name === 'opacity' || name === 'fill-opacity' || name === 'stroke-opacity')
          && Number(value) === 1;
        if (DEFAULT_ATTRIBUTES[name]?.has(lower) || isDefaultOpacity) {
          removeAttribute(el, name);
          continue;
        }
        if (value === '') {
          removeAttribute(el, name);
          continue;
        }
        if (name === 'id' && el !== root && !hasStyle && !used.has(value)) {
          removeAttribute(el, name);
          continue;
        }
        if (name === 'd') {
          setAttribute(el, name, optimizePathData(value, options.precision));
        } else if (name === 'transform') {
          setAttribute(el, name, roundTransform(value, options.precision));
        } else if (name === 'style') {
          setAttribute(el, name, shortenColorsInStyle(value));
        } else if (COLOR_ATTRIBUTES.has(name)) {
          setAttribute(el, name, shortenColor(value));
        } else if (NUMERIC_LIST_ATTRIBUTES.has(name)) {
          setAttribute(el, name, roundNumericList(value, options.precision));
        }
      }
    });
  });

  return { svg: serializeXml(nodes), savings };
}
