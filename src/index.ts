// Public API: the optimizer and its building blocks, for embedding SvgMin
// in other tools (build scripts, editors, CI checks).

export { parseXml, serializeXml, XmlParseError } from './xml.js';
export type { XmlNode, XmlElement, XmlText, XmlComment, XmlCdata, XmlPi, XmlDoctype } from './xml.js';
export { optimizeSvg, DEFAULT_OPTIONS } from './optimizer.js';
export type { OptimizeOptions, OptimizeResult } from './optimizer.js';
export { formatNumber, shortenColor } from './numbers.js';
export { optimizePathData, tokenizePath } from './path.js';
export { main as runCli, VERSION } from './cli.js';
