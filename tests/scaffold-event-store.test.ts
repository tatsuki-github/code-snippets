import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { ConcurrencyError, EVENT_STORE_SQL, eventStore, type StoredEvent } from '../scripts/catalog/scaffold-library/eventStore';

const mk = (o: { snapshotEvery?: number } = {}) => {
  const db = new DatabaseSync(':memory:');
  db.exec(EVENT_STORE_SQL);
  let t = 1_700_000_000_000;
  return { db, store: eventStore(db, { now: () => new Date((t += 1000)), ...o }) };
};
type S = { n: number; log: string[] };
const reduce = (s: S, e: StoredEvent): S => ({ n: s.n + ((e.data as { by?: number })?.by ?? 0), log: [...s.log, e.type] });
const init = (): S => ({ n: 0, log: [] });
const inc = (by = 1) => ({ type: 'Incremented', data: { by } });

describe('append / read', () => {
  it('版は 1 から欠番なく増え、全体の順序 seq も増える。読み出しは版の順', () => {
    const { store } = mk();
    expect(store.append('a', 0, [inc(), inc()])).toMatchObject({ version: 2, replayed: false });
    expect(store.append('b', 0, [inc()]).seqs).toEqual([3]);
    expect(store.append('a', 2, [inc()]).version).toBe(3);
    expect(store.read('a').map((e) => e.version)).toEqual([1, 2, 3]);
    expect(store.read('a', 3)).toHaveLength(1);
    expect(store.read('none')).toEqual([]);
    expect(store.readAll(0).map((e) => e.seq)).toEqual([1, 2, 3, 4]);
    expect(store.readAll(2, 1)).toHaveLength(1);
    expect(store.read('a')[0]).toMatchObject({ streamId: 'a', type: 'Incremented', data: { by: 1 }, meta: {} });
  });
  it('楽観的同時実行: 古い版・新規なのに既存のストリームは ConcurrencyError で何も追記されない。any は検査しない', () => {
    const { store } = mk();
    store.append('a', 0, [inc()]);
    expect(() => store.append('a', 0, [inc()])).toThrow(ConcurrencyError);
    expect(() => store.append('a', 5, [inc()])).toThrow(ConcurrencyError);
    try { store.append('a', 0, [inc()]); } catch (e) { expect(e).toMatchObject({ streamId: 'a', expected: 0, actual: 1 }); }
    expect(store.version('a')).toBe(1);
    expect(store.append('a', 'any', [inc()]).version).toBe(2);
  });
  it('複数イベントの追記は全か無か(途中で不正なら 1 件も入らない)', () => {
    const { store } = mk();
    expect(() => store.append('a', 0, [inc(), { type: 'bad type!', data: {} }])).toThrow(RangeError);
    expect(store.version('a')).toBe(0);
    for (const bad of [[], Array.from({ length: 101 }, () => inc())]) expect(() => store.append('a', 0, bad)).toThrow(RangeError);
    expect(() => store.append('', 0, [inc()])).toThrow(RangeError);
    expect(() => store.append('x'.repeat(201), 0, [inc()])).toThrow(RangeError);
  });
  it('冪等キー: 同じキーの再実行は追記せず前回の結果を返す。キーはストリームごと。複数イベントでも全体が 1 組', () => {
    const { store } = mk();
    const first = store.append('a', 0, [inc(), inc()], { idempotencyKey: 'k1' });
    const again = store.append('a', 0, [inc(), inc()], { idempotencyKey: 'k1' }); // 版が古くても、前回の結果を返す
    expect(again).toEqual({ version: 2, seqs: first.seqs, replayed: true });
    expect(store.version('a')).toBe(2);
    expect(store.append('b', 0, [inc()], { idempotencyKey: 'k1' }).replayed).toBe(false);
    expect(store.append('a', 2, [inc()], { idempotencyKey: 'k2' }).replayed).toBe(false);
  });
  it('イベントは更新も削除もできない(DB のトリガー)。data は JSON のみ', () => {
    const { db, store } = mk();
    store.append('a', 0, [inc()]);
    expect(() => db.exec("UPDATE events SET data = '{}'")).toThrow(/append-only/);
    expect(() => db.exec('DELETE FROM events')).toThrow(/append-only/);
    expect(store.append('a', 1, [{ type: 'WithNull', data: undefined }]).version).toBe(2);
    expect(store.read('a')[1]!.data).toBeNull();
  });
  it('同時実行(同じ版を読んだ 2 つの処理)のうち、追記できるのは 1 つだけ', () => {
    const { store } = mk();
    store.append('a', 0, [inc()]);
    const v = store.version('a');
    const results = [1, 2, 3].map((i) => { try { return store.append('a', v, [inc(i)]).version; } catch (e) { return e instanceof ConcurrencyError ? 'conflict' : 'other'; } });
    expect(results).toEqual([2, 'conflict', 'conflict']);
  });
});

