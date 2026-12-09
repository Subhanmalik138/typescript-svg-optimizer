// Number and color shortening: the small wins that add up across an SVG.
// Numbers are rounded to the configured precision, then printed in the
// shortest valid form (".5" instead of "0.5", "-.5" instead of "-0.5").
// Colors are rewritten to the shortest equivalent representation.

/**
 * Round `n` to `precision` decimal places and print it as short as possible.
 * "-0" becomes "0"; leading zeros before a decimal point are dropped.
 */
export function formatNumber(n: number, precision: number): string {
  if (!Number.isFinite(n)) return '0';
  const factor = 10 ** precision;
  const rounded = Math.round(n * factor) / factor;
  if (rounded === 0) return '0';
  let s = String(rounded);
  if (s.startsWith('0.')) s = s.slice(1);
  else if (s.startsWith('-0.')) s = '-' + s.slice(2);
  return s;
}

/** Round every number inside a whitespace/comma-separated numeric list. */
export function roundNumericList(value: string, precision: number): string {
  return value
    .trim()
    .split(/[\s,]+/)
    .filter((t) => t.length > 0)
    .map((t) => {
      const n = Number(t);
      return Number.isFinite(n) ? formatNumber(n, precision) : t;
    })
    .join(' ');
}

/** Round numbers inside a transform attribute, preserving the function names. */
export function roundTransform(value: string, precision: number): string {
  return value.replace(/-?\d*\.?\d+(?:[eE][+-]?\d+)?/g, (m) => {
    const n = Number(m);
    return Number.isFinite(n) ? formatNumber(n, precision) : m;
  });
}

// Named colors whose name is shorter than the equivalent #rrggbb hex.
const SHORT_NAMES: Record<string, string> = {
  '#f0f8ff': 'aliceblue',
  '#faebd7': 'antiquewhite',
  '#00ffff': 'cyan',
  '#7fffd4': 'aquamarine',
  '#f0ffff': 'azure',
  '#f5f5dc': 'beige',
  '#ffe4c4': 'bisque',
  '#000000': 'black',
  '#ffebcd': 'blanchedalmond',
  '#0000ff': 'blue',
  '#8a2be2': 'blueviolet',
  '#a52a2a': 'brown',
  '#deb887': 'burlywood',
  '#5f9ea0': 'cadetblue',
  '#7fff00': 'chartreuse',
  '#d2691e': 'chocolate',
  '#ff7f50': 'coral',
  '#6495ed': 'cornflowerblue',
  '#fff8dc': 'cornsilk',
  '#dc143c': 'crimson',
  '#00008b': 'darkblue',
  '#008b8b': 'darkcyan',
  '#b8860b': 'darkgoldenrod',
  '#a9a9a9': 'darkgray',
  '#006400': 'darkgreen',
  '#bdb76b': 'darkkhaki',
  '#8b008b': 'darkmagenta',
  '#556b2f': 'darkolivegreen',
  '#ff8c00': 'darkorange',
  '#9932cc': 'darkorchid',
  '#8b0000': 'darkred',
  '#e9967a': 'darksalmon',
  '#8fbc8f': 'darkseagreen',
  '#483d8b': 'darkslateblue',
  '#2f4f4f': 'darkslategray',
  '#00ced1': 'darkturquoise',
  '#9400d3': 'darkviolet',
  '#ff1493': 'deeppink',
  '#00bfff': 'deepskyblue',
  '#696969': 'dimgray',
  '#1e90ff': 'dodgerblue',
  '#b22222': 'firebrick',
  '#fffaf0': 'floralwhite',
  '#228b22': 'forestgreen',
  '#ff00ff': 'fuchsia',
  '#dcdcdc': 'gainsboro',
  '#f8f8ff': 'ghostwhite',
  '#ffd700': 'gold',
  '#daa520': 'goldenrod',
  '#808080': 'gray',
  '#008000': 'green',
  '#adff2f': 'greenyellow',
  '#f0fff0': 'honeydew',
  '#ff69b4': 'hotpink',
  '#cd5c5c': 'indianred',
  '#4b0082': 'indigo',
  '#fffff0': 'ivory',
  '#f0e68c': 'khaki',
  '#e6e6fa': 'lavender',
  '#fff0f5': 'lavenderblush',
  '#7cfc00': 'lawngreen',
  '#fffacd': 'lemonchiffon',
  '#add8e6': 'lightblue',
  '#f08080': 'lightcoral',
  '#e0ffff': 'lightcyan',
  '#fafad2': 'lightgoldenrodyellow',
  '#d3d3d3': 'lightgray',
  '#90ee90': 'lightgreen',
  '#ffb6c1': 'lightpink',
  '#ffa07a': 'lightsalmon',
  '#20b2aa': 'lightseagreen',
  '#87cefa': 'lightskyblue',
  '#778899': 'lightslategray',
  '#b0c4de': 'lightsteelblue',
  '#ffffe0': 'lightyellow',
  '#00ff00': 'lime',
  '#32cd32': 'limegreen',
  '#faf0e6': 'linen',
  '#800000': 'maroon',
  '#66cdaa': 'mediumaquamarine',
  '#0000cd': 'mediumblue',
  '#ba55d3': 'mediumorchid',
  '#9370db': 'mediumpurple',
  '#3cb371': 'mediumseagreen',
  '#7b68ee': 'mediumslateblue',
  '#00fa9a': 'mediumspringgreen',
  '#48d1cc': 'mediumturquoise',
  '#c71585': 'mediumvioletred',
  '#191970': 'midnightblue',
  '#f5fffa': 'mintcream',
  '#ffe4e1': 'mistyrose',
  '#ffe4b5': 'moccasin',
  '#ffdead': 'navajowhite',
  '#000080': 'navy',
  '#fdf5e6': 'oldlace',
  '#808000': 'olive',
  '#6b8e23': 'olivedrab',
  '#ffa500': 'orange',
  '#ff4500': 'orangered',
  '#da70d6': 'orchid',
  '#eee8aa': 'palegoldenrod',
  '#98fb98': 'palegreen',
  '#afeeee': 'paleturquoise',
  '#db7093': 'palevioletred',
  '#ffefd5': 'papayawhip',
  '#ffdab9': 'peachpuff',
  '#cd853f': 'peru',
  '#ffc0cb': 'pink',
  '#dda0dd': 'plum',
  '#b0e0e6': 'powderblue',
  '#800080': 'purple',
  '#ff0000': 'red',
  '#bc8f8f': 'rosybrown',
  '#4169e1': 'royalblue',
  '#8b4513': 'saddlebrown',
  '#fa8072': 'salmon',
  '#f4a460': 'sandybrown',
  '#2e8b57': 'seagreen',
  '#fff5ee': 'seashell',
  '#a0522d': 'sienna',
  '#c0c0c0': 'silver',
  '#87ceeb': 'skyblue',
  '#6a5acd': 'slateblue',
  '#708090': 'slategray',
  '#fffafa': 'snow',
  '#00ff7f': 'springgreen',
  '#4682b4': 'steelblue',
  '#d2b48c': 'tan',
  '#008080': 'teal',
  '#d8bfd8': 'thistle',
  '#ff6347': 'tomato',
  '#40e0d0': 'turquoise',
  '#ee82ee': 'violet',
  '#f5deb3': 'wheat',
  '#ffffff': 'white',
  '#f5f5f5': 'whitesmoke',
  '#ffff00': 'yellow',
  '#9acd32': 'yellowgreen',
};

