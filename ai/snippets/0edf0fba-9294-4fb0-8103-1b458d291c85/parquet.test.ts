import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { ParquetError, lz4BlockDecompress, parquetFileMetadata, parquetFileRows, parquetMetadata, parquetRows, readParquet, snappyDecompress } from './parquet';

const dir = mkdtempSync(join(tmpdir(), 'pq-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** PyArrow を独立した正解にする。PYORACLE_PATH にその場所を指定する。ない環境では null。 */
const PRELUDE = `import json,sys,os,datetime,decimal,math
p=os.environ.get('PYORACLE_PATH')
if p: sys.path.insert(0,p)
import pyarrow as pa, pyarrow.parquet as pq
def norm(v):
    if v is None: return None
    if isinstance(v,bool): return v
    if isinstance(v,int): return v if abs(v)<2**53 else {'$big':str(v)}
    if isinstance(v,float):
        if math.isnan(v): return {'$f':'nan'}
        if math.isinf(v): return {'$f':'inf' if v>0 else '-inf'}
        if v==0 and math.copysign(1,v)<0: return {'$f':'-0'}
        return v
    if isinstance(v,datetime.datetime):
        import calendar
        return {'$ts':calendar.timegm(v.utctimetuple())*1000+v.microsecond//1000}
    if isinstance(v,datetime.date): return v.isoformat()
    if isinstance(v,decimal.Decimal): return str(v)
    if isinstance(v,(bytes,bytearray)): return {'$bytes':v.hex()}
    if isinstance(v,str): return v
    return {'$other':repr(v)}
def rows(path,cols=None):
    t=pq.read_table(path,columns=cols)
    return [{k:norm(v) for k,v in r.items()} for r in t.to_pylist()]
`;
const py = (script: string): any => {
  const r = spawnSync('python3', ['-I', '-c', PRELUDE + script], { encoding: 'utf8', maxBuffer: 1 << 29, env: process.env });
  if (r.status !== 0) {
    if (/No module named/.test(r.stderr)) return null;
    throw new Error(r.stderr);
  }
  return r.stdout.trim() ? JSON.parse(r.stdout) : null;
};
/** 自分の出力を、Python 側と同じ JSON の形にする。 */
const norm = (v: unknown): unknown => {
  if (v === null || v === undefined) return null;
  if (typeof v === 'bigint') return { $big: String(v) };
  if (typeof v === 'number') return Number.isNaN(v) ? { $f: 'nan' } : v === Infinity ? { $f: 'inf' } : v === -Infinity ? { $f: '-inf' } : Object.is(v, -0) ? { $f: '-0' } : v;
  if (v instanceof Date) return { $ts: v.getTime() };
  if (v instanceof Uint8Array) return { $bytes: Buffer.from(v).toString('hex') };
  return v;
};
const normRows = (rs: Record<string, unknown>[]) => rs.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, norm(v)])));

describe('圧縮の展開（独立した実装と照合）', () => {
  it('snappy: リテラル・コピー（重なるコピーを含む）を展開できる。壊れた入力・宣言の偽装・上限は ParquetError', () => {
    // 実際の snappy ページを読めることは、後の PyArrow のファイルの試験で確かめる。ここでは手で作ったブロックと異常系
    const lit = (s: string) => { const b = Buffer.from(s); return Buffer.concat([Buffer.from([b.length]), Buffer.from([(b.length - 1) << 2]), b]); };
    expect(Buffer.from(snappyDecompress(lit('hello'))).toString()).toBe('hello');
    // コピー: "abcabcabc" = リテラル "abc" + コピー（長さ 6、オフセット 3）
    const copy = Buffer.concat([Buffer.from([9]), Buffer.from([(3 - 1) << 2]), Buffer.from('abc'), Buffer.from([((6 - 1) << 2) | 2, 3, 0])]);
    expect(Buffer.from(snappyDecompress(copy)).toString()).toBe('abcabcabc');
    expect(snappyDecompress(Buffer.from([0]))).toEqual(new Uint8Array(0));
    for (const bad of [Buffer.from([]), Buffer.from([5, 0x10]), Buffer.from([3, 0x08, 0x61]), Buffer.concat([Buffer.from([9]), Buffer.from([2 << 2]), Buffer.from('abc'), Buffer.from([((6 - 1) << 2) | 2, 9, 0])]), Buffer.from([0x80, 0x80, 0x80, 0x80, 0x80, 0x01]), Buffer.from([200, 1, 2])]) expect(() => snappyDecompress(bad), bad.toString('hex')).toThrow(ParquetError);
    expect(() => snappyDecompress(Buffer.from([0xff, 0xff, 0xff, 0xff, 0x0f]), 1000)).toThrow(/上限/);
  });
  it('lz4 ブロック: リテラルとコピー・長い長さ・異常系', () => {
    const block = Buffer.concat([Buffer.from([0x32]), Buffer.from('abc'), Buffer.from([3, 0])]); // リテラル 3 + コピー 2+4=6
    expect(Buffer.from(lz4BlockDecompress(block, 9)).toString()).toBe('abcabcabc');
    expect(() => lz4BlockDecompress(block, 8)).toThrow(ParquetError);
    expect(() => lz4BlockDecompress(Buffer.from([0x10, 0x61, 9, 0]), 5)).toThrow(/範囲外/);
    expect(() => lz4BlockDecompress(Buffer.from([0xf0]), 20)).toThrow(ParquetError);
  });
});

