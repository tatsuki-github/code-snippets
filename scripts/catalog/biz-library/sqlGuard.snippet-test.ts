import { describe, expect, it } from 'vitest';
import { guardSql, tokenize } from './sqlGuard';

const ok = (sql: string, opts = {}) => guardSql(sql, opts);

describe('guardSql: 拒否する', () => {
  it('SELECT 以外・複数の文・書き込みを含む CTE・SELECT INTO', () => {
    for (const [sql, msg] of [
      ['DELETE FROM t', /SELECT 文だけ/],
      ['UPDATE t SET a = 1', /SELECT 文だけ/],
      ['SELECT 1; SELECT 2', /複数の文/],
      ['SELECT * FROM t; DROP TABLE t;', /DROP/],
      ['WITH d AS (DELETE FROM t RETURNING *) SELECT * FROM d', /DELETE/],
      ['SELECT * INTO backup FROM t', /INTO/],
      ['SELECT * FROM t INTO OUTFILE "/tmp/x"', /INTO/],
      ['', /SELECT 文だけ/],
      ['/* only comment */', /SELECT 文だけ/],
    ] as const) expect(ok(sql).errors.join(), sql).toMatch(msg);
  });
  it('危険な関数（大文字・引用符つき・入れ子でも）', () => {
    expect(ok('SELECT PG_SLEEP(10)').errors).toEqual(['使えない関数があります: PG_SLEEP']);
    expect(ok('SELECT * FROM t WHERE a = (SELECT "pg_read_file"(\'/etc/passwd\'))').ok).toBe(false);
    expect(ok('SELECT benchmark(1e9, md5(1))').ok).toBe(false);
    expect(ok('SELECT my_func(1)', { extraForbiddenFunctions: ['MY_FUNC'] }).ok).toBe(false);
  });
  it('許可していない表（スキーマ・別名・カンマ区切り・JOIN・サブクエリの中）', () => {
    const allowed = { allowedTables: ['orders', 'public.customers'] };
    expect(ok('SELECT * FROM orders o JOIN public.customers c ON c.id = o.cid', allowed).ok).toBe(true);
    expect(ok('SELECT * FROM orders, secrets', allowed).errors).toEqual(['許可されていない表です: secrets']);
    expect(ok('SELECT * FROM orders WHERE id IN (SELECT oid FROM "Payroll")', allowed).errors).toEqual(['許可されていない表です: payroll']);
    expect(ok('SELECT * FROM orders LEFT OUTER JOIN admin.users u ON true', allowed).errors).toEqual(['許可されていない表です: admin.users']);
    expect(ok('SELECT * FROM generate_series(1, 3)', allowed).ok).toBe(true); // 表関数は表ではない
  });
});

describe('guardSql: 通す', () => {
  it('文字列・コメント・識別子の中の危険な語は無視する', () => {
    for (const sql of [
      "SELECT 'DROP TABLE x; DELETE' AS msg",
      'SELECT 1 -- DELETE FROM t',
      'SELECT 1 /* ; UPDATE t */',
      'SELECT "delete" FROM t',
      "SELECT E'it\\'s; DROP' AS s",
      'SELECT $tag$ ; INSERT $tag$ AS s',
      'SELECT comment, call_count, created_at FROM t', // 列名は拒否しない
    ]) expect(ok(sql).errors, sql).toEqual([]);
  });
  it('複数の CTE と WITH RECURSIVE の名前は表として数えない', () => {
    const sql = 'WITH RECURSIVE a(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM a WHERE n < 5), b AS MATERIALIZED (SELECT * FROM orders) SELECT * FROM a JOIN b ON true';
    expect(ok(sql, { allowedTables: ['orders'] })).toMatchObject({ ok: true, tables: ['orders'] });
  });
});

describe('guardSql: LIMIT', () => {
  it('外側に LIMIT が無ければ付け、大きすぎれば切り詰め、サブクエリの LIMIT は見ない', () => {
    expect(ok('SELECT * FROM t;', { maxRows: 100 }).sql).toBe('SELECT * FROM t\nLIMIT 100');
    expect(ok('SELECT * FROM t LIMIT 5000', { maxRows: 100 }).sql).toBe('SELECT * FROM t LIMIT 100');
    expect(ok('SELECT * FROM t LIMIT 10', { maxRows: 100 }).sql).toBe('SELECT * FROM t LIMIT 10');
    expect(ok('SELECT * FROM (SELECT * FROM t LIMIT 5) x', { maxRows: 100 }).sql).toBe('SELECT * FROM (SELECT * FROM t LIMIT 5) x\nLIMIT 100');
    expect(ok('SELECT * FROM t LIMIT ALL', { maxRows: 100 }).ok).toBe(false);
  });
});

describe('tokenize', () => {
  it('文字列・識別子・コメントの閉じ忘れはエラー', () => {
    expect(ok("SELECT 'abc").errors[0]).toMatch(/閉じていない文字列/);
    expect(ok('SELECT "abc').errors[0]).toMatch(/閉じていない識別子/);
    expect(ok('SELECT 1 /* x').errors[0]).toMatch(/閉じていないコメント/);
    expect(tokenize("a 'b''c' [d]").filter((t) => t.type !== 'space').map((t) => t.type)).toEqual(['word', 'string', 'ident']);
  });
});
