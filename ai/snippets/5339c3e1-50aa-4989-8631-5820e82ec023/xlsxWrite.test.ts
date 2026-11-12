import { describe, expect, it } from 'vitest';
import { columnName, crc32, isoToSerial, objectsToSheet, writeXlsx, XlsxWriteError } from './xlsxWrite';

/** 無圧縮 ZIP を中央ディレクトリから読み、ローカルヘッダーと CRC も確かめる。 */
function unzip(bytes: Uint8Array): Map<string, string> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocd = bytes.length - 22;
  expect(v.getUint32(eocd, true)).toBe(0x06054b50);
  const files = new Map<string, string>();
  let p = v.getUint32(eocd + 16, true);
  for (let i = 0; i < v.getUint16(eocd + 10, true); i++) {
    expect(v.getUint32(p, true)).toBe(0x02014b50);
    const size = v.getUint32(p + 24, true), nameLength = v.getUint16(p + 28, true), offset = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLength));
    expect(v.getUint32(offset, true)).toBe(0x04034b50);
    const start = offset + 30 + v.getUint16(offset + 26, true) + v.getUint16(offset + 28, true);
    const data = bytes.subarray(start, start + size);
    expect(crc32(data)).toBe(v.getUint32(p + 16, true));
    files.set(name, new TextDecoder('utf-8', { fatal: true }).decode(data));
    p += 46 + nameLength;
  }
  return files;
}

