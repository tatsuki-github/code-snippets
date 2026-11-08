import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { IDEMPOTENCY_SQL, IdempotencyConflictError, sqliteIdempotency } from '../scripts/catalog/scaffold-library/sqliteIdempotency';
import { transaction } from '../scripts/catalog/scaffold-library/sqliteDb';

const mk = (now = () => 1_000_000) => {
  const db = new DatabaseSync(':memory:');
  db.exec(IDEMPOTENCY_SQL);
  db.exec('CREATE TABLE t (n INTEGER)');
  return { db, idem: sqliteIdempotency(db, { now, ttlMs: 1000 }), count: () => (db.prepare('SELECT COUNT(*) AS c FROM t').get() as { c: number }).c };
};

describe('transaction の入れ子(SAVEPOINT)', () => {
  it('内側の失敗は内側だけ取り消し、外側は続行できる。外側が失敗すれば全体が取り消される', () => {
    const { db, count } = mk();
    transaction(db, () => {
      db.exec('INSERT INTO t VALUES (1)');
      expect(() => transaction(db, () => { db.exec('INSERT INTO t VALUES (2)'); throw new Error('inner'); })).toThrow('inner');
      db.exec('INSERT INTO t VALUES (3)');
    });
    expect((db.prepare('SELECT n FROM t ORDER BY n').all() as { n: number }[]).map((r) => r.n)).toEqual([1, 3]);
    expect(() => transaction(db, () => { transaction(db, () => db.exec('INSERT INTO t VALUES (9)')); throw new Error('outer'); })).toThrow('outer');
    expect(count()).toBe(2); // 内側が成功していても外側が失敗したら戻る
  });
  it('3 段の入れ子と、失敗の後に新しいトランザクションを始められること', () => {
    const { db, count } = mk();
    transaction(db, () => transaction(db, () => transaction(db, () => db.exec('INSERT INTO t VALUES (1)'))));
    expect(() => transaction(db, () => transaction(db, () => { db.exec('INSERT INTO t VALUES (2)'); throw new Error('x'); }))).toThrow('x');
    transaction(db, () => db.exec('INSERT INTO t VALUES (3)'));
    expect(count()).toBe(2);
    expect(db.isTransaction).toBe(false);
  });
});

describe('sqliteIdempotency', () => {
  it('同じキーと内容なら保存済みの結果を返し、処理は 1 回だけ', () => {
    const { idem, count, db } = mk();
    let calls = 0;
    const run = () => idem.run('u1', 'k1', 'body-a', () => (calls++, db.exec('INSERT INTO t VALUES (1)'), { id: 42 }));
    expect(run()).toEqual({ value: { id: 42 }, replayed: false });
    expect(run()).toEqual({ value: { id: 42 }, replayed: true });
    expect(calls).toBe(1);
    expect(count()).toBe(1);
  });
  it('内容が違えば拒否、利用者(scope)が違えば別のキー', () => {
    const { idem } = mk();
    idem.run('u1', 'k1', 'a', () => 1);
    expect(() => idem.run('u1', 'k1', 'b', () => 2)).toThrow(IdempotencyConflictError);
    expect(idem.run('u2', 'k1', 'b', () => 3)).toEqual({ value: 3, replayed: false });
    expect(idem.run('u2', 'k1', 'b', () => 4)).toEqual({ value: 3, replayed: true });
  });
  it('処理が失敗したらキーも記録されない(同じキーで再試行できる)。処理中の変更も戻る', () => {
    const { idem, count, db } = mk();
    expect(() => idem.run('u1', 'k1', 'a', () => { db.exec('INSERT INTO t VALUES (1)'); throw new Error('失敗'); })).toThrow('失敗');
    expect(count()).toBe(0);
    expect(idem.run('u1', 'k1', 'a', () => 'ok')).toEqual({ value: 'ok', replayed: false });
  });
  it('処理の中で transaction() を使っても全体が 1 つのトランザクション', () => {
    const { idem, count, db } = mk();
    expect(() => idem.run('u1', 'k1', 'a', () => transaction(db, () => { db.exec('INSERT INTO t VALUES (1)'); throw new Error('x'); }))).toThrow('x');
    expect(count()).toBe(0);
    idem.run('u1', 'k2', 'a', () => transaction(db, () => db.exec('INSERT INTO t VALUES (1)')));
    expect(count()).toBe(1);
  });
  it('有効期限: 切れたキーは新規扱い。purgeExpired で削除', () => {
    let t = 1_000_000;
    const { idem, db } = mk(() => t);
    idem.run('u1', 'k1', 'a', () => 'first');
    t += 999;
    expect(idem.run('u1', 'k1', 'a', () => 'x').replayed).toBe(true);
    t += 2;
    expect(idem.run('u1', 'k1', 'different', () => 'second')).toEqual({ value: 'second', replayed: false }); // 期限切れなので内容が違ってもよい
    t += 5000;
    expect(idem.purgeExpired()).toBe(1);
    expect((db.prepare('SELECT COUNT(*) AS c FROM idempotency_keys').get() as { c: number }).c).toBe(0);
  });
  it('入力の検証と undefined の結果', () => {
    const { idem } = mk();
    for (const [s, k] of [['', 'k'], ['u', ''], ['u', 'x'.repeat(256)]] as const) expect(() => idem.run(s, k, 'a', () => 1)).toThrow(RangeError);
    expect(idem.run('u', 'k', 'a', () => undefined)).toEqual({ value: undefined, replayed: false });
    expect(idem.run('u', 'k', 'a', () => 1).value).toBeNull(); // JSON では undefined を表せないため null になる(結果は JSON で表せる値にする)
  });
  it("SQL インジェクションを含むキー・scope でもテーブルは無事", () => {
    const { idem, db } = mk();
    idem.run("u'; DROP TABLE idempotency_keys;--", "k'); DROP TABLE t;--", 'a', () => 1);
    expect((db.prepare('SELECT COUNT(*) AS c FROM idempotency_keys').get() as { c: number }).c).toBe(1);
  });
});