describe('load とスナップショット', () => {
  it('イベントを順に適用して状態を作る。スナップショットがあっても結果は同じ', () => {
    const plain = mk(), snap = mk({ snapshotEvery: 3 });
    for (const s of [plain, snap]) for (let i = 1; i <= 10; i++) s.store.append('a', i - 1, [inc(i)]);
    const a = plain.store.load('a', reduce, init()), b = snap.store.load('a', reduce, init());
    expect(a).toEqual(b);
    expect(a.state.n).toBe(55);
    expect(a.version).toBe(10);
    expect((snap.db.prepare('SELECT version FROM snapshots').get() as { version: number }).version).toBe(10);
    snap.store.append('a', 10, [inc(100)]);
    expect(snap.store.load('a', reduce, init())).toEqual({ state: { n: 155, log: [...a.state.log, 'Incremented'] }, version: 11 }); // 続きだけを適用
  });
  it('存在しないストリームは初期状態・版 0', () => {
    expect(mk().store.load('none', reduce, init())).toEqual({ state: init(), version: 0 });
  });
});

describe('project(プロジェクション)', () => {
  const setup = () => {
    const m = mk();
    m.db.exec('CREATE TABLE totals (stream TEXT PRIMARY KEY, n INTEGER NOT NULL)');
    const handler = (e: StoredEvent) => void m.db.prepare('INSERT INTO totals (stream, n) VALUES (?, ?) ON CONFLICT (stream) DO UPDATE SET n = n + excluded.n').run(e.streamId, (e.data as { by: number }).by);
    const totals = () => Object.fromEntries((m.db.prepare('SELECT stream, n FROM totals').all() as { stream: string; n: number }[]).map((r) => [r.stream, r.n]));
    return { ...m, handler, totals };
  };
  it('新しいイベントだけを反映し、何度呼んでも二重に反映しない', () => {
    const { store, handler, totals } = setup();
    store.append('a', 0, [inc(1), inc(2)]); store.append('b', 0, [inc(10)]);
    expect(store.project('t', handler)).toBe(3);
    expect(totals()).toEqual({ a: 3, b: 10 });
    expect(store.project('t', handler)).toBe(0);
    store.append('a', 2, [inc(4)]);
    expect(store.project('t', handler)).toBe(1);
    expect(totals()).toEqual({ a: 7, b: 10 });
  });
  it('バッチをまたいでも順序どおり。handler が失敗したらその回の分は表もチェックポイントも戻り、再実行で続きから', () => {
    const { store, handler, totals } = setup();
    for (let i = 0; i < 7; i++) store.append(`s${i}`, 0, [inc(1)]);
    let boom = true;
    const flaky = (e: StoredEvent) => { if (e.seq === 6 && boom) throw new Error('障害'); handler(e); };
    expect(() => store.project('t', flaky, { batch: 3 })).toThrow('障害');
    expect(Object.keys(totals())).toHaveLength(3); // 最初のバッチ(1〜3)は確定、失敗したバッチ(4〜6)は戻っている
    boom = false;
    expect(store.project('t', flaky, { batch: 3 })).toBe(4);
    expect(Object.values(totals())).toEqual([1, 1, 1, 1, 1, 1, 1]);
  });
  it('再構築: reset で表を作り直しても、増分で作った結果と同じ', () => {
    const { store, db, handler, totals } = setup();
    for (let i = 0; i < 5; i++) store.append('a', i, [inc(i + 1)]);
    store.project('t', handler);
    const before = totals();
    store.project('t', handler, { reset: () => void db.exec('DELETE FROM totals') });
    expect(totals()).toEqual(before);
  });
  it('プロジェクション名の検証。名前ごとに独立したチェックポイント', () => {
    const { store, handler } = setup();
    store.append('a', 0, [inc()]);
    expect(() => store.project('Bad Name', handler)).toThrow(RangeError);
    expect(store.project('one', () => undefined)).toBe(1);
    expect(store.project('two', () => undefined)).toBe(1);
  });
});