let seq = 0;
/** Python で Parquet を作り、同じファイルを PyArrow で読んだ結果を返す。 */
const make = (script: string): { path: string; expected: Record<string, unknown>[] } | null => {
  const path = join(dir, `t${seq++}.parquet`).replace(/\\/g, '/');
  const out = py(`${script}\npath=${JSON.stringify(path)}\nprint(json.dumps(rows(path)))`.replace('WRITE_PATH', JSON.stringify(path)));
  return out ? { path, expected: out } : null;
};
const TABLE = `
import random
random.seed(3)
n=2500
def maybe(f,p=0.2): return [None if random.random()<p else f(i) for i in range(n)]
data={
 'id': pa.array(list(range(n)),pa.int64()),
 'i8': pa.array(maybe(lambda i: random.randint(-128,127)),pa.int8()),
 'i16': pa.array(maybe(lambda i: random.randint(-30000,30000)),pa.int16()),
 'i32': pa.array(maybe(lambda i: random.randint(-2**31,2**31-1)),pa.int32()),
 'i64': pa.array(maybe(lambda i: random.randint(-2**62,2**62)),pa.int64()),
 'u8': pa.array(maybe(lambda i: random.randint(0,255)),pa.uint8()),
 'u32': pa.array(maybe(lambda i: random.randint(0,2**32-1)),pa.uint32()),
 'u64': pa.array(maybe(lambda i: random.randint(0,2**64-1)),pa.uint64()),
 'f32': pa.array(maybe(lambda i: random.choice([0.5,-1.25,3.0e10,float('nan'),float('inf'),-0.0,1e-30])),pa.float32()),
 'f64': pa.array(maybe(lambda i: random.choice([random.random()*1e6,-0.0,float('nan'),float('-inf'),1e-300,2.5e300])),pa.float64()),
 'b': pa.array(maybe(lambda i: random.random()<0.5),pa.bool_()),
 's': pa.array(maybe(lambda i: random.choice(['','a','日本語のテキスト','😀 emoji','x'*random.randint(0,300),'line\\nbreak'])),pa.string()),
 'cat': pa.array(maybe(lambda i: random.choice(['red','green','blue'])),pa.string()),
 'bin': pa.array(maybe(lambda i: bytes(random.randint(0,255) for _ in range(random.randint(0,20)))),pa.binary()),
 'fix': pa.array(maybe(lambda i: bytes(random.randint(0,255) for _ in range(4))),pa.binary(4)),
 'd32': pa.array(maybe(lambda i: datetime.date(1900,1,1)+datetime.timedelta(days=random.randint(0,60000))),pa.date32()),
 'ts_ms': pa.array(maybe(lambda i: datetime.datetime(1960,1,1)+datetime.timedelta(milliseconds=random.randint(0,4*10**12))),pa.timestamp('ms')),
 'ts_us': pa.array(maybe(lambda i: datetime.datetime(1970,1,1)+datetime.timedelta(microseconds=random.randint(-10**14,4*10**15))),pa.timestamp('us')),
 'ts_utc': pa.array(maybe(lambda i: datetime.datetime(2000,1,1,tzinfo=datetime.timezone.utc)+datetime.timedelta(seconds=random.randint(0,10**9))),pa.timestamp('ms',tz='UTC')),
 'dec': pa.array(maybe(lambda i: decimal.Decimal(random.randint(-10**11,10**11)).scaleb(-2)),pa.decimal128(14,2)),
 'dec_big': pa.array(maybe(lambda i: decimal.Decimal(random.randint(-10**30,10**30)).scaleb(-5)),pa.decimal128(38,5)),
}
table=pa.table(data)
`;
describe('PyArrow が書いた Parquet を読む（PyArrow の読み取り結果と照合）', () => {
  const variants: [string, string][] = [
    ['無圧縮・辞書', "compression='none'"],
    ['snappy・辞書', "compression='snappy'"],
    ['gzip', "compression='gzip'"],
    ['brotli', "compression='brotli'"],
    ['zstd', "compression='zstd'"],
    ['lz4', "compression='lz4'"],
    ['snappy・辞書なし', "compression='snappy',use_dictionary=False"],
    ['データページ v2・zstd', "compression='zstd',data_page_version='2.0'"],
    ['データページ v2・無圧縮・辞書なし', "compression='none',data_page_version='2.0',use_dictionary=False"],
    ['小さいページ・小さい行グループ（複数のページと行グループ）', "compression='snappy',row_group_size=300,data_page_size=2000"],
    ['統計なし・複数行グループ・v2', "compression='gzip',row_group_size=1000,write_statistics=False,data_page_version='2.0',data_page_size=3000"],
  ];
  for (const [name, opts] of variants) {
    it(`${name}: 全部の型（整数 8 種・浮動小数点（NaN・inf・-0）・真偽・文字列（日本語・絵文字・空・長い）・バイナリ・日付・タイムスタンプ・小数）で行が一致`, () => {
      const m = make(`${TABLE}\npq.write_table(table,WRITE_PATH,${opts},store_schema=False)`);
      if (!m) return;
      const got = normRows([...parquetRows(new Uint8Array(readFileSync(m.path)))]);
      expect(got).toHaveLength(m.expected.length);
      got.forEach((row, i) => { if (JSON.stringify(row) !== JSON.stringify(m.expected[i])) { const k = Object.keys(row).find((c) => JSON.stringify(row[c]) !== JSON.stringify(m.expected[i]![c]))!; throw new Error(`行 ${i} 列 ${k}: 自分 ${JSON.stringify(row[k])} / PyArrow ${JSON.stringify(m.expected[i]![k])}`); } });
    });
  }
  const encodings: [string, string, string][] = [
    ['DELTA_BINARY_PACKED（整数）', "column_encoding={'id':'DELTA_BINARY_PACKED','i32':'DELTA_BINARY_PACKED','i64':'DELTA_BINARY_PACKED','i16':'DELTA_BINARY_PACKED'},use_dictionary=False", 'v1'],
    ['DELTA_LENGTH_BYTE_ARRAY（文字列・バイナリ）', "column_encoding={'s':'DELTA_LENGTH_BYTE_ARRAY','bin':'DELTA_LENGTH_BYTE_ARRAY'},use_dictionary=False", 'v1'],
    ['DELTA_BYTE_ARRAY（文字列・バイナリ）', "column_encoding={'s':'DELTA_BYTE_ARRAY','bin':'DELTA_BYTE_ARRAY','fix':'DELTA_BYTE_ARRAY'},use_dictionary=False", 'v1'],
    ['BYTE_STREAM_SPLIT（浮動小数点）', "column_encoding={'f32':'BYTE_STREAM_SPLIT','f64':'BYTE_STREAM_SPLIT'},use_dictionary=False", 'v1'],
    ['RLE（真偽）', "column_encoding={'b':'RLE'},use_dictionary=False,data_page_version='2.0'", 'v2'],
  ];
  for (const [name, opts] of encodings) {
    it(`符号化 ${name}`, () => {
      const m = make(`${TABLE}\npq.write_table(table,WRITE_PATH,compression='snappy',${opts},store_schema=False)`);
      if (!m) return;
      expect(normRows([...parquetRows(new Uint8Array(readFileSync(m.path)))])).toEqual(m.expected);
    });
  }
  it('必須（null なし）の列・全部 null の列・1 行・0 行・極端に長い文字列', () => {
    const m = make(`
t=pa.table({'req':pa.array([1,2,3],pa.int32()),'allnull':pa.array([None,None,None],pa.int64()),'s':pa.array(['x'*5_000_000,'',None])},schema=pa.schema([pa.field('req',pa.int32(),nullable=False),pa.field('allnull',pa.int64()),pa.field('s',pa.string())]))
pq.write_table(t,WRITE_PATH,compression='zstd')`);
    if (m) expect(normRows([...parquetRows(new Uint8Array(readFileSync(m.path)))])).toEqual(m.expected);
    const one = make("pq.write_table(pa.table({'a':[1]}),WRITE_PATH)");
    if (one) expect(normRows([...parquetRows(new Uint8Array(readFileSync(one.path)))])).toEqual([{ a: 1 }]);
    const zero = make("pq.write_table(pa.table({'a':pa.array([],pa.int64()),'s':pa.array([],pa.string())}),WRITE_PATH)");
    if (zero) {
      expect([...parquetRows(new Uint8Array(readFileSync(zero.path)))]).toEqual([]);
      expect(parquetMetadata(new Uint8Array(readFileSync(zero.path))).numRows).toBe(0);
    }
  });
  it('列の指定・maxRows・メタデータ（行数・スキーマ・論理型・行グループ）・ファイルから行グループごとに読む', async () => {
    const m = make(`${TABLE}\npq.write_table(table,WRITE_PATH,compression='snappy',row_group_size=1000,store_schema=False)`);
    if (!m) return;
    const bytes = new Uint8Array(readFileSync(m.path));
    const meta = parquetMetadata(bytes);
    expect(meta.numRows).toBe(2500);
    expect(meta.rowGroups.map((g) => g.numRows)).toEqual([1000, 1000, 500]);
    const byName = Object.fromEntries(meta.columns.map((c) => [c.name, c]));
    expect(byName.id).toMatchObject({ physicalType: 'INT64', optional: true });
    expect(byName.s).toMatchObject({ physicalType: 'BYTE_ARRAY', logicalType: 'STRING' });
    expect(byName.ts_ms!.logicalType).toBe('TIMESTAMP');
    expect(byName.dec).toMatchObject({ logicalType: 'DECIMAL' });
    expect(byName.d32!.logicalType).toBe('DATE');
    const some = [...parquetRows(bytes, { columns: ['s', 'id'], maxRows: 5 })];
    expect(some).toHaveLength(5);
    expect(Object.keys(some[0]!)).toEqual(['s', 'id']);
    expect(normRows(some)).toEqual(m.expected.slice(0, 5).map((r) => ({ s: r.s, id: r.id })));
    expect(() => [...parquetRows(bytes, { columns: ['nope'] })]).toThrow(/列がありません/);
    // ファイルから（必要な列のバイトだけを読む）
    const fileMeta = await parquetFileMetadata(m.path);
    expect(fileMeta).toEqual(meta);
    const fromFile: Record<string, unknown>[] = [];
    for await (const r of parquetFileRows(m.path, { columns: ['id', 'cat', 'ts_us'] })) fromFile.push(r);
    expect(normRows(fromFile)).toEqual(m.expected.map((r) => ({ id: r.id, cat: r.cat, ts_us: r.ts_us })));
    expect(normRows([...parquetRows(bytes, { timestamps: 'raw', columns: ['ts_ms'], maxRows: 3 })])).toEqual(m.expected.slice(0, 3).map((r) => ({ ts_ms: r.ts_ms === null ? null : (r.ts_ms as { $ts: number }).$ts })));
    expect(readParquet(bytes, { maxRows: 7, columns: ['id'] }).rows).toHaveLength(7);
  });
  it('入れ子・リストの列は読めないと明示し、ほかの列は読める（選んだときだけエラー）', () => {
    const m = make(`
t=pa.table({'id':[1,2,3],'tags':[['a','b'],[],None],'st':[{'x':1},{'x':2},None],'name':['p','q','r']})
pq.write_table(t,WRITE_PATH,compression='snappy')`);
    if (!m) return;
    const bytes = new Uint8Array(readFileSync(m.path));
    const meta = parquetMetadata(bytes);
    expect(meta.columns.filter((c) => !c.readable).map((c) => c.name)).toEqual(['tags', 'st']);
    expect([...parquetRows(bytes)].map((r) => Object.keys(r))).toEqual([['id', 'name'], ['id', 'name'], ['id', 'name']]);
    expect(() => [...parquetRows(bytes, { columns: ['tags'] })]).toThrow(/入れ子・繰り返し/);
  });
  it('Spark・Hive 風の古い形式: INT96 のタイムスタンプ（coerce_timestamps なし・use_deprecated_int96_timestamps）', () => {
    const m = make(`
t=pa.table({'t':pa.array([datetime.datetime(2020,1,2,3,4,5,678000),None,datetime.datetime(1969,12,31,23,59,59,999000)],pa.timestamp('ns'))})
pq.write_table(t,WRITE_PATH,use_deprecated_int96_timestamps=True,compression='snappy')`);
    if (!m) return;
    expect(normRows([...parquetRows(new Uint8Array(readFileSync(m.path)))])).toEqual(m.expected);
  });
});

