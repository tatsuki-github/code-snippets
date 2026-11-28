import { describe, it, expect, vi, afterEach } from 'vitest';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { Pool } from 'pg';
import * as schema from './drizzleSchema';
import { buildPoolConfig, closeDb, getDb, pgErrorCode, stripSslParams, uniqueViolation, withTransaction, type Db } from './drizzleClient';
import { ConflictError, ForbiddenError, NotFoundError, createProjectRepository, resolveTenantContext, type TenantContext } from './tenantRepository';

type Call = { text: string; params: unknown[]; rowMode?: string; via: 'pool' | 'client' };
type Responder = (call: Call) => { rows: unknown[] } | Error;

/** DB に接続しない偽の Pool。Drizzle は名前に Pool を含むクラスを Pool として扱い、transaction で connect() する。 */
class FakePool {
  calls: Call[] = [];
  released = 0;
  constructor(private respond: Responder = () => ({ rows: [] })) {}
  private run(via: Call['via'], cfg: unknown, params?: unknown[]) {
    const c = typeof cfg === 'string' ? { text: cfg } : (cfg as { text: string; rowMode?: string });
    const call: Call = { text: c.text, params: params ?? [], rowMode: c.rowMode, via };
    this.calls.push(call);
    const r = this.respond(call);
    if (r instanceof Error) return Promise.reject(r);
    return Promise.resolve({ rows: r.rows, rowCount: r.rows.length, command: '', fields: [] });
  }
  query(cfg: unknown, params?: unknown[]) {
    return this.run('pool', cfg, params);
  }
  async connect() {
    return { query: (cfg: unknown, params?: unknown[]) => this.run('client', cfg, params), release: () => void this.released++ };
  }
}
const dbOf = (pool: FakePool) => drizzle({ client: pool as unknown as Pool, schema }) as unknown as Db;
const pgError = (code: string, extra: Record<string, unknown> = {}) => Object.assign(new Error(`pg ${code}`), { code, ...extra });

const ORG = '11111111-1111-4111-8111-111111111111';
const USER = '22222222-2222-4222-8222-222222222222';
const PROJECT = '33333333-3333-4333-8333-333333333333';

afterEach(async () => {
  await closeDb();
});

describe('buildPoolConfig', () => {
  it('既定はサーバーレス向けの小さな max・証明書の検証・サーバー側のタイムアウト', () => {
    const c = buildPoolConfig({ connectionString: 'postgres://u:p@db.example.com:5432/app?sslmode=require' });
    expect(c.max).toBe(5);
    expect(c.ssl).toEqual({ rejectUnauthorized: true });
    expect(c.statement_timeout).toBe(15_000);
    expect(c.idle_in_transaction_session_timeout).toBe(30_000);
    expect(c.connectionString).toBe('postgres://u:p@db.example.com:5432/app');
  });
  it('disable は平文、require は暗号化のみ、CA を渡せる', () => {
    expect(buildPoolConfig({ connectionString: 'postgres://localhost/app', sslMode: 'disable' }).ssl).toBe(false);
    expect(buildPoolConfig({ connectionString: 'postgres://localhost/app', sslMode: 'require' }).ssl).toEqual({ rejectUnauthorized: false });
    expect(buildPoolConfig({ connectionString: 'postgres://h/app', ca: 'PEM' }).ssl).toEqual({ rejectUnauthorized: true, ca: 'PEM' });
  });
  it('接続文字列の誤り・範囲外の max を拒否する', () => {
    expect(() => buildPoolConfig({ connectionString: '' })).toThrow(/DATABASE_URL/);
    expect(() => buildPoolConfig({ connectionString: 'mysql://h/app' })).toThrow();
    expect(() => buildPoolConfig({ connectionString: 'postgres://h/app', max: 0 })).toThrow();
  });
  it('stripSslParams は他のクエリを残す', () => {
    expect(stripSslParams('postgresql://h/db?application_name=x&sslmode=verify-full&sslrootcert=/a.pem')).toBe('postgresql://h/db?application_name=x');
  });
});

describe('getDb', () => {
  it('globalThis に 1 つだけ保持し、closeDb で捨てる', async () => {
    const env = { DATABASE_URL: 'postgres://u:p@127.0.0.1:1/app', DATABASE_SSL_MODE: 'disable' };
    const a = getDb(env);
    expect(getDb(env)).toBe(a);
    await closeDb();
    expect(getDb(env)).not.toBe(a);
  });
  it('DATABASE_URL がなければ分かるエラー', () => {
    expect(() => getDb({})).toThrow(/DATABASE_URL/);
  });
});

describe('pgErrorCode / uniqueViolation', () => {
  it('DrizzleQueryError の cause をたどる', () => {
    const wrapped = Object.assign(new Error('Failed query'), { cause: pgError('23505', { constraint: 'projects_organization_name_key' }) });
    expect(pgErrorCode(wrapped)).toBe('23505');
    expect(uniqueViolation(wrapped)).toEqual({ constraint: 'projects_organization_name_key' });
    expect(pgErrorCode(new Error('x'))).toBeUndefined();
    expect(uniqueViolation(pgError('23503'))).toBeNull();
  });
});

