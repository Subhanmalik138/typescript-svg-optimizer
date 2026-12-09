// Minimal, forgiving XML parser and serializer.
// Built for SVG: preserves element order, attribute order, text content and
// comments (so the optimizer can decide what to drop), and reports the exact
// position of malformed input instead of failing silently.

export type XmlNode = XmlElement | XmlText | XmlComment | XmlCdata | XmlPi | XmlDoctype;

export interface XmlElement {
  type: 'element';
  name: string;
  /** Attributes in document order. */
  attributes: Array<[string, string]>;
  children: XmlNode[];
}

export interface XmlText {
  type: 'text';
  value: string;
}

export interface XmlComment {
  type: 'comment';
  value: string;
}

export interface XmlCdata {
  type: 'cdata';
  value: string;
}

export interface XmlPi {
  type: 'pi';
  target: string;
  value: string;
}

export interface XmlDoctype {
  type: 'doctype';
  value: string;
}

export class XmlParseError extends Error {
  readonly position: number;
  constructor(message: string, position: number) {
    super(`${message} (at offset ${position})`);
    this.name = 'XmlParseError';
    this.position = position;
  }
}

const NAME_START = /[A-Za-z_:]/;
const NAME_CHAR = /[A-Za-z0-9_.:-]/;

/** Decode the five predefined entities plus numeric character references. */
export function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_m, body: string) => {
    switch (body) {
      case 'amp': return '&';
      case 'lt': return '<';
      case 'gt': return '>';
      case 'quot': return '"';
      case 'apos': return "'";
      default: {
        const code = body.startsWith('#x')
          ? parseInt(body.slice(2), 16)
          : parseInt(body.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : `&${body};`;
      }
    }
  });
}

/** Encode only the characters that must be escaped in text/attribute values. */
export function encodeEntities(value: string, attribute: boolean): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, attribute ? '&quot;' : '"');
}

export class XmlParser {
  private pos = 0;

  constructor(private readonly input: string) {}

  parse(): XmlNode[] {
    const nodes = this.parseNodes(null);
    this.skipMisc();
    if (this.pos < this.input.length) {
      throw new XmlParseError(`Unexpected content after document root`, this.pos);
    }
    return nodes;
  }

  private peek(offset = 0): string {
    return this.input[this.pos + offset] ?? '';
  }

  private startsWith(s: string): boolean {
    return this.input.startsWith(s, this.pos);
  }

  private skipWhitespace(): void {
    while (/\s/.test(this.peek())) this.pos++;
  }

  /** Skip whitespace, comments, PIs and the XML declaration between nodes. */
  private skipMisc(): void {
    for (;;) {
      this.skipWhitespace();
      if (this.startsWith('<!--')) {
        this.parseComment();
      } else if (this.startsWith('<?')) {
        this.parsePi();
      } else if (this.startsWith('<!DOCTYPE') || this.startsWith('<!doctype')) {
        this.parseDoctype();
      } else {
        return;
      }
    }
  }

  private parseNodes(stopTag: string | null): XmlNode[] {
    const nodes: XmlNode[] = [];
    for (;;) {
      if (this.pos >= this.input.length) {
        if (stopTag !== null) throw new XmlParseError(`Unclosed element <${stopTag}>`, this.pos);
        return nodes;
      }
      if (this.startsWith('</')) {
        const close = this.parseCloseTag();
        if (stopTag === null) throw new XmlParseError(`Unexpected closing tag </${close}>`, this.pos);
        if (close !== stopTag) {
          throw new XmlParseError(`Mismatched closing tag </${close}>, expected </${stopTag}>`, this.pos);
        }
        return nodes;
      }
      if (this.startsWith('<!--')) {
        nodes.push(this.parseComment());
      } else if (this.startsWith('<![CDATA[')) {
        nodes.push(this.parseCdata());
      } else if (this.startsWith('<?')) {
        nodes.push(this.parsePi());
      } else if (this.startsWith('<!DOCTYPE') || this.startsWith('<!doctype')) {
        nodes.push(this.parseDoctype());
      } else if (this.startsWith('<!')) {
        // Other declarations (e.g. <!ENTITY ...> inside a DTD subset): skip.
        const end = this.input.indexOf('>', this.pos);
        if (end === -1) throw new XmlParseError('Unterminated declaration', this.pos);
        this.pos = end + 1;
      } else if (this.peek() === '<') {
        nodes.push(this.parseElement());
      } else {
        const text = this.parseText();
        if (text.length > 0) nodes.push({ type: 'text', value: text });
      }
    }
  }

  private parseText(): string {
    const start = this.pos;
    while (this.pos < this.input.length && this.peek() !== '<') this.pos++;
    return decodeEntities(this.input.slice(start, this.pos));
  }

  private parseName(): string {
    const start = this.pos;
    if (!NAME_START.test(this.peek())) {
      throw new XmlParseError(`Expected element or attribute name, found ${JSON.stringify(this.peek())}`, this.pos);
    }
    this.pos++;
    while (NAME_CHAR.test(this.peek())) this.pos++;
    return this.input.slice(start, this.pos);
  }

  private parseComment(): XmlComment {
    const start = this.pos + 4;
    const end = this.input.indexOf('-->', start);
    if (end === -1) throw new XmlParseError('Unterminated comment', this.pos);
    const value = this.input.slice(start, end);
    this.pos = end + 3;
    return { type: 'comment', value };
  }

