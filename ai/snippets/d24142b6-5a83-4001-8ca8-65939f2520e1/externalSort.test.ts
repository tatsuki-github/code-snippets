import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { compareKeys, externalSort } from './externalSort';

const dir = mkdtempSync(join(tmpdir(), 'extsort-test-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const lines = (p: string) => readFileSync(p, 'utf8').split('\n').filter(Boolean);

describe('externalSort', () => {
  it('メモリの上限より大きな入力を、メモリ上のソートと同じ結果に並べ替える（安定）', async () => {
    let seed = 3;
    const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    const rows = Array.from({ length: 5000 }, (_, i) => JSON.stringify({ k: Math.floor(r() * 300), i, name: `名前${i}` }));
    const input = join(dir, 'in.ndjson');
    const output = join(dir, 'out.ndjson');
    writeFileSync(input, rows.join('\n') + '\n');
    const tmpBase = mkdtempSync(join(dir, 'tmp-'));
    const res = await externalSort<{ k: number; i: number }>(input, output, { parse: JSON.parse, key: (o) => o.k, maxRecordsInMemory: 333, tmpDir: tmpBase });
    expect(res).toEqual({ records: 5000, written: 5000, runs: 16 });
    const expected = [...rows].map((l) => JSON.parse(l)).sort((a, b) => a.k - b.k || a.i - b.i).map((o) => JSON.stringify(o));
    expect(lines(output)).toEqual(expected);
    expect(readdirSync(tmpBase)).toEqual([]); // 一時ファイルは消える
  });

  it('降順・複合キー・重複の除去・見出し行・空行', async () => {
    const input = join(dir, 'c.csv');
    writeFileSync(input, 'dept,name,age\n営業,b,30\n開発,a,25\n\n営業,a,41\n営業,b,30\n開発,a,20\n');
    const out = join(dir, 'c.out.csv');
    const cols = (l: string) => l.split(',');
    await externalSort(input, out, { header: true, maxRecordsInMemory: 2, key: (l) => [cols(l)[0]!, cols(l)[1]!] });
    expect(lines(out)).toEqual(['dept,name,age', '営業,a,41', '営業,b,30', '営業,b,30', '開発,a,25', '開発,a,20']);
    const r = await externalSort(input, out, { header: true, unique: true, maxRecordsInMemory: 2, key: (l) => [cols(l)[0]!, cols(l)[1]!] });
    expect(r.written).toBe(3);
    expect(lines(out)).toEqual(['dept,name,age', '営業,a,41', '営業,b,30', '開発,a,25']); // 重複は最初の行を残す
    await externalSort(input, out, { header: true, descending: true, key: (l) => Number(cols(l)[2]) });
    expect(lines(out).slice(1).map((l) => cols(l)[2])).toEqual(['41', '30', '30', '25', '20']);
  });

  it('空のファイル・キー関数の例外でも一時ファイルを残さない', async () => {
    const empty = join(dir, 'empty.txt');
    writeFileSync(empty, '');
    expect(await externalSort(empty, join(dir, 'e.out'), { key: (l) => l })).toEqual({ records: 0, written: 0, runs: 0 });
    const tmpBase = mkdtempSync(join(dir, 'tmp2-'));
    const bad = join(dir, 'bad.ndjson');
    writeFileSync(bad, '{"a":1}\nnot json\n');
    await expect(externalSort(bad, join(dir, 'b.out'), { parse: JSON.parse, key: (o: { a: number }) => o.a, tmpDir: tmpBase })).rejects.toThrow(SyntaxError);
    expect(readdirSync(tmpBase)).toEqual([]);
  });

  it('compareKeys: 配列は辞書順、数値は文字列より前', () => {
    expect(compareKeys([1, 'b'], [1, 'a'])).toBeGreaterThan(0);
    expect(compareKeys([1], [1, 'a'])).toBeLessThan(0);
    expect(compareKeys(10, 9)).toBeGreaterThan(0);
    expect(compareKeys(5, 'a')).toBeLessThan(0);
    expect(compareKeys('あ', 'a')).toBeGreaterThan(0);
  });
});