describe('withTransaction', () => {
  it('40001 なら再試行し、BEGIN に分離レベルを付け、接続を返す', async () => {
    let failures = 1;
    const pool = new FakePool((c) => (c.text.startsWith('update') && failures-- > 0 ? pgError('40001') : { rows: [] }));
    const sleep = vi.fn(async () => {});
    const attempts: number[] = [];
    const result = await withTransaction(
      dbOf(pool),
      async (tx, attempt) => {
        attempts.push(attempt);
        await tx.update(schema.projects).set({ name: 'x' });
        return 'ok';
      },
      { isolationLevel: 'serializable', sleep },
    );
    expect(result).toBe('ok');
    expect(attempts).toEqual([1, 2]);
    expect(sleep).toHaveBeenCalledTimes(1);
    const texts = pool.calls.map((c) => c.text);
    expect(texts.filter((t) => t === 'begin isolation level serializable')).toHaveLength(2);
    expect(texts).toContain('rollback');
    expect(texts.at(-1)).toBe('commit');
    expect(pool.released).toBe(2);
  });
  it('デッドロックでも上限回数で諦め、それ以外のエラーは再試行しない', async () => {
    const dead = new FakePool((c) => (c.text.startsWith('update') ? pgError('40P01') : { rows: [] }));
    const fn = vi.fn(async (tx: Parameters<Parameters<typeof withTransaction>[1]>[0]) => {
      await tx.update(schema.projects).set({ name: 'x' });
    });
    await expect(withTransaction(dbOf(dead), fn, { maxAttempts: 3, sleep: async () => {} })).rejects.toThrow();
    expect(fn).toHaveBeenCalledTimes(3);

    const other = new FakePool((c) => (c.text.startsWith('update') ? pgError('23505') : { rows: [] }));
    const fn2 = vi.fn(async (tx: Parameters<Parameters<typeof withTransaction>[1]>[0]) => {
      await tx.update(schema.projects).set({ name: 'x' });
    });
    await expect(withTransaction(dbOf(other), fn2, { sleep: async () => {} })).rejects.toThrow();
    expect(fn2).toHaveBeenCalledTimes(1);
  });
  it('中断済みの signal なら始めない', async () => {
    const ac = new AbortController();
    ac.abort();
    await expect(withTransaction(dbOf(new FakePool()), async () => 1, { signal: ac.signal })).rejects.toThrow();
  });
});

describe('tenantRepository', () => {
  it('所属がなければ 403、あればロールを返す', async () => {
    await expect(resolveTenantContext(dbOf(new FakePool()), { organizationId: ORG, userId: USER })).rejects.toBeInstanceOf(ForbiddenError);
    const pool = new FakePool(() => ({ rows: [['admin']] }));
    await expect(resolveTenantContext(dbOf(pool), { organizationId: ORG, userId: USER })).resolves.toEqual({ organizationId: ORG, userId: USER, role: 'admin' });
    expect(pool.calls[0]!.params).toEqual([ORG, USER, 1]);
    await expect(resolveTenantContext(dbOf(pool), { organizationId: 'not-uuid', userId: USER })).rejects.toThrow();
  });

  const ctx = (role: TenantContext['role']): TenantContext => ({ organizationId: ORG, userId: USER, role });

  it('一覧・取得は必ず organization_id で絞る', async () => {
    const pool = new FakePool((c) => (c.text.includes('count(') ? { rows: [[0]] } : { rows: [] }));
    const repo = createProjectRepository(dbOf(pool), ctx('member'));
    await expect(repo.list({ status: 'active', limit: 10 })).resolves.toMatchObject({ items: [], total: 0, limit: 10, offset: 0 });
    for (const c of pool.calls) {
      expect(c.text).toContain('"projects"."organization_id" = $1');
      expect(c.params[0]).toBe(ORG);
    }
    await expect(repo.get(PROJECT)).rejects.toBeInstanceOf(NotFoundError);
    expect(pool.calls.at(-1)!.text).toMatch(/"organization_id" = \$1 and "projects"\."id" = \$2/);
    await expect(repo.list({ limit: 101 })).rejects.toThrow();
  });

  it('作成はテナントと作成者をサーバーの値で固定し、一意制約違反は 409', async () => {
    const pool = new FakePool(() => pgError('23505', { constraint: 'projects_organization_name_key' }));
    const repo = createProjectRepository(dbOf(pool), ctx('member'));
    await expect(repo.create({ name: '  新規案件  ' })).rejects.toBeInstanceOf(ConflictError);
    const insert = pool.calls[0]!;
    expect(insert.text).toMatch(/^insert into "projects"/);
    expect(insert.params).toEqual(expect.arrayContaining([ORG, '新規案件', USER]));
    await expect(repo.create({ name: '' })).rejects.toThrow();
  });

  it('アーカイブ・削除は admin 以上', async () => {
    const pool = new FakePool();
    await expect(createProjectRepository(dbOf(pool), ctx('member')).remove(PROJECT)).rejects.toBeInstanceOf(ForbiddenError);
    expect(pool.calls).toHaveLength(0);
    await expect(createProjectRepository(dbOf(pool), ctx('owner')).remove(PROJECT)).rejects.toBeInstanceOf(NotFoundError);
    expect(pool.calls[0]!.text).toMatch(/^delete from "projects" where \("projects"\."organization_id" = \$1 and "projects"\."id" = \$2\)/);
  });
});
