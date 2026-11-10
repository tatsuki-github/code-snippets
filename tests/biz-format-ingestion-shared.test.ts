import { expect, it } from 'vitest';
import { readNdjson, readUtf8Lines } from '../scripts/catalog/biz-library/ndjsonStream';
import { asciiAt, bytesFromBase64, bytesFromHex, viewOf } from '../scripts/catalog/biz-library/protocolBytes';
import { parseXml } from '../scripts/catalog/biz-library/xmlLite';

async function collect<T>(rows: AsyncIterable<T>) {
  const values: T[] = [];
  for await (const value of rows) values.push(value);
  return values;
}

it('UTF-8の行は分割された文字・CRLF・空行・末尾改行なしで行番号を維持する', async () => {
  const bytes = new TextEncoder().encode('鳥🙂\r\n\r\nend');
  const chunks = [...bytes].map((byte) => Uint8Array.of(byte));
  await expect(collect(readUtf8Lines(chunks))).resolves.toEqual([
    { line: 1, text: '鳥🙂' }, { line: 2, text: '' }, { line: 3, text: 'end' },
  ]);
  await expect(collect(readNdjson([new TextEncoder().encode('{}\r\n\r\n')]))).rejects.toThrow('Invalid NDJSON at line 2');
});

it('UTF-8の行でバイト上限超過や不正な文字を検出する', async () => {
  await expect(collect(readUtf8Lines([Uint8Array.of(0xf0, 0x9f)]))).rejects.toThrow('Invalid UTF-8 at line 1');
  await expect(collect(readUtf8Lines([Uint8Array.of(0x61, 0x62), Uint8Array.of(0x63)], 2))).rejects.toThrow('line exceeds byte limit');
});

it('XMLの厳密名前空間では未宣言の接頭辞と展開後の重複属性を拒否する', () => {
  expect(() => parseXml('<x:root/>', { strictNamespaces: true })).toThrow('接頭辞');
  expect(() => parseXml('<root xmlns:a="urn:x" xmlns:b="urn:x" a:k="1" b:k="2"/>', {
    strictNamespaces: true,
  })).toThrow('展開した属性名');
  const root = parseXml('<root xmlns="urn:x"><leaf xmlns="" a="v"/></root>', { strictNamespaces: true });
  expect(root.children[0]).toMatchObject({ ns: '', attrs: { a: 'v' } });
});

it('XMLの継続トークンで空白を保持し、既定のトリムは維持する', () => {
  const xml = '<token> A&amp;B <![CDATA[ C ]]></token>';
  expect(parseXml(xml).text).toBe('A&B  C');
  expect(parseXml(xml, { preserveText: true }).text).toBe(' A&B  C ');
});

it('XMLの属性名を安全に保持し、自己終了タグにも深さ上限を適用する', () => {
  const parsed = parseXml('<root __proto__="text" constructor="data"/>');
  expect(Object.hasOwn(parsed.attrs, '__proto__')).toBe(true);
  expect(Object.getPrototypeOf(parsed.attrs)).toBe(Object.prototype);
  expect(parsed.attrs['__proto__']).toBe('text');
  expect(() => parseXml('<root><leaf/></root>', { maxDepth: 1 })).toThrow('入れ子');
  expect(() => parseXml('<root a="x"b="y"/>')).toThrow('空白');
});

it('バイナリビューは部分配列のオフセットを保持し、範囲外や不正なエンコードを拒否する', () => {
  const bytes = bytesFromHex('00414243').subarray(1, 3);
  expect(viewOf(bytes).getUint16(0)).toBe(0x4142);
  expect(asciiAt(bytes, 0, 2)).toBe('AB');
  expect(() => asciiAt(bytes, 1, 2)).toThrow('exceeds input');
  expect([...bytesFromBase64('Zg')]).toEqual([102]);
  expect(() => bytesFromBase64('Zh==')).toThrow('Invalid Base64 input');
  expect(() => bytesFromHex('4142', 1)).toThrow('Invalid hex input');
});