function hexToShort(hex: string): string | null {
  const m = /^#([0-9a-f]{6})$/.exec(hex);
  if (!m) return null;
  const hex6 = m[1]!;
  const [r, g, b] = [hex6.slice(0, 2), hex6.slice(2, 4), hex6.slice(4, 6)];
  const candidates: string[] = [];
  const name = SHORT_NAMES[`#${hex6}`];
  if (name) candidates.push(name); // named colors win ties: they read better
  if (r[0] === r[1] && g[0] === g[1] && b[0] === b[1]) {
    candidates.push(`#${r[0]}${g[0]}${b[0]}`);
  }
  candidates.sort((a, b2) => a.length - b2.length);
  const best = candidates[0];
  return best && best.length < hex.length ? best : null;
}

/**
 * Rewrite one color token to its shortest equivalent form.
 * Handles #rrggbb, #rgb, rgb()/rgba() (alpha 1 collapses to hex).
 * Unknown or already-short values pass through unchanged.
 */
export function shortenColor(value: string): string {
  const v = value.trim().toLowerCase();

  if (/^#[0-9a-f]{6}$/.test(v)) {
    return hexToShort(v) ?? v;
  }
  if (/^#[0-9a-f]{3}$/.test(v)) {
    const name = SHORT_NAMES[`#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`];
    return name && name.length < 4 ? name : v;
  }

  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(v);
  if (rgb) {
    const r = Number(rgb[1]);
    const g = Number(rgb[2]);
    const b = Number(rgb[3]);
    const alpha = rgb[4] === undefined ? 1 : Number(rgb[4]);
    if ([r, g, b].every((n) => Number.isInteger(n) && n >= 0 && n <= 255) && alpha === 1) {
      const hex = '#' + [r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('');
      return hexToShort(hex) ?? hex;
    }
    return v;
  }
  return v;
}

/** Shorten every color token inside a CSS declaration block or value list. */
export function shortenColorsInStyle(value: string): string {
  return value
    .replace(/#[0-9a-fA-F]{6}\b/g, (m) => shortenColor(m))
    .replace(/rgba?\([^)]*\)/g, (m) => shortenColor(m));
}