describe('xlsxWrite', () => {
  it('必要な部品がそろい、シート名・参照・セルの型が正しい', () => {
    const files = unzip(writeXlsx([
      { name: '売上 & <集計>', rows: [['品名', '金額', '日付', '済'], ['りんご', 1200, { value: '2026-04-01', format: 'date' }, true], ['=1+1', { value: -50, format: 'yen' }, null, false]] },
      { name: 'Sheet2', header: false, rows: [] },
    ]));
    expect([...files.keys()]).toEqual(['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml']);
    expect(files.get('xl/workbook.xml')).toContain('<sheet name="売上 &amp; &lt;集計&gt;" sheetId="1" r:id="rId1"/>');
    const s1 = files.get('xl/worksheets/sheet1.xml')!;
    expect(s1).toContain('<c r="A1" s="8" t="inlineStr"><is><t xml:space="preserve">品名</t></is></c>'); // 見出しは太字
    expect(s1).toContain('<c r="B2"><v>1200</v></c>');
    expect(s1).toContain(`<c r="C2" s="5"><v>${isoToSerial('2026-04-01')}</v></c>`);
    expect(s1).toContain('<c r="D2" t="b"><v>1</v></c>');
    expect(s1).toContain('<c r="A3" t="inlineStr"><is><t xml:space="preserve">=1+1</t></is></c>'); // 数式にならない
    expect(s1).not.toContain('<f>');
    expect(s1).toContain('<c r="B3" s="3"><v>-50</v></c>');
    expect(s1).not.toContain('r="C3"'); // 空セルは書かない
    expect(s1).toContain('<dimension ref="A1:D3"/>');
    expect(s1).toContain('state="frozen"');
    expect(s1).toContain('<autoFilter ref="A1:D3"/>');
    expect(files.get('xl/worksheets/sheet2.xml')).toContain('<sheetData></sheetData>');
    expect(files.get('xl/styles.xml')).toContain('<cellXfs count="16">');
  });

  it('XML で使えない文字を除き、特殊文字をエスケープする。同じ入力からは同じバイト列', () => {
    const sheets = [{ name: 'a', header: false, rows: [['<b>&"\u0000\u0008\ud800x', ' 前後の空白 ', '改行\nあり', '😀']] }];
    const xml = unzip(writeXlsx(sheets)).get('xl/worksheets/sheet1.xml')!;
    expect(xml).toContain('&lt;b&gt;&amp;&quot;x</t>');
    expect(xml).toContain('> 前後の空白 </t>');
    expect(xml).toContain('改行\nあり');
    expect(xml).toContain('😀');
    expect(writeXlsx(sheets)).toEqual(writeXlsx(sheets));
  });

  it('日付: シリアル値・うるう年・1900 年の扱い・Date のタイムゾーン', () => {
    expect(isoToSerial('1900-01-01')).toBe(1);
    expect(isoToSerial('1900-02-28')).toBe(59);
    expect(isoToSerial('1900-03-01')).toBe(61);
    expect(isoToSerial('2024-02-29')).toBe(45351);
    expect(isoToSerial('2026-04-01T12:00')).toBe(46113.5);
    for (const bad of ['2026-02-30', '2023-02-29', '1899-12-31', '2026-4-1', '2026-04-01T24:00', 'today']) expect(() => isoToSerial(bad)).toThrow(XlsxWriteError);
    const at = new Date('2026-03-31T15:30:00Z'); // 日本時間では 4/1 0:30
    const jst = unzip(writeXlsx([{ name: 'a', header: false, rows: [[at, { value: at, format: 'date' }]] }])).get('xl/worksheets/sheet1.xml')!;
    expect(jst).toContain(`<c r="A1" s="6"><v>${isoToSerial('2026-04-01T00:30')}</v></c>`);
    expect(jst).toContain(`<c r="B1" s="5"><v>${isoToSerial('2026-04-01')}</v></c>`);
    const utc = unzip(writeXlsx([{ name: 'a', header: false, rows: [[{ value: at, format: 'date' }]] }], { utcOffsetMinutes: 0 })).get('xl/worksheets/sheet1.xml')!;
    expect(utc).toContain(`<v>${isoToSerial('2026-03-31')}</v>`);
  });

  it('列名と列幅', () => {
    expect([0, 25, 26, 27, 701, 702, 16383].map(columnName)).toEqual(['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA', 'XFD']);
    expect(() => columnName(16384)).toThrow(XlsxWriteError);
    const xml = unzip(writeXlsx([{ name: 'a', rows: [['番号', '株式会社とても長い名前の取引先'], ['1', 'x']], columnWidths: [undefined, 12] }])).get('xl/worksheets/sheet1.xml')!;
    expect(xml).toContain('<col min="1" max="1" width="8" customWidth="1"/>');
    expect(xml).toContain('<col min="2" max="2" width="12" customWidth="1"/>');
  });

  it('不正な入力は例外にする', () => {
    const one = (value: unknown, format?: string) => () => writeXlsx([{ name: 'a', rows: [[{ value, format } as never]] }]);
    for (const [v, f] of [[NaN], [Infinity], ['abc', 'yen'], ['2026-13-01', 'date'], [new Date('x')], ['x'.repeat(32768)], [{}], [1, 'money']] as [unknown, string?][]) expect(one(v, f)).toThrow(XlsxWriteError);
    for (const name of ['', '  ', 'a/b', 'a[1]', 'a:b', "'a", 'x'.repeat(32)]) expect(() => writeXlsx([{ name, rows: [] }])).toThrow(XlsxWriteError);
    expect(() => writeXlsx([])).toThrow(XlsxWriteError);
    expect(() => writeXlsx([{ name: 'Data', rows: [] }, { name: 'data', rows: [] }])).toThrow(/重複/);
    expect(() => writeXlsx([{ name: 'a', rows: [] }], { utcOffsetMinutes: 1.5 })).toThrow(XlsxWriteError);
    expect(() => writeXlsx([{ name: 'a', rows: [['x']], columnWidths: [0] }])).toThrow(XlsxWriteError);
  });

  it('objectsToSheet: 列の順序・見出し・書式', () => {
    const sheet = objectsToSheet('一覧', [{ id: '001', price: 100, extra: 'x' }], [{ key: 'price', label: '価格', format: 'yen' }, { key: 'id' }]);
    expect(sheet.rows).toEqual([['価格', 'id'], [{ value: 100, format: 'yen' }, { value: '001', format: undefined }]]);
    expect(() => objectsToSheet('一覧', [], [])).toThrow(XlsxWriteError);
  });
});
