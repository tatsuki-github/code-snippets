import { describe, expect, it } from 'vitest';
import { deflateRawSync } from 'node:zlib';
import { readXlsx, sheetToObjects, XlsxError } from '../scripts/catalog/biz-library/xlsxRead';

// ---- テスト用の最小 ZIP / xlsx ビルダー
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(files: Record<string, string>, method: 0 | 8 = 8): Uint8Array {
  const locals: Buffer[] = [], central: Buffer[] = [];
  let off = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text), comp = method === 8 ? deflateRawSync(data) : data, n = Buffer.from(name);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(method, 8); lh.writeUInt32LE(crc32(data), 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(n.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(method, 10); ch.writeUInt32LE(crc32(data), 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(n.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, n, comp); central.push(ch, n); off += 30 + n.length + comp.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return new Uint8Array(Buffer.concat([...locals, cd, end]));
}
const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
function xlsx(sheets: { name: string; xml: string }[], o: { shared?: string[]; styles?: string; wbPr?: string } = {}, method: 0 | 8 = 8) {
  const files: Record<string, string> = {
    '[Content_Types].xml': '<Types/>',
    'xl/workbook.xml': `<workbook ${NS}>${o.wbPr ?? ''}<sheets>${sheets.map((s, i) => `<sheet name="${s.name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships>${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="x" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`,
  };
  sheets.forEach((s, i) => (files[`xl/worksheets/sheet${i + 1}.xml`] = `<worksheet ${NS}><sheetData>${s.xml}</sheetData></worksheet>`));
  if (o.shared) files['xl/sharedStrings.xml'] = `<sst ${NS}>${o.shared.map((s) => `<si>${s.startsWith('<') ? s : `<t>${s}</t>`}</si>`).join('')}</sst>`;
  if (o.styles) files['xl/styles.xml'] = o.styles;
  return zip(files, method);
}
// xf: 0=標準, 1=組み込みの日付(14), 2=独自の日付 "yyyy年m月d日", 3=独自の数値 0.00, 4=日時 (22)
const STYLES = `<styleSheet ${NS}><numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy&quot;年&quot;m&quot;月&quot;d&quot;日&quot;"/><numFmt numFmtId="165" formatCode="0.00"/></numFmts><cellXfs count="5"><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/><xf numFmtId="165"/><xf numFmtId="22"/></cellXfs></styleSheet>`;

describe('xlsxRead', () => {
  it('文字列（共有・インライン・数式結果）・数値・真偽値・空セル・エラー値', () => {
    const [s] = readXlsx(xlsx([{ name: '利用者', xml: '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>山田 太郎</t></is></c><c r="B2"><v>42</v></c><c r="C2" t="b"><v>1</v></c><c r="D2" t="str"><f>A2&amp;"様"</f><v>山田 太郎様</v></c><c r="E2" t="e"><v>#N/A</v></c><c r="F2"/></row>' }], { shared: ['氏名', '年齢'] }));
    expect(s!.name).toBe('利用者');
    expect(s!.rows).toEqual([['氏名', '年齢'], ['山田 太郎', 42, true, '山田 太郎様', null, null]]);
  });
  it('飛んだ列・飛んだ行は null / 空配列で位置を保つ。列記号 AA 以降も正しい', () => {
    const [s] = readXlsx(xlsx([{ name: 'S', xml: '<row r="2"><c r="C2"><v>1</v></c><c r="AA2"><v>2</v></c></row><row r="5"><c r="B5"><v>3</v></c></row>' }]));
    expect(s!.rows[0]).toEqual([]);
    expect(s!.rows[1]![2]).toBe(1);
    expect(s!.rows[1]!.length).toBe(27);
    expect(s!.rows[1]![26]).toBe(2);
    expect(s!.rows[1]![0]).toBeNull();
    expect(s!.rows[4]).toEqual([null, 3]);
    expect(s!.rows).toHaveLength(5);
  });
  it('日付書式のセルは ISO 日付に（組み込み・独自書式・日時）。数値書式は数値のまま。serial 指定で元の値', () => {
    const xml = '<row r="1"><c r="A1" s="1"><v>44652</v></c><c r="B1" s="2"><v>45000</v></c><c r="C1" s="4"><v>44652.5</v></c><c r="D1" s="3"><v>12.5</v></c><c r="E1"><v>44652</v></c></row>';
    expect(readXlsx(xlsx([{ name: 'S', xml }], { styles: STYLES }))[0]!.rows[0]).toEqual(['2022-04-01', '2023-03-15', '2022-04-01T12:00:00', 12.5, 44652]);
    expect(readXlsx(xlsx([{ name: 'S', xml }], { styles: STYLES }), { dates: 'serial' })[0]!.rows[0]![0]).toBe(44652);
  });
  it('1900 年システムの閏年バグ（シリアル 60 は存在しない 2/29）と 1904 年システム', () => {
    const xml = '<row r="1"><c r="A1" s="1"><v>1</v></c><c r="B1" s="1"><v>59</v></c><c r="C1" s="1"><v>61</v></c></row>';
    expect(readXlsx(xlsx([{ name: 'S', xml }], { styles: STYLES }))[0]!.rows[0]).toEqual(['1900-01-01', '1900-02-28', '1900-03-01']);
    expect(readXlsx(xlsx([{ name: 'S', xml: '<row r="1"><c r="A1" s="1"><v>0</v></c></row>' }], { styles: STYLES, wbPr: '<workbookPr date1904="1"/>' }))[0]!.rows[0]).toEqual(['1904-01-01']);
  });
  it('共有文字列: リッチテキスト（分割）・ふりがな・XML エンティティ・改行・数値文字参照', () => {
    const [s] = readXlsx(xlsx([{ name: 'S', xml: '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row>' }], { shared: ['<r><t>山田</t></r><r><t> 太郎</t></r><rPh sb="0" eb="2"><t>ヤマダ</t></rPh>', 'A &amp; B &lt;c&gt; &#x3042;&#12354;', '<t xml:space="preserve">1行目\n2行目</t>'.replace(/^<t[^>]*>|<\/t>$/g, '')] }));
    expect(s!.rows[0]).toEqual(['山田 太郎', 'A & B <c> ああ', '1行目\n2行目']);
  });
  it('複数シートと、シート名のエンティティ。ストア（無圧縮）の ZIP も読める', () => {
    const f = xlsx([{ name: 'A&amp;B', xml: '<row r="1"><c r="A1"><v>1</v></c></row>' }, { name: '2枚目', xml: '<row r="1"><c r="A1"><v>2</v></c></row>' }], {}, 0);
    expect(readXlsx(f).map((s) => [s.name, s.rows[0]![0]])).toEqual([['A&B', 1], ['2枚目', 2]]);
  });
  it('sheetToObjects: 見出し行からオブジェクト化。空行・見出しなしの列は無視、前後の空白は除去', () => {
    const [s] = readXlsx(xlsx([{ name: 'S', xml: '<row r="1"><c r="A1" t="inlineStr"><is><t> 氏名 </t></is></c><c r="B1" t="inlineStr"><is><t>番号</t></is></c></row><row r="2"/><row r="3"><c r="A3" t="inlineStr"><is><t>山田</t></is></c><c r="B3" t="inlineStr"><is><t>0012</t></is></c><c r="C3"><v>9</v></c></row>' }]));
    expect(sheetToObjects(s!)).toEqual([{ 氏名: '山田', 番号: '0012' }]);
  });
  it('不正なファイル: xlsx でない・壊れた ZIP・パスワード・空は XlsxError', () => {
    expect(() => readXlsx(new TextEncoder().encode('hello'))).toThrow(XlsxError);
    expect(() => readXlsx(new Uint8Array(0))).toThrow(XlsxError);
    expect(() => readXlsx(zip({ 'a.txt': 'x' }))).toThrow(/workbook/);
    const good = xlsx([{ name: 'S', xml: '' }]);
    const broken = good.slice(); // すべてのローカルヘッダーの署名を壊す
    for (let i = 0; i + 4 < broken.length; i++) if (broken[i] === 0x50 && broken[i + 1] === 0x4b && broken[i + 2] === 3 && broken[i + 3] === 4) broken[i] = 0;
    expect(() => readXlsx(broken)).toThrow(XlsxError);
  });
  it('ZIP 爆弾・巨大シートの上限', () => {
    const big = xlsx([{ name: 'S', xml: `<row r="1"><c r="A1" t="inlineStr"><is><t>${'a'.repeat(5_000_000)}</t></is></c></row>` }]);
    expect(() => readXlsx(big)).toThrow(/圧縮率|大きすぎ/);
    expect(() => readXlsx(xlsx([{ name: 'S', xml: '<row r="3"><c r="A3"><v>1</v></c></row>' }]), { maxRows: 2 })).toThrow(/行数/);
    expect(() => readXlsx(xlsx([{ name: 'S', xml: '<row r="1"><c r="ZZ1"><v>1</v></c></row>' }]), { maxCols: 100 })).toThrow(/列数/);
  });
  it('実用的な速さ（1 万行 × 8 列）', () => {
    const rows = Array.from({ length: 10_000 }, (_, i) => `<row r="${i + 1}">${'ABCDEFGH'.split('').map((c, j) => `<c r="${c}${i + 1}"><v>${i * j}</v></c>`).join('')}</row>`).join('');
    const t0 = performance.now();
    const [s] = readXlsx(xlsx([{ name: 'S', xml: rows }]));
    expect(s!.rows).toHaveLength(10_000);
    expect(performance.now() - t0).toBeLessThan(2000);
  });
});

describe('悪意あるファイル（セキュリティ）', () => {
  it('閉じていないセルを大量に並べても二乗時間にならない', () => {
    const t0 = Date.now();
    // 圧縮率の検査（ZIP 爆弾対策）に先に引っかからないよう、1MB 未満・参照がすべて異なる内容にする
    const cells = Array.from({ length: 50_000 }, (_, i) => `<c r="A${i + 1}">`).join('');
    const bytes = xlsx([{ name: 'S', xml: `<row r="1">${cells}</row>` }]);
    try { readXlsx(bytes); } catch { /* 上限エラーでもよい。時間だけを見る */ }
    expect(Date.now() - t0).toBeLessThan(500);
  });
});
