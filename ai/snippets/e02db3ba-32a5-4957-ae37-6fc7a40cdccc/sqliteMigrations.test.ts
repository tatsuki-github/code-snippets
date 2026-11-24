import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { MigrationError, migrate, planMigrations, type Migration } from './sqliteMigrations';

const base: Migration[] = [
  { version: 1, name: 'a', up: 'CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT)' },
  { version: 2, name: 'b', up: "INSERT INTO t (v) VALUES ('x')" },
];
const cols = (db: DatabaseSync) => (db.prepare("SELECT name FROM pragma_table_info('t')").all() as { name: string }[]).map((r) => r.name);

describe('migrate', () => {
  it('未適用だけを順に適用し、2 回目は何もしない。plan は DB を変えない', () => {
    const db = new DatabaseSync(':memory:');
    expect(planMigrations(db, base).pending.map((m) => m.version)).toEqual([1, 2]);
    expect(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name = 'schema_migrations'").get()).toEqual({ n: 0 });
    expect(migrate(db, [...base].reverse(), { now: () => new Date('2026-11-24T00:00:00Z') })).toEqual({ applied: [1, 2] });
    expect(migrate(db, base)).toEqual({ applied: [] });
    expect(db.prepare('SELECT version, name, applied_at FROM schema_migrations').all()).toEqual([
      { version: 1, name: 'a', applied_at: '2026-11-24T00:00:00.000Z' },
      { version: 2, name: 'b', applied_at: '2026-11-24T00:00:00.000Z' },
    ]);
  });

  it('失敗した 1 件だけを巻き戻し、それ以前は残す', () => {
    const db = new DatabaseSync(':memory:');
    const ms: Migration[] = [...base, { version: 3, name: 'bad', up: 'ALTER TABLE t ADD COLUMN w TEXT; SELECT * FROM missing_table' }];
    const err = (() => {
      try {
        migrate(db, ms);
      } catch (e) {
        return e as MigrationError;
      }
    })();
    expect(err).toBeInstanceOf(MigrationError);
    expect(err!.version).toBe(3);
    expect(err!.message).toMatch(/マイグレーション 3 \(bad\)/);
    expect(cols(db)).toEqual(['id', 'v']); // ADD COLUMN も巻き戻る
    expect(planMigrations(db, ms).pending.map((m) => m.version)).toEqual([3]);
  });

  it('関数のマイグレーションも同じトランザクションで、例外なら巻き戻す', () => {
    const db = new DatabaseSync(':memory:');
    migrate(db, base);
    const fn: Migration = {
      version: 3,
      name: 'fn',
      up: (d) => {
        d.exec("INSERT INTO t (v) VALUES ('y')");
        throw new Error('data check failed');
      },
    };
    expect(() => migrate(db, [...base, fn])).toThrow(/data check failed/);
    expect(db.prepare('SELECT count(*) AS n FROM t').get()).toEqual({ n: 1 });
  });

  it('適用済みの SQL の変更・version の重複・不正な表名を検出し、古い version の追加と未知の記録を報告する', () => {
    const db = new DatabaseSync(':memory:');
    migrate(db, [base[0]!, { version: 3, name: 'c', up: 'SELECT 1' }]);
    const changed = [{ ...base[0]!, up: 'CREATE TABLE t (id INTEGER PRIMARY KEY)' }];
    expect(() => migrate(db, changed)).toThrow(/変更されています: 1/);
    expect(planMigrations(db, changed, { allowChanged: true }).changed).toEqual([1]);
    expect(planMigrations(db, [base[0]!, { ...base[0]!, up: '  CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT)\r\n' }].slice(1)).changed).toEqual([]); // 前後の空白・改行の違いは同じ扱い
    const p = planMigrations(db, base);
    expect(p.outOfOrder).toEqual([2]);
    expect(p.unknown).toEqual([3]);
    expect(() => migrate(db, [base[0]!, base[0]!])).toThrow(/重複/);
    expect(() => planMigrations(db, base, { table: 'x; DROP TABLE t' })).toThrow(/不正な表名/);
    expect(() => migrate(db, [{ version: 0, name: 'z', up: '' }])).toThrow(/1 以上/);
  });

  it('同じファイルに 2 つの接続から適用しても二重に適用しない', () => {
    const dir = mkdtempSync(join(tmpdir(), 'mig-'));
    try {
      const file = join(dir, 'app.db');
      const a = new DatabaseSync(file);
      const b = new DatabaseSync(file);
      expect(migrate(a, base).applied).toEqual([1, 2]);
      expect(migrate(b, base).applied).toEqual([]);
      expect(b.prepare('SELECT count(*) AS n FROM t').get()).toEqual({ n: 1 });
      a.close();
      b.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
