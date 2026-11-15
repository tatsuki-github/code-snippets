import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { dedupeRows, groupBy, inferSchema, joinRows, pivot, sortRows, unpivot, type Row } from './tableOps';

const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const pick = <T,>(r: () => number, xs: T[]): T => xs[Math.floor(r() * xs.length)]!;
const canon = (rows: Row[]) => rows.map((r) => JSON.stringify(Object.keys(r).sort().map((k) => [k, r[k] ?? null]))).sort();
const sqlite = () => new DatabaseSync(':memory:');
const load = (db: DatabaseSync, name: string, cols: string[], rows: Row[]) => {
  db.exec(`CREATE TABLE ${name} (${cols.join(', ')})`); // 型を宣言しない（SQLite は値の型で比べる）
  const ins = db.prepare(`INSERT INTO ${name} VALUES (${cols.map(() => '?').join(',')})`);
  for (const r of rows) ins.run(...cols.map((c) => (r[c] === undefined ? null : (r[c] as never))));
};

describe('joinRows（SQLite の結果と一致）', () => {
  const keyVals = [1, 2, 3, '1', '2', 'a', null, 1.5, 0];
  for (const how of ['inner', 'left', 'right', 'full'] as const) {
    it(`${how}: ランダムな表 300 組（重複キー・null・数と文字列の混在）`, () => {
      const r = rng(how.length * 7);
      for (let n = 0; n < 300; n++) {
        const left = Array.from({ length: Math.floor(r() * 8) }, (_, i) => ({ k: pick(r, keyVals), a: `l${i}` }));
        const right = Array.from({ length: Math.floor(r() * 8) }, (_, i) => ({ k: pick(r, keyVals), b: `r${i}` }));
        const db = sqlite();
        load(db, 'l', ['k', 'a'], left);
        load(db, 'r', ['k', 'b'], right);
        const kind = how === 'inner' ? 'JOIN' : `${how.toUpperCase()} JOIN`;
        const expected = db.prepare(`SELECT COALESCE(l.k, r.k) AS k, l.a AS a, r.b AS b FROM l ${kind} r ON l.k = r.k`).all() as Row[];
        const got = joinRows(left, right, { on: 'k', how, leftColumns: ['k', 'a'], rightColumns: ['k', 'b'] }); // 空の表でも列がそろうように列を渡す
        expect(canon(got), JSON.stringify({ left, right })).toEqual(canon(expected));
        db.close();
      }
    });
  }
  it('複数キー・名前の違うキー・列名の衝突（suffix）・多対多', () => {
    const db = sqlite();
    const L = [{ a: 1, b: 'x', v: 'L1' }, { a: 1, b: 'x', v: 'L2' }, { a: 2, b: 'y', v: 'L3' }];
    const R = [{ a: 1, b: 'x', v: 'R1' }, { a: 1, b: 'x', v: 'R2' }, { a: 2, b: 'z', v: 'R3' }];
    load(db, 'l', ['a', 'b', 'v'], L);
    load(db, 'r', ['a', 'b', 'v'], R);
    const exp = db.prepare('SELECT l.a AS a, l.b AS b, l.v AS v, r.v AS v_right FROM l JOIN r ON l.a = r.a AND l.b = r.b').all() as Row[];
    const got = joinRows(L, R, { on: ['a', 'b'] });
    expect(got).toHaveLength(4); // 2 × 2
    expect(canon(got)).toEqual(canon(exp));
    const named = joinRows([{ uid: 1, n: 'a' }], [{ id: 1, n: 'b' }], { on: [{ left: 'uid', right: 'id' }], suffix: '_r' });
    expect(named).toEqual([{ uid: 1, n: 'a', id: 1, n_r: 'b' }]);
    expect(() => joinRows([], [], { on: [] })).toThrow();
    expect(joinRows([], [{ k: 1 }], { on: 'k', how: 'full' })).toEqual([{ k: 1 }]);
    expect(joinRows([{ k: 1 }], [], { on: 'k', how: 'left' })).toEqual([{ k: 1 }]);
  });
  it('列がそろっていない行（キーがない・undefined）は一致しない', () => {
    expect(joinRows([{ a: 1 }, {}], [{ k: 1 }, {}], { on: [{ left: 'k', right: 'k' }] })).toEqual([]);
  });
});