describe('壊れたファイル・悪意のあるファイル（例外になり、ハングやメモリの使い切りをしない）', () => {
  const good = (() => {
    const m = make("pq.write_table(pa.table({'a':list(range(500)),'s':['x%d'%i for i in range(500)]}),WRITE_PATH,compression='snappy')");
    return m ? new Uint8Array(readFileSync(m.path)) : null;
  })();
  it('マジックナンバー・小さすぎる・フッターの長さの偽装・暗号化', () => {
    expect(() => parquetMetadata(new Uint8Array(0))).toThrow(ParquetError);
    expect(() => parquetMetadata(new Uint8Array(20))).toThrow(/マジック/);
    const buf = Buffer.concat([Buffer.from('PAR1'), Buffer.alloc(10), Buffer.from([0xff, 0xff, 0xff, 0x7f]), Buffer.from('PAR1')]);
    expect(() => parquetMetadata(buf)).toThrow(/フッターの長さ/);
    expect(() => parquetMetadata(Buffer.concat([Buffer.from('PARE'), Buffer.alloc(20), Buffer.from('PARE')]))).toThrow(/暗号化/);
    expect(() => parquetMetadata(Buffer.from('not a parquet file at all'))).toThrow(ParquetError);
  });
  it('正しいファイルを 1 バイトずつ壊す・切り詰める・ランダムに書き換える（3000 通り）: 例外か正しい結果。ParquetError 以外の例外・ハング・巨大なメモリは出ない', () => {
    if (!good) return;
    let seed = 5;
    const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    const t0 = Date.now();
    let threw = 0;
    let ok = 0;
    for (let n = 0; n < 3000; n++) {
      const b = Uint8Array.from(good);
      const kind = n % 3;
      if (kind === 0) for (let k = 1 + Math.floor(r() * 3); k > 0; k--) b[Math.floor(r() * b.length)] = Math.floor(r() * 256);
      else if (kind === 1) { const cut = Math.floor(r() * b.length); b.fill(0, cut, Math.min(b.length, cut + 1 + Math.floor(r() * 40))); }
      const input = kind === 2 ? b.subarray(0, Math.floor(r() * b.length)) : b;
      try { [...parquetRows(input)]; ok++; } catch (e) {
        threw++;
        if (!(e instanceof ParquetError)) throw new Error(`ParquetError 以外の例外: ${(e as Error).name}: ${(e as Error).message}（n=${n}）`);
      }
    }
    expect(Date.now() - t0).toBeLessThan(60_000);
    expect(threw).toBeGreaterThan(300);
    expect(ok + threw).toBe(3000);
  });
  it('ファイルの先頭と末尾だけが正しく、中身が空（または別のデータ）でも ParquetError', () => {
    if (!good) return;
    const b = Uint8Array.from(good);
    b.fill(0xaa, 4, b.length - 200);
    expect(() => [...parquetRows(b)]).toThrow(ParquetError);
    writeFileSync(join(dir, 'junk.parquet'), Buffer.from(b));
  });
});
