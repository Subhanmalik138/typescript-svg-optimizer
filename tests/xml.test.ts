import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseXml, serializeXml, XmlParseError, getAttribute, rootElement, type XmlElement } from '../src/xml.js';

describe('XML parser', () => {
  it('parses nested elements and preserves attribute order', () => {
    const nodes = parseXml('<svg width="10" height="20"><circle cx="5"/></svg>');
    const root = rootElement(nodes)!;
    assert.equal(root.name, 'svg');
    assert.deepEqual(root.attributes, [['width', '10'], ['height', '20']]);
    const first = root.children[0]!;
    assert.equal(first.type, 'element');
    assert.equal(getAttribute(first as XmlElement, 'cx'), '5');
  });

  it('handles self-closing, single quotes and unquoted-less attributes', () => {
    const nodes = parseXml(`<rect x='1' y="2"/>`);
    const root = rootElement(nodes)!;
    assert.deepEqual(root.attributes, [['x', '1'], ['y', '2']]);
    assert.equal(root.children.length, 0);
  });

  it('decodes entities in text and attributes', () => {
    const nodes = parseXml('<text a="&quot;x&quot;">&lt;hi&gt; &amp; &#65;</text>');
    const root = rootElement(nodes)!;
    assert.equal(getAttribute(root, 'a'), '"x"');
    assert.equal((root.children[0] as { value: string }).value, '<hi> & A');
  });

  it('keeps comments, CDATA and processing instructions as nodes', () => {
    const nodes = parseXml('<?xml version="1.0"?><svg><!-- note --><style><![CDATA[.a{fill:red}]]></style></svg>');
    assert.equal(nodes[0]!.type, 'pi');
    const svg = nodes[1] as XmlElement;
    const style = svg.children[1] as XmlElement;
    assert.equal(style.type, 'element');
    assert.equal(style.children[0]!.type, 'cdata');
    assert.equal(svg.children[0]!.type, 'comment');
  });

  it('parses DOCTYPE with an internal subset', () => {
    const nodes = parseXml('<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd" [ <!ENTITY x "y"> ]><svg/>');
    assert.equal(nodes[0]!.type, 'doctype');
    assert.equal(nodes[1]!.type, 'element');
  });

  it('rejects mismatched closing tags with a position', () => {
    assert.throws(() => parseXml('<svg><g></svg>'), (e: unknown) => {
      assert.ok(e instanceof XmlParseError);
      assert.match(e.message, /Mismatched closing tag/);
      return true;
    });
  });

  it('rejects unclosed elements', () => {
    assert.throws(() => parseXml('<svg><g>'), XmlParseError);
  });

  it('rejects unquoted attribute values', () => {
    assert.throws(() => parseXml('<rect x=1/>'), XmlParseError);
  });

  it('round-trips a document through parse + serialize', () => {
    const input = '<svg xmlns="http://www.w3.org/2000/svg"><rect x="1" y="2"/><text>hi &amp; bye</text></svg>';
    assert.equal(serializeXml(parseXml(input)), input);
  });

  it('serializes empty elements as self-closing', () => {
    assert.equal(serializeXml(parseXml('<svg><g></g></svg>')), '<svg><g/></svg>');
  });

  it('keeps namespaces and dashed attribute names', () => {
    const nodes = parseXml('<svg><use xlink:href="#a" data-foo="bar"/></svg>');
    const use = rootElement(nodes)!.children[0] as XmlElement;
    assert.deepEqual(use.attributes, [['xlink:href', '#a'], ['data-foo', 'bar']]);
  });
});