describe('groupBy（SQLite の GROUP BY と一致）', () => {
  it('ランダムな表 300 組: count / count(col) / sum / avg / min / max / countDistinct・null のグループ', () => {
    const r = rng(5);
    for (let n = 0; n < 300; n++) {
      const rows = Array.from({ length: Math.floor(r() * 12) }, () => ({ g: pick(r, ['a', 'b', 1, 2, null]), h: pick(r, ['x', 'y']), v: pick(r, [1, 2, 3, 2.5, -4, null, 0]) }));
      const db = sqlite();
      load(db, 't', ['g', 'h', 'v'], rows);
      const exp = db.prepare('SELECT g, h, COUNT(*) c, COUNT(v) cv, SUM(v) s, AVG(v) a, MIN(v) mn, MAX(v) mx, COUNT(DISTINCT v) d FROM t GROUP BY g, h').all() as Row[];
      const got = groupBy(rows, ['g', 'h'], { c: { op: 'count' }, cv: { op: 'count', col: 'v' }, s: { op: 'sum', col: 'v' }, a: { op: 'avg', col: 'v' }, mn: { op: 'min', col: 'v' }, mx: { op: 'max', col: 'v' }, d: { op: 'countDistinct', col: 'v' } });
      const norm = (xs: Row[]) => xs.map((x) => JSON.stringify(Object.entries(x).sort().map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * 1e9) / 1e9 : v ?? null]))).sort();
      expect(norm(got), JSON.stringify(rows)).toEqual(norm(exp));
      db.close();
    }
  });
  it('GROUP BY なしは空でも 1 行。初出順。first / last / collect。数値以外は sum に入らない', () => {
    expect(groupBy([], [], { c: { op: 'count' }, s: { op: 'sum', col: 'v' } })).toEqual([{ c: 0, s: null }]);
    expect(groupBy([], ['g'], { c: { op: 'count' } })).toEqual([]);
    const rows = [{ g: 'b', v: 1 }, { g: 'a', v: 'x' }, { g: 'b', v: 3 }, { g: 'a', v: 4 }];
    const out = groupBy(rows, ['g'], { f: { op: 'first', col: 'v' }, l: { op: 'last', col: 'v' }, all: { op: 'collect', col: 'v' }, s: { op: 'sum', col: 'v' } });
    expect(out).toEqual([{ g: 'b', f: 1, l: 3, all: [1, 3], s: 4 }, { g: 'a', f: 'x', l: 4, all: ['x', 4], s: 4 }]);
  });
});

describe('pivot / unpivot', () => {
  it('SQL の条件つき集計と一致。空のセルは fill。unpivot で戻せる', () => {
    const r = rng(9);
    for (let n = 0; n < 100; n++) {
      const rows = Array.from({ length: Math.floor(r() * 15) }, () => ({ region: pick(r, ['東', '西', '南']), month: pick(r, ['1月', '2月', '3月']), sales: pick(r, [10, 20, 5, 7]) }));
      const db = sqlite();
      load(db, 't', ['region', 'month', 'sales'], rows);
      const months = [...new Set(rows.map((x) => x.month))];
      if (!months.length) continue;
      const sql = `SELECT region, ${months.map((m) => `SUM(CASE WHEN month = '${m}' THEN sales END) AS "${m}"`).join(', ')} FROM t GROUP BY region`;
      const exp = db.prepare(sql).all() as Row[];
      const got = pivot(rows, { index: ['region'], columns: 'month', values: 'sales', agg: 'sum' });
      expect(canon(got)).toEqual(canon(exp));
      db.close();
    }
    const rows = [{ k: 'a', c: 'x', v: 1 }, { k: 'a', c: 'y', v: 2 }, { k: 'b', c: 'x', v: 3 }];
    const p = pivot(rows, { index: ['k'], columns: 'c', values: 'v', fill: 0 });
    expect(p).toEqual([{ k: 'a', x: 1, y: 2 }, { k: 'b', x: 3, y: 0 }]);
    expect(unpivot(p, { id: ['k'], columns: ['x', 'y'] })).toEqual([{ k: 'a', variable: 'x', value: 1 }, { k: 'a', variable: 'y', value: 2 }, { k: 'b', variable: 'x', value: 3 }, { k: 'b', variable: 'y', value: 0 }]);
    expect(pivot(rows, { index: ['k'], columns: 'c', values: 'v', agg: 'count' })[0]).toEqual({ k: 'a', x: 1, y: 1 });
    expect(pivot(rows, { index: ['k'], columns: 'c', values: 'v', sortColumns: true }).map((x) => Object.keys(x))[0]).toEqual(['k', 'x', 'y']);
    expect(() => pivot([{ k: 'x', c: 'k', v: 1 }], { index: ['k'], columns: 'c', values: 'v' })).toThrow(/重なって/);
  });
});

