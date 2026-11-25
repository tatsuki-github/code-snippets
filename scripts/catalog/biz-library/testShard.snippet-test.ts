import { describe, expect, it } from 'vitest';
import { durationsFromJUnit, filesForShard, mergeDurations, planShards, ShardError } from './testShard';

describe('testShard', () => {
  it('合計時間がそろうように配る（LPT）', () => {
    const h = { a: 10, b: 9, c: 8, d: 4, e: 3, f: 2 };
    const p = planShards(Object.keys(h), 2, h);
    // a→1, b→2, c→2(17), d→1(14), e→1(17), f は同点なので先の台へ
    expect(p.shards).toEqual([
      { files: ['a', 'd', 'e', 'f'], seconds: 19 },
      { files: ['b', 'c'], seconds: 17 },
    ]);
    expect(p).toMatchObject({
      estimatedWall: 19,
      ideal: 18,
      imbalance: 1.056,
      unknown: [],
    });
  });
  it('全ファイルがちょうど 1 回ずつどこかに入る', () => {
    const files = Array.from({ length: 57 }, (_, i) => `t${i}.test.ts`);
    const h = Object.fromEntries(files.map((f, i) => [f, (i * 7919) % 31]));
    const p = planShards([...files, files[0]!], 5, h);
    const all = p.shards.flatMap((s) => s.files).sort();
    expect(all).toEqual([...files].sort());
    expect(p.imbalance).toBeLessThan(4 / 3);
  });
  it('記録の無いファイルは中央値とみなす。defaultSeconds で上書き', () => {
    const h = { a: 1, b: 3, c: 100 };
    const p = planShards(['a', 'b', 'c', 'new1', 'new2'], 2, h);
    expect(p.unknown).toEqual(['new1', 'new2']);
    expect(p.shards.reduce((n, s) => n + s.seconds, 0)).toBe(1 + 3 + 100 + 3 + 3);
    const q = planShards(['x', 'y'], 2, {}, { defaultSeconds: 5 });
    expect(q.shards.map((s) => s.seconds)).toEqual([5, 5]);
  });
  it('同じ入力なら並び順に関係なく同じ分け方', () => {
    const h = { a: 5, b: 5, c: 5, d: 5 };
    expect(planShards(['d', 'c', 'b', 'a'], 3, h)).toEqual(planShards(['a', 'b', 'c', 'd'], 3, h));
  });
  it('1 つのファイルが長すぎるときは理想値をそのファイルの時間にする', () => {
    const p = planShards(['big', 's1', 's2'], 3, { big: 60, s1: 1, s2: 1 });
    expect(p).toMatchObject({ estimatedWall: 60, ideal: 60, imbalance: 1 });
  });
  it('台数より少ないファイル・空の台', () => {
    const p = planShards(['a'], 3, { a: 2 });
    expect(p.shards.map((s) => s.files)).toEqual([['a'], [], []]);
    expect(filesForShard(['a'], 2, 3, { a: 2 })).toEqual([]);
  });
  it('不正な台数・番号', () => {
    expect(() => planShards(['a'], 0)).toThrow(ShardError);
    expect(() => filesForShard(['a'], 0, 2)).toThrow(/1〜2/);
    expect(() => filesForShard(['a'], 3, 2)).toThrow(ShardError);
  });
  it('JUnit XML からファイルごとの時間を足し上げる', () => {
    const xml = `<?xml version="1.0"?><testsuites><testsuite name="x">
      <testcase classname="tests/a.test.ts" name="1" time="0.5" file="tests/a.test.ts"/>
      <testcase classname="tests/a.test.ts" name="2" time="1.25" file="./tests/a.test.ts"></testcase>
      <testcase classname="tests.b" name="3" time="2"/>
      <testcase classname="x" name="4" time="abc" file="tests/c &amp; d.test.ts"/>
    </testsuite></testsuites>`;
    expect(durationsFromJUnit(xml)).toEqual({
      'tests/a.test.ts': 1.75,
      'tests.b': 2,
    });
    expect(durationsFromJUnit(xml, { useClassname: false })).toEqual({
      'tests/a.test.ts': 1.75,
    });
  });
  it('mergeDurations は重み付き平均。消えたファイルは落とす', () => {
    expect(mergeDurations({ a: 10, gone: 3 }, { a: 20, b: 5 })).toEqual({
      a: 15,
      b: 5,
    });
    expect(mergeDurations({ a: 10 }, { a: 20 }, 0.25)).toEqual({ a: 12.5 });
  });
});
