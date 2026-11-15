import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aggregateRows, CsvStreamError, flattenObject, formatCsvRow, jsonToCsv, parseCsvStream, readCsvFile, serializeCsv, type CsvRow, type CsvStreamOptions } from './csvStream';

let dir = '';
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'csvstream-'));
});
afterAll(() => rm(dir, { recursive: true, force: true }));
const py = (script: string, ...args: string[]) => {
  const r = spawnSync('python3', ['-c', script, ...args], { encoding: 'utf8', maxBuffer: 1 << 29 });
  if (r.status !== 0) throw new Error(`python: ${r.stderr}`);
  return r.stdout;
};
/** 文字列をチャンクに区切って渡す。 */
const chunks = (text: string, size: number) => Array.from({ length: Math.ceil(text.length / size) || 1 }, (_, i) => text.slice(i * size, (i + 1) * size));
const read = async (text: string | string[] | Uint8Array[], o: CsvStreamOptions = {}) => {
  const out: CsvRow<string[] | Record<string, string>>[] = [];
  for await (const r of parseCsvStream(typeof text === 'string' ? [text] : text, o)) out.push(r);
  return out;
};
const rows = async (text: string, o: CsvStreamOptions = {}) => (await read(text, o)).map((r) => (Array.isArray(r.row) ? r.row : { ...r.row }));

