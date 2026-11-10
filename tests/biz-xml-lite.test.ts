import { describe, expect, it } from 'vitest';
import { child, children, escapeXml, parseXml, pick, tag, textOf, XmlError } from '../scripts/catalog/biz-library/xmlLite';

describe('parseXml', () => {
  it('名前空間・属性・実体参照・CDATA・コメント・自己終了タグを読む', () => {
    const d = parseXml('﻿<?xml version="1.0"?>\n<!-- c --><a:R xmlns:a="urn:a" xmlns="urn:d"><a:X k=\'v&amp;1\'>1 &lt; 2 &#x3042;&#12354;</a:X><Y/><Z><![CDATA[<raw>&]]></Z></a:R>');
    expect(d).toMatchObject({ name: 'R', prefix: 'a', ns: 'urn:a' });
    expect(child(d, 'X')!.attrs.k).toBe('v&1'); expect(textOf(d, 'X')).toBe('1 < 2 ああ');
    expect(child(d, 'Y')).toMatchObject({ ns: 'urn:d', children: [] }); expect(textOf(d, 'Z')).toBe('<raw>&');
  });
  it('ローカル名でたどれる', () => {
    const d = parseXml('<r><a><b>1</b><b>2</b></a></r>');
    expect(textOf(d, 'a/b')).toBe('1'); expect(children(pick(d, 'a'), 'b')).toHaveLength(2); expect(pick(d, 'a/c')).toBeUndefined();
  });
  it('DOCTYPE・ENTITY・未定義の実体・裸の & は拒否', () => {
    for (const x of ['<!DOCTYPE a><a/>', '<!DOCTYPE a [<!ENTITY e "x">]><a>&e;</a>', '<a>&foo;</a>', '<a>a & b</a>', '<a>&#0;</a>', '<a>&#xD800;</a>']) expect(() => parseXml(x)).toThrow(XmlError);
  });
  it('Object の継承プロパティを定義済みの実体として扱わない', () => {
    expect(() => parseXml('<a>&constructor;</a>')).toThrow(XmlError);
    expect(() => parseXml('<a x="&toString;"/>')).toThrow(XmlError);
  });
  it('壊れた XML は XmlError', () => {
    for (const x of ['', '<a>', '<a></b>', '<a><b></a></b>', '<a x=1/>', '<a x="1" x="2"/>', '<a/><b/>', 'text<a/>', '<a x="1/>', '<1a/>', '<a><!-- x</a>']) expect(() => parseXml(x), x).toThrow(XmlError);
  });
  it('上限: 大きさ・深さ・ノード数。深い入れ子でも再帰しない', () => {
    expect(() => parseXml('<a>' + 'x'.repeat(100) + '</a>', { maxBytes: 50 })).toThrow(/大きすぎ/);
    expect(() => parseXml('<a>'.repeat(101) + '</a>'.repeat(101))).toThrow(/深すぎ/);
    expect(() => parseXml('<r>' + '<i/>'.repeat(11) + '</r>', { maxNodes: 10 })).toThrow(/多すぎ/);
    expect(parseXml('<a>'.repeat(100) + '</a>'.repeat(100)).name).toBe('a');
  });
  it('サイズ上限を UTF-8 バイト数で判定する', () => {
    const xml = '<a>éあ😀</a>';
    expect(parseXml(xml, { maxBytes: 16 }).text).toBe('éあ😀');
    expect(() => parseXml(xml, { maxBytes: 15 })).toThrow(/大きすぎ/);
  });
});

describe('書き出し', () => {
  it('エスケープと制御文字の除去・空要素・子の連結', () => {
    expect(escapeXml('a<b>&"\'\u0001')).toBe('a&lt;b&gt;&amp;&quot;&apos;');
    expect(tag('a', { k: 'v"' }, '')).toBe('<a k="v&quot;"/>');
    expect(tag('a', {}, [tag('b', {}, 'x'), undefined, tag('c')])).toBe('<a><b>x</b><c/></a>');
    expect(tag('a', { u: undefined }, 'x')).toBe('<a>x</a>');
    expect(() => tag('a b')).toThrow(RangeError);
  });
  it('書いたものを読み戻せる', () => { expect(textOf(parseXml(tag('r', {}, [tag('v', {}, '<&>"\' あ')])), 'v')).toBe('<&>"\' あ'); });
});