  private parseCdata(): XmlCdata {
    const start = this.pos + 9;
    const end = this.input.indexOf(']]>', start);
    if (end === -1) throw new XmlParseError('Unterminated CDATA section', this.pos);
    const value = this.input.slice(start, end);
    this.pos = end + 3;
    return { type: 'cdata', value };
  }

  private parsePi(): XmlPi {
    const start = this.pos + 2;
    const end = this.input.indexOf('?>', start);
    if (end === -1) throw new XmlParseError('Unterminated processing instruction', this.pos);
    const raw = this.input.slice(start, end);
    this.pos = end + 2;
    const space = raw.search(/\s/);
    if (space === -1) return { type: 'pi', target: raw, value: '' };
    return { type: 'pi', target: raw.slice(0, space), value: raw.slice(space).trim() };
  }

  private parseDoctype(): XmlDoctype {
    // A DOCTYPE may contain an internal subset in [...]; scan past it.
    let i = this.pos;
    let depth = 0;
    while (i < this.input.length) {
      const ch = this.input[i];
      if (ch === '[') depth++;
      else if (ch === ']') depth--;
      else if (ch === '>' && depth === 0) {
        const value = this.input.slice(this.pos + 9, i).trim();
        this.pos = i + 1;
        return { type: 'doctype', value };
      }
      i++;
    }
    throw new XmlParseError('Unterminated DOCTYPE', this.pos);
  }

  private parseCloseTag(): string {
    this.pos += 2;
    const name = this.parseName();
    this.skipWhitespace();
    if (this.peek() !== '>') throw new XmlParseError(`Expected '>' in closing tag </${name}>`, this.pos);
    this.pos++;
    return name;
  }

  private parseElement(): XmlElement {
    this.pos++; // consume '<'
    const name = this.parseName();
    const attributes: Array<[string, string]> = [];
    for (;;) {
      this.skipWhitespace();
      const ch = this.peek();
      if (ch === '/' && this.peek(1) === '>') {
        this.pos += 2;
        return { type: 'element', name, attributes, children: [] };
      }
      if (ch === '>') {
        this.pos++;
        const children = this.parseNodes(name);
        return { type: 'element', name, attributes, children };
      }
      if (ch === '') throw new XmlParseError(`Unterminated element <${name}>`, this.pos);
      const attrName = this.parseName();
      this.skipWhitespace();
      let attrValue = '';
      if (this.peek() === '=') {
        this.pos++;
        this.skipWhitespace();
        const quote = this.peek();
        if (quote !== '"' && quote !== "'") {
          throw new XmlParseError(`Attribute ${attrName} must be quoted`, this.pos);
        }
        this.pos++;
        const start = this.pos;
        while (this.pos < this.input.length && this.peek() !== quote) this.pos++;
        if (this.pos >= this.input.length) throw new XmlParseError(`Unterminated attribute ${attrName}`, this.pos);
        attrValue = decodeEntities(this.input.slice(start, this.pos));
        this.pos++; // closing quote
      }
      attributes.push([attrName, attrValue]);
    }
  }
}

export function parseXml(input: string): XmlNode[] {
  return new XmlParser(input).parse();
}

/** Serialize nodes back to compact XML: no added whitespace between elements. */
export function serializeXml(nodes: XmlNode[]): string {
  return nodes.map(serializeNode).join('');
}

function serializeNode(node: XmlNode): string {
  switch (node.type) {
    case 'text':
      return encodeEntities(node.value, false);
    case 'comment':
      return `<!--${node.value}-->`;
    case 'cdata':
      return `<![CDATA[${node.value}]]>`;
    case 'pi':
      return node.value ? `<?${node.target} ${node.value}?>` : `<?${node.target}?>`;
    case 'doctype':
      return `<!DOCTYPE ${node.value}>`;
    case 'element': {
      const attrs = node.attributes
        .map(([k, v]) => ` ${k}="${encodeEntities(v, true)}"`)
        .join('');
      if (node.children.length === 0) return `<${node.name}${attrs}/>`;
      return `<${node.name}${attrs}>${serializeXml(node.children)}</${node.name}>`;
    }
  }
}

/** Find the document's root element (first element node at top level). */
export function rootElement(nodes: XmlNode[]): XmlElement | undefined {
  return nodes.find((n): n is XmlElement => n.type === 'element');
}

export function getAttribute(el: XmlElement, name: string): string | undefined {
  return el.attributes.find(([k]) => k === name)?.[1];
}

export function setAttribute(el: XmlElement, name: string, value: string): void {
  const existing = el.attributes.find(([k]) => k === name);
  if (existing) existing[1] = value;
  else el.attributes.push([name, value]);
}

export function removeAttribute(el: XmlElement, name: string): void {
  const i = el.attributes.findIndex(([k]) => k === name);
  if (i !== -1) el.attributes.splice(i, 1);
}

/** Walk every element in document order, including the nodes passed in. */
export function walkElements(nodes: XmlNode[], visit: (el: XmlElement) => void): void {
  for (const node of nodes) {
    if (node.type === 'element') {
      visit(node);
      walkElements(node.children, visit);
    }
  }
}