describe('読み取り: 基本', () => {
  it('引用符・"" のエスケープ・引用符の中の区切りと改行・空の欄・CRLF / LF / CR・最後の改行なし', async () => {
    expect(await rows('a,b,c\n1,2,3\n')).toEqual([['a', 'b', 'c'], ['1', '2', '3']]);
    expect(await rows('a,b\r\n1,2\r\n')).toEqual([['a', 'b'], ['1', '2']]);
    expect(await rows('a,b\r1,2\r')).toEqual([['a', 'b'], ['1', '2']]);
    expect(await rows('a,b\n1,2')).toEqual([['a', 'b'], ['1', '2']]);
    expect(await rows('"a,b","c""d","e\nf"\n')).toEqual([['a,b', 'c"d', 'e\nf']]);
    expect(await rows('"x\r\ny"\n')).toEqual([['x\r\ny']]); // 引用符の中の CRLF は保持する
    expect(await rows(',,\n')).toEqual([['', '', '']]);
    expect(await rows('""\n"",""\n')).toEqual([[''], ['', '']]); // 引用符つきの空は空行ではない
    expect(await rows('a,b,')).toEqual([['a', 'b', '']]);
    expect(await rows('')).toEqual([]);
    expect(await rows('\n\n')).toEqual([]);
  });
  it('空行は飛ばす（既定）。skipEmptyLines: false なら 1 つの空の欄の行として返す', async () => {
    expect(await rows('a\n\nb\n')).toEqual([['a'], ['b']]);
    expect(await rows('a\n\nb\n', { skipEmptyLines: false })).toEqual([['a'], [''], ['b']]);
  });
  it('BOM は除く。区切り文字・引用符を変えられる（TSV・シングルクォート）', async () => {
    expect(await rows('\uFEFFa,b\n')).toEqual([['a', 'b']]);
    expect(await rows('a\tb\t"c\td"\n', { delimiter: '\t' })).toEqual([['a', 'b', 'c\td']]);
    expect(await rows("a;'b;c';d\n", { delimiter: ';', quote: "'" })).toEqual([['a', 'b;c', 'd']]);
    await expect(read('a', { delimiter: ',,' })).rejects.toThrow(/不正/);
    await expect(read('a', { delimiter: ',', quote: ',' })).rejects.toThrow(/不正/);
    await expect(read('a', { delimiter: '\n' })).rejects.toThrow(/不正/);
  });
  it('trim: 引用符のない欄の前後の空白を除く（引用符の中は残す）', async () => {
    expect(await rows(' a , b ," c "\n', { trim: true })).toEqual([['a', 'b', ' c ']]);
    expect(await rows(' a ,b\n')).toEqual([[' a ', 'b']]);
  });
  it('見出し: オブジェクトで返す。配列で名前を渡すと 1 行目もデータ。見出しは前後の空白を除く', async () => {
    expect(await rows('name,age\nTaro,30\nJiro,25\n', { header: true })).toEqual([{ name: 'Taro', age: '30' }, { name: 'Jiro', age: '25' }]);
    expect(await rows('Taro,30\n', { header: ['name', 'age'] })).toEqual([{ name: 'Taro', age: '30' }]);
    expect(await rows(' name , age \nT,1\n', { header: true })).toEqual([{ name: 'T', age: '1' }]);
    expect(await rows('name,age\n', { header: true })).toEqual([]);
  });
  it('見出しの不正: 重複・空・__proto__（オブジェクトを汚染させない）', async () => {
    await expect(read('a,a\n1,2\n', { header: true })).rejects.toThrow(/重複/);
    await expect(read('a,,c\n1,2,3\n', { header: true })).rejects.toThrow(/空の名前/);
    await expect(read('__proto__,b\n1,2\n', { header: true })).rejects.toThrow(/__proto__/);
    await expect(read('1,2\n', { header: ['x', 'x'] })).rejects.toThrow(/重複/);
    const [r] = await read('constructor,toString\n1,2\n', { header: true });
    expect((r!.row as Record<string, string>).constructor).toBe('1');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
  it('欄の数が見出しと違う行: error（行番号つき）・pad・keep', async () => {
    const csv = 'a,b,c\n1,2\n1,2,3,4\n';
    await expect(read(csv, { header: true })).rejects.toThrow(/欄の数.*2 行目/);
    expect(await rows(csv, { header: true, ragged: 'pad' })).toEqual([{ a: '1', b: '2', c: '' }, { a: '1', b: '2', c: '3' }]);
    expect(await rows('a,b\n1,2,3\n', { header: true, ragged: 'keep' })).toEqual([{ a: '1', b: '2' }]);
  });
  it('行番号: 引用符の中の改行を数える。エラーは行番号つき', async () => {
    const r = await read('a\n"x\ny\nz"\nb\n');
    expect(r.map((x) => x.line)).toEqual([1, 2, 5]);
    expect((await read('a\r\nb\r\n')).map((x) => x.line)).toEqual([1, 2]);
    await expect(read('a,b\n1,"unclosed\nmore\n')).rejects.toThrow(/引用符が閉じていません（2 行目）/);
    const err = await read('x\n"oops').catch((e: unknown) => e as CsvStreamError);
    expect(err).toBeInstanceOf(CsvStreamError);
    expect((err as CsvStreamError).line).toBe(2);
  });
  it('寛容な読み取り（既定）と厳密な検査（strict）: 引用符の使い方が壊れた CSV', async () => {
    expect(await rows('a"b,c\n')).toEqual([['a"b', 'c']]);
    expect(await rows('"ab"cd,e\n')).toEqual([['abcd', 'e']]);
    await expect(read('a"b\n', { strict: true })).rejects.toThrow(/途中に "/);
    await expect(read('"ab"cd\n', { strict: true })).rejects.toThrow(/余分な文字/);
    expect(await rows('"ab","cd"\n', { strict: true })).toEqual([['ab', 'cd']]);
  });
  it('上限: 閉じていない引用符で巨大な欄になる・欄が多すぎる、を途中で止める', async () => {
    await expect(read(`"${'x'.repeat(2000)}`, { maxFieldLength: 1000 })).rejects.toThrow(/欄の長さが上限/);
    await expect(read('x'.repeat(2000), { maxFieldLength: 1000 })).rejects.toThrow(/欄の長さが上限/);
    await expect(read(','.repeat(50), { maxFields: 10 })).rejects.toThrow(/欄数が上限/);
    const t = Date.now();
    await expect(read(`"${'x'.repeat(5_000_000)}`, { maxFieldLength: 100_000 })).rejects.toThrow();
    expect(Date.now() - t).toBeLessThan(3000);
  });
});

describe('読み取り: チャンクの切れ目・文字コード', () => {
  const tricky = 'id,text,note\r\n1,"he said ""hi""\r\nline2","a,b"\r\n2,"",\r\n3,日本語🙂,"""quoted"""\r\n"4","x\ny",z\r\n';
  const expected = [['id', 'text', 'note'], ['1', 'he said "hi"\r\nline2', 'a,b'], ['2', '', ''], ['3', '日本語🙂', '"quoted"'], ['4', 'x\ny', 'z']];
  it('どこで区切っても同じ結果（1 文字ずつ・2・3・…）。"" や CRLF の途中の切れ目も', async () => {
    for (const size of [1, 2, 3, 4, 5, 7, 11, 64, tricky.length]) expect((await read(chunks(tricky, size))).map((r) => r.row), `size ${size}`).toEqual(expected);
  });
  it('バイト列のチャンク: 多バイト文字（日本語・絵文字）が切れ目で壊れない。BOM つき', async () => {
    const bytes = new TextEncoder().encode(`\uFEFF${tricky}`);
    for (const size of [1, 2, 3, 5, 13]) {
      const parts = Array.from({ length: Math.ceil(bytes.length / size) }, (_, i) => bytes.subarray(i * size, (i + 1) * size));
      expect((await read(parts)).map((r) => r.row), `size ${size}`).toEqual(expected);
    }
  });
  it('Shift_JIS・UTF-16LE の入力（Excel の日本語 CSV）', async () => {
    const f = join(dir, 'sjis.csv');
    py(`import sys; open(sys.argv[1],'wb').write('店舗,金額\\r\\n東京,"1,000"\\r\\n大阪,2000\\r\\n機種依存①,3\\r\\n'.encode('cp932'))`, f);
    const bytes = new Uint8Array(await readFile(f));
    const parts = Array.from({ length: bytes.length }, (_, i) => bytes.subarray(i, i + 1)); // 1 バイトずつ
    expect((await read(parts, { encoding: 'shift_jis', header: true })).map((r) => r.row)).toEqual([{ 店舗: '東京', 金額: '1,000' }, { 店舗: '大阪', 金額: '2000' }, { 店舗: '機種依存①', 金額: '3' }]);
    const u16 = join(dir, 'u16.csv');
    py(`import sys; open(sys.argv[1],'wb').write(b'\\xff\\xfe' + 'a,b\\r\\n日本,語\\r\\n'.encode('utf-16-le'))`, u16);
    expect((await read([new Uint8Array(await readFile(u16))], { encoding: 'utf-16le' })).map((r) => r.row)).toEqual([['a', 'b'], ['日本', '語']]);
  });
});

describe('Python の csv モジュールとの突き合わせ（ランダムな難しい CSV）', () => {
  it('3 通りの区切り文字・ランダムな欄（引用符・改行・区切り・日本語・空白）を、さまざまなチャンクで読んで一致する', async () => {
    for (const [i, delim] of [',', '\t', ';'].entries()) {
      const f = join(dir, `fuzz${i}.csv`);
      const expectedJson = py(
        `
import csv, random, sys, json
random.seed(int(sys.argv[2]))
delim = sys.argv[3]
atoms = ['a', 'b c', ' lead', 'trail ', '"', '""', delim, '\\n', '\\r\\n', '\\r', '日本語', '🙂', '', '=1+1', "it's", 'x' * 40]
rows = []
for _ in range(400):
    n = random.randint(1, 6)
    rows.append([''.join(random.choice(atoms) for _ in range(random.randint(0, 4))) for _ in range(n)])
with open(sys.argv[1], 'w', newline='', encoding='utf-8') as fh:
    csv.writer(fh, delimiter=delim).writerows(rows)
with open(sys.argv[1], newline='', encoding='utf-8') as fh:
    print(json.dumps([r for r in csv.reader(fh, delimiter=delim)], ensure_ascii=False))`,
        f,
        String(1000 + i),
        delim,
      );
      const expected = JSON.parse(expectedJson) as string[][];
      const text = await readFile(f, 'utf8');
      for (const size of [1, 3, 17, 1000, text.length]) {
        const got = (await read(chunks(text, size), { delimiter: delim, skipEmptyLines: false })).map((r) => r.row);
        // Python は空の 1 欄の行も [] ではなく [''] として返す。空行（欄が 1 つで空）の扱いだけを揃えて比べる
        expect(got.length, `delim ${JSON.stringify(delim)} size ${size}`).toBe(expected.length);
        expect(got).toEqual(expected.map((r) => (r.length === 0 ? [''] : r)));
      }
    }
  });
  it('書き出した CSV を Python が同じ内容で読める（引用符・改行・区切り・日本語・先頭末尾の空白）', async () => {
    const data = [['id', 'text'], ['1', 'a,b'], ['2', 'he said "hi"'], ['3', 'line1\nline2'], ['4', ' padded '], ['5', '日本語🙂'], ['6', ''], ['7', 'x\r\ny'], ['8', '\ttab']];
    let csv = '';
    for await (const c of serializeCsv(data, { formulaGuard: false })) csv += c;
    const f = join(dir, 'ours.csv');
    await writeFile(f, csv);
    const got = JSON.parse(py(`import csv,sys,json\nprint(json.dumps(list(csv.reader(open(sys.argv[1],newline='',encoding='utf-8'))),ensure_ascii=False))`, f)) as string[][];
    expect(got).toEqual(data);
    expect((await read(csv)).map((r) => r.row)).toEqual(data); // 自分で読んでも往復する
  });
});

describe('書き出し・JSON ⇄ CSV', () => {
  const all = async (it: AsyncIterable<string>) => {
    let s = '';
    for await (const c of it) s += c;
    return s;
  };
  it('引用が必要なときだけ引用。null・undefined は空、日付は ISO、オブジェクトは JSON', () => {
    expect(formatCsvRow(['a', 'b c', 'x,y', 'q"r', 'l1\nl2', ' sp', null, undefined, 1, true, new Date('2026-01-31T00:00:00Z'), { a: 1 }])).toBe('a,b c,"x,y","q""r","l1\nl2"," sp",,,1,true,2026-01-31T00:00:00.000Z,"{""a"":1}"');
    expect(formatCsvRow(['a;b', 'c'], { delimiter: ';' })).toBe('"a;b";c');
  });
  it('数式の実行を防ぐ（= + - @ タブ CR で始まる文字列に '+"'"+' を付ける）。数値はそのまま。formulaGuard: false で無効', () => {
    expect(formatCsvRow(['=HYPERLINK("http://evil")', '+1', '-1', '@SUM(A1)', '\tcmd', 'ok', -5, '-5'])).toBe('"\'=HYPERLINK(""http://evil"")",\'+1,\'-1,\'@SUM(A1),\'\tcmd,ok,-5,\'-5');
    expect(formatCsvRow(['=1+1'], { formulaGuard: false })).toBe('=1+1');
  });
  it('serializeCsv: 行末（既定 CRLF）・BOM・オブジェクトの行（見出し）・列の指定・空の入力', async () => {
    expect(await all(serializeCsv([['a', 'b'], [1, 2]]))).toBe('a,b\r\n1,2\r\n');
    expect(await all(serializeCsv([['a']], { eol: '\n', bom: true }))).toBe('\uFEFFa\n');
    expect(await all(serializeCsv([{ x: 1, y: 'a,b' }, { x: 2, y: null, z: 'ignored' }]))).toBe('x,y\r\n1,"a,b"\r\n2,\r\n');
    expect(await all(serializeCsv([{ x: 1, y: 2 }], { columns: ['y', 'x', 'missing'] }))).toBe('y,x,missing\r\n2,1,\r\n');
    expect(await all(serializeCsv([], { bom: true }))).toBe('\uFEFF');
    expect(await all(serializeCsv([]))).toBe('');
    async function* gen() {
      yield ['a'];
      yield ['b'];
    }
    expect(await all(serializeCsv(gen()))).toBe('a\r\nb\r\n'); // 非同期ジェネレーターも渡せる
  });
  it('見出しの列名には数式の無効化をしない（名前が壊れないように）', async () => {
    expect(await all(serializeCsv([{ '-delta': '-x' }]))).toBe('-delta\r\n\'-x\r\n');
  });
  it('jsonToCsv: 入れ子のオブジェクトを a.b に平らにし、配列は JSON。列は全行のキーの和集合', async () => {
    expect(flattenObject({ a: { b: 1, c: { d: 2 } }, e: [1, 2], f: null, g: new Date(0) })).toEqual({ 'a.b': 1, 'a.c.d': 2, e: '[1,2]', f: null, g: new Date(0) });
    const csv = await all(jsonToCsv([{ id: 1, user: { name: 'Taro' } }, { id: 2, extra: 'x', user: { name: 'Jiro', age: 3 } }]));
    expect(csv).toBe('id,user.name,extra,user.age\r\n1,Taro,,\r\n2,Jiro,x,3\r\n');
    expect(await all(jsonToCsv([{ a: { b: 1 } }], { flatten: false }))).toBe('a\r\n"{""b"":1}"\r\n');
  });
});

describe('集計（aggregateRows）', () => {
  const csv = '店舗,商品,金額\n東京,A,"1,000"\n東京,B,2000\n大阪,A,500\n大阪,A,abc\n大阪,A,\n東京,A,-250.5\n';
  const src = () => parseCsvStream([csv], { header: true }) as AsyncIterable<CsvRow<Record<string, string>>>;
  it('グループごとの件数・合計・最小・最大・平均（桁区切り・小数・負数・数値でない値は invalid）', async () => {
    const r = await aggregateRows(src(), { by: ['店舗'], numbers: ['金額'] });
    expect(r.map((g) => g.key['店舗'])).toEqual(['大阪', '東京']);
    expect(r[0]).toMatchObject({ count: 3, stats: { 金額: { sum: 500, min: 500, max: 500, avg: 500, count: 1, invalid: 2 } } });
    expect(r[1]).toMatchObject({ count: 3, stats: { 金額: { sum: 2749.5, min: -250.5, max: 2000, count: 3, invalid: 0 } } });
    expect(r[1]!.stats['金額']!.avg).toBeCloseTo(916.5);
  });
  it('複数の列でグループ化・全体で 1 グループ・グループが上限を超えたらエラー・列がなければエラー', async () => {
    expect((await aggregateRows(src(), { by: ['店舗', '商品'] })).map((g) => `${g.key['店舗']}/${g.key['商品']}:${g.count}`)).toEqual(['大阪/A:3', '東京/A:2', '東京/B:1']);
    expect(await aggregateRows(src(), { numbers: ['金額'] })).toHaveLength(1);
    await expect(aggregateRows(src(), { by: ['店舗', '商品'], maxGroups: 2 })).rejects.toThrow(/上限/);
    await expect(aggregateRows(src(), { by: ['nothing'] })).rejects.toThrow(/列がありません/);
    await expect(aggregateRows(src(), { numbers: ['nothing'] })).rejects.toThrow(/列がありません/);
  });
  it('Python の計算と一致する（ランダムな 5,000 行）', async () => {
    const f = join(dir, 'agg.csv');
    const expected = JSON.parse(
      py(
        `
import csv, random, sys, json, collections
random.seed(7)
rows = [[random.choice(['東京','大阪','名古屋','福岡']), random.choice('ABC'), str(round(random.uniform(-100, 10000), 2))] for _ in range(5000)]
with open(sys.argv[1], 'w', newline='', encoding='utf-8') as fh:
    w = csv.writer(fh); w.writerow(['store','item','amount']); w.writerows(rows)
g = collections.defaultdict(list)
for s, i, a in rows: g[s].append(float(a))
print(json.dumps({s: {'n': len(v), 'sum': sum(v), 'min': min(v), 'max': max(v)} for s, v in g.items()}, ensure_ascii=False))`,
        f,
      ),
    ) as Record<string, { n: number; sum: number; min: number; max: number }>;
    const got = await aggregateRows(readCsvFile(f, { header: true }) as never, { by: ['store'], numbers: ['amount'] });
    expect(got).toHaveLength(4);
    for (const g of got) {
      const e = expected[g.key['store']!]!;
      expect(g.count).toBe(e.n);
      expect(g.stats['amount']!.sum).toBeCloseTo(e.sum, 6);
      expect(g.stats['amount']!.min).toBe(e.min);
      expect(g.stats['amount']!.max).toBe(e.max);
    }
  });
});

describe('巨大なファイル', () => {
  it('30 万行（約 20MB）を、ストリームで数秒以内に読める。途中でやめてもよい', async () => {
    const f = join(dir, 'big.csv');
    py(`
import sys
with open(sys.argv[1], 'w', newline='', encoding='utf-8') as fh:
    fh.write('id,name,amount,memo\\r\\n')
    for i in range(300000):
        fh.write(f'{i},"user {i}, jr.",{i % 1000}.5,"line1\\nline2 ""q"""\\r\\n')`, f);
    const t = Date.now();
    let n = 0;
    let sum = 0;
    for await (const { row } of readCsvFile(f, { header: true })) {
      n++;
      sum += Number((row as Record<string, string>).amount);
    }
    expect(n).toBe(300000);
    expect(sum).toBeCloseTo(Array.from({ length: 300000 }, (_, i) => (i % 1000) + 0.5).reduce((a, b) => a + b, 0), 3);
    expect(Date.now() - t).toBeLessThan(15_000);
    let seen = 0;
    for await (const _ of readCsvFile(f)) if (++seen === 10) break; // 途中でやめても、残りを読み込まない
    expect(seen).toBe(10);
  });
  it('存在しないファイルは例外', async () => {
    await expect(readCsvFile(join(dir, 'missing.csv')).next()).rejects.toThrow(/ENOENT/);
  });
});