describe('dedupeRows と sortRows', () => {
  it('重複除去: 全列・指定列・keep last（キーの順序・型の違い・null）', () => {
    const rows = [{ a: 1, b: 2 }, { b: 2, a: 1 }, { a: '1', b: 2 }, { a: 1, b: 3 }, { a: null, b: 1 }, { a: null, b: 2 }];
    expect(dedupeRows(rows)).toHaveLength(5); // キーの順序は無関係・1 と '1' は別
    expect(dedupeRows(rows, { by: ['a'] }).map((x) => x.a)).toEqual([1, '1', null]);
    expect(dedupeRows(rows, { by: ['a'], keep: 'last' }).map((x) => x.b)).toEqual([2, 3, 2]); // 残した行の位置の順
    expect(dedupeRows([{ x: { p: 1, q: [1] } }, { x: { q: [1], p: 1 } }])).toHaveLength(1);
    expect(dedupeRows([])).toEqual([]);
  });
  it('並べ替え: SQLite の ORDER BY と同じ順（数値・null は最後・安定）', () => {
    const r = rng(3);
    for (let n = 0; n < 200; n++) {
      const rows = Array.from({ length: Math.floor(r() * 12) }, (_, i) => ({ id: i, g: pick(r, ['b', 'a', 'c']), v: pick(r, [3, 1, 2, null, 2.5, -1]) }));
      const db = sqlite();
      load(db, 't', ['id', 'g', 'v'], rows);
      const exp = (db.prepare('SELECT id FROM t ORDER BY g ASC, v IS NULL, v DESC, id').all() as { id: number }[]).map((x) => x.id);
      expect(sortRows(rows, ['g', { key: 'v', dir: 'desc' }]).map((x) => x.id)).toEqual(exp);
      db.close();
    }
    const mixed = [{ v: 'b' }, { v: 2 }, { v: true }, { v: 'a' }, { v: 1 }, { v: null }, {}];
    expect(sortRows(mixed, ['v']).map((x) => x.v ?? null)).toEqual([1, 2, 'a', 'b', true, null, null]);
    expect(sortRows([{ v: 1 }, { v: null }], [{ key: 'v', nulls: 'first' }]).map((x) => x.v)).toEqual([null, 1]);
    const input = [{ v: 2 }, { v: 1 }];
    sortRows(input, ['v']);
    expect(input).toEqual([{ v: 2 }, { v: 1 }]); // 元の配列は変えない
  });
});

describe('inferSchema', () => {
  it('整数・小数・真偽・日付・日時・文字列・空。先頭 0 の郵便番号・電話番号と、桁あふれの ID は文字列', () => {
    const rows = [
      { i: '1', f: '1.5', b: 'true', d: '2026-01-31', t: '2026-01-31T10:20:30Z', zip: '0123456', id: '12345678901234567890', mix: '1', e: '' },
      { i: '-20', f: '2', b: 'False', d: '2026/02/28', t: '2026-02-01 00:00', zip: '1000001', id: '1', mix: 'abc', e: 'NA' },
      { i: '0', f: '.5', b: 'TRUE', d: '2024-02-29', t: '2026-12-31T23:59:59.123+09:00', zip: '9999999', id: '2', mix: '2', e: null },
    ];
    const p = Object.fromEntries(inferSchema(rows).map((c) => [c.name, c]));
    expect(Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v.type]))).toEqual({ i: 'integer', f: 'number', b: 'boolean', d: 'date', t: 'datetime', zip: 'string', id: 'string', mix: 'string', e: 'empty' });
    expect(p.zip!.kinds).toEqual({ string: 1, integer: 2 }); // 0123456 は数として扱わない
    expect(p.i).toMatchObject({ min: -20, max: 1, nullable: false, distinct: 3 });
    expect(p.e).toMatchObject({ nullable: true, empty: 3 });
    expect(p.mix!.kinds).toEqual({ integer: 2, string: 1 });
  });
  it('存在しない日付・時刻は日付にしない。数値型の値（JS の number）もそのまま扱う。指数表記・Infinity', () => {
    const t = (v: unknown) => inferSchema([{ x: v }])[0]!.type;
    expect([t('2026-02-30'), t('2026-13-01'), t('2023-02-29'), t('2026-01-01T25:00'), t('2026-01-01T10:61')]).toEqual(['string', 'string', 'string', 'string', 'string']);
    expect([t('1e3'), t('1.5E-3'), t('1e999'), t('Infinity'), t('NaN'), t('0x10'), t('1,000'), t(' 5 ')]).toEqual(['number', 'number', 'string', 'string', 'empty', 'string', 'string', 'integer']);
    expect([t(5), t(5.5), t(true), t(null), t(undefined)]).toEqual(['integer', 'number', 'boolean', 'empty', 'empty']);
    expect(inferSchema([])).toEqual([]);
  });
});
