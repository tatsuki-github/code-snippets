import { describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { openSqlite, processOnce, transaction, withActor } from '../scripts/catalog/scaffold-library/sqliteDb';
import { sqliteRepository } from '../scripts/catalog/scaffold-library/sqliteRepository';
import { availableSlots, fromJst, jstDateOf, jstTimeOf, jstWeekday } from '../scripts/catalog/scaffold-library/bookingSlots';
import { HttpError } from '../scripts/catalog/scaffold-library/httpApp';

describe('sqliteDb', () => {
  const mk = () => { const db = openSqlite(':memory:'); db.exec('CREATE TABLE t (id INTEGER PRIMARY KEY, n INTEGER); CREATE TABLE webhook_events (source TEXT, event_id TEXT, received_at TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (source, event_id)); CREATE TABLE app_context (id INTEGER PRIMARY KEY, actor TEXT); INSERT INTO app_context VALUES (1, NULL)'); return db; };
  it('例外ならロールバックする', () => {
    const db = mk();
    expect(() => transaction(db, () => { db.exec('INSERT INTO t (n) VALUES (1)'); throw new Error('x'); })).toThrow('x');
    expect(db.prepare('SELECT count(*) AS n FROM t').get()).toEqual({ n: 0 });
  });
  it('processOnce: 2 回目は実行されず、失敗時は記録も戻って再処理できる', () => {
    const db = mk();
    let runs = 0;
    expect(processOnce(db, 's', 'e1', () => ++runs)).toEqual({ first: true, value: 1 });
    expect(processOnce(db, 's', 'e1', () => ++runs)).toEqual({ first: false });
    expect(() => processOnce(db, 's', 'e2', () => { throw new Error('boom'); })).toThrow('boom');
    expect(processOnce(db, 's', 'e2', () => 'ok')).toEqual({ first: true, value: 'ok' });
    expect(() => processOnce(db, 's', 'e', () => 1, 'x; DROP TABLE t')).toThrow(RangeError);
  });
  it('withActor は実行後に操作者を戻す', () => {
    const db = mk();
    expect(withActor(db, 'u1', () => (db.prepare('SELECT actor FROM app_context').get() as { actor: string }).actor)).toBe('u1');
    expect(db.prepare('SELECT actor FROM app_context').get()).toEqual({ actor: null });
  });
});

describe('sqliteRepository', () => {
  type P = { id: string; version: number; name: string; tags: string[] };
  const mk = () => {
    const db = new DatabaseSync(':memory:');
    db.exec('PRAGMA foreign_keys = ON; CREATE TABLE p (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, tags TEXT NOT NULL DEFAULT \'[]\', version INTEGER NOT NULL DEFAULT 1); CREATE TABLE c (pid INTEGER REFERENCES p(id))');
    const repo = sqliteRepository<P>(db, { table: 'p', columns: { name: 'name', tags: 'tags' }, decode: (k, v) => (k === 'tags' ? JSON.parse(v as string) : v), encode: (k, v) => (k === 'tags' ? JSON.stringify(v) : (v as string)), searchColumns: ['name'], messages: { unique: '重複' } });
    return { db, repo };
  };
  it('作成・更新（楽観ロック）・一覧・削除', async () => {
    const { repo } = mk();
    const a = await repo.create({ name: 'A', tags: ['x'] });
    expect(a).toMatchObject({ id: '1', version: 1, tags: ['x'] });
    expect(await repo.update('1', { name: 'A2' }, 1)).toMatchObject({ version: 2, name: 'A2', tags: ['x'] });
    expect(await repo.update('1', { name: 'A3' }, 1)).toBe('conflict');
    expect(await repo.update('99', { name: 'Z' }, 1)).toBeNull();
    await repo.create({ name: 'B', tags: [] });
    expect((await repo.list({ limit: 1, offset: 0, sort: { field: 'name', desc: true }, filter: {} })).items[0]!.name).toBe('B');
    expect(await repo.delete('1')).toBe(true);
    expect(await repo.delete('1')).toBe(false);
  });
  it('一意制約・外部キー違反は 409、q の % は無効化、未宣言のフィルターは無視', async () => {
    const { db, repo } = mk();
    await repo.create({ name: 'A%', tags: [] });
    await expect(repo.create({ name: 'A%', tags: [] })).rejects.toMatchObject({ status: 409, message: '重複' });
    db.exec('INSERT INTO c VALUES (1)');
    await expect(repo.delete('1')).rejects.toBeInstanceOf(HttpError);
    await repo.create({ name: 'Bz', tags: [] });
    expect((await repo.list({ limit: 10, offset: 0, sort: null, filter: { q: '%' } })).total).toBe(1);
    expect((await repo.list({ limit: 10, offset: 0, sort: null, filter: { evil: "1' OR '1'='1" } })).total).toBe(2);
  });
  it('不正な識別子を拒否する', () => {
    expect(() => sqliteRepository(new DatabaseSync(':memory:'), { table: 'p; DROP', columns: {} })).toThrow(RangeError);
  });
});

describe('bookingSlots', () => {
  const rule = { openTime: '09:00', closeTime: '18:00', slotMinutes: 30, capacity: 1, minLeadMinutes: 60 };
  const now = new Date('2030-03-01T00:00:00Z');
  it('JST 変換', () => {
    expect(jstDateOf(new Date('2030-03-03T15:30:00Z'))).toBe('2030-03-04');
    expect(jstTimeOf(new Date('2030-03-03T15:30:00Z'))).toBe('00:30');
    expect(jstWeekday('2030-03-04')).toBe(1);
    expect(fromJst('2030-03-04', '09:00').toISOString()).toBe('2030-03-04T00:00:00.000Z');
    expect(() => fromJst('2030-02-30', '09:00')).toThrow();
    expect(() => fromJst('2030-03-04', '25:00')).toThrow();
  });
  it('閉店ぎりぎりまで、所要時間が収まる枠のみ', () => {
    const s = availableSlots('2030-03-04', rule, 60, 0, [], now).map((x) => x.time);
    expect(s[0]).toBe('09:00');
    expect(s.at(-1)).toBe('17:00');
  });
  it('同時対応数 2 なら 1 件目では枠が残り、2 件で埋まる', () => {
    const b = (h: string, e: string) => ({ start: fromJst('2030-03-04', h), end: fromJst('2030-03-04', e) });
    const r2 = { ...rule, capacity: 2 };
    expect(availableSlots('2030-03-04', r2, 60, 0, [b('10:00', '11:00')], now).find((x) => x.time === '10:00')?.remaining).toBe(1);
    expect(availableSlots('2030-03-04', r2, 60, 0, [b('10:00', '11:00'), b('10:00', '11:00')], now).some((x) => x.time === '10:00')).toBe(false);
  });
  it('受付締切と先日付の上限', () => {
    const t = new Date('2030-03-04T00:30:00Z'); // 09:30 JST
    expect(availableSlots('2030-03-04', rule, 60, 0, [], t)[0]!.time).toBe('10:30'); // 10:30 以降
    expect(availableSlots('2030-06-04', rule, 60, 0, [], now)).toEqual([]); // 60 日より先
  });
  it('不正な規則を拒否', () => {
    expect(() => availableSlots('2030-03-04', { ...rule, slotMinutes: 0 }, 60, 0, [], now)).toThrow(RangeError);
  });
});
