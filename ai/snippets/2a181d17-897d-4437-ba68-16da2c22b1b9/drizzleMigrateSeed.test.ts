import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { Client, Pool } from 'pg';
import * as schema from './drizzleSchema';
import { runMigrations } from './drizzleMigrateSeed';
import { seed } from './drizzleSeed';

type Call = { text: string; params: unknown[] };

/** DB に接続しない偽の pg Client（名前に Pool を含めない＝Drizzle はこの接続のまま BEGIN する）。 */
class FakeClient {
  calls: Call[] = [];
  connected = false;
  ended = false;
  constructor(private respond: (c: Call) => unknown[] | Error = () => []) {}
  async connect() {
    this.connected = true;
  }
  async end() {
    this.ended = true;
  }
  async query(cfg: unknown, params?: unknown[]) {
    const text = typeof cfg === 'string' ? cfg : (cfg as { text: string }).text;
    const call = { text, params: params ?? [] };
    this.calls.push(call);
    const r = this.respond(call);
    if (r instanceof Error) throw r;
    return { rows: r, rowCount: r.length, command: '', fields: [] };
  }
}

const here = (f: string) => readFileSync(new URL(`./${f}`, import.meta.url), 'utf8');
const dir = mkdtempSync(join(tmpdir(), 'drizzle-migrations-'));
mkdirSync(join(dir, 'meta'));
writeFileSync(join(dir, 'meta', '_journal.json'), here('_journal.json'));
writeFileSync(join(dir, '0000_initial_schema.sql'), here('0000_initial_schema.sql'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('runMigrations', () => {
  it('advisory lock を取り、同梱の SQL を 1 トランザクションで流し、記録して解放する', async () => {
    const client = new FakeClient();
    const logs: string[] = [];
    await runMigrations({ client: client as unknown as Client, migrationsFolder: dir, log: (m) => logs.push(m) });
    const texts = client.calls.map((c) => c.text.trim());
    const lock = texts.indexOf('select pg_advisory_lock($1)');
    const begin = texts.indexOf('begin');
    expect(lock).toBeGreaterThan(-1);
    expect(texts.slice(0, lock)).toEqual(["set lock_timeout = '5min'"]);
    expect(begin).toBeGreaterThan(lock);
    expect(texts.filter((t) => t.startsWith('CREATE TABLE "'))).toHaveLength(4);
    expect(texts.some((t) => t.startsWith('insert into "drizzle"."__drizzle_migrations"'))).toBe(true);
    expect(texts.at(-2)).toBe('commit');
    expect(texts.at(-1)).toBe('select pg_advisory_unlock($1)');
    expect(client.ended).toBe(true);
    expect(logs.at(-1)).toMatch(/適用しました/);
  });

  it('適用済み（記録の created_at が新しい）なら DDL を流さない', async () => {
    const client = new FakeClient((c) => (c.text.includes('order by created_at desc') ? [{ id: 1, hash: 'h', created_at: String(9e15) }] : []));
    await runMigrations({ client: client as unknown as Client, migrationsFolder: dir, log: () => {} });
    expect(client.calls.some((c) => c.text.trim().startsWith('CREATE TABLE "'))).toBe(false);
  });

  it('途中で失敗したらロールバックし、ロックを解放して接続を閉じる', async () => {
    const client = new FakeClient((c) => (c.text.trim().startsWith('CREATE TABLE "projects"') ? Object.assign(new Error('lock timeout'), { code: '55P03' }) : []));
    await expect(runMigrations({ client: client as unknown as Client, migrationsFolder: dir, log: () => {} })).rejects.toThrow();
    const texts = client.calls.map((c) => c.text.trim());
    expect(texts).toContain('rollback');
    expect(texts.at(-1)).toBe('select pg_advisory_unlock($1)');
    expect(client.ended).toBe(true);
  });

  it('設定の誤りは接続前に拒否する', async () => {
    await expect(runMigrations({})).rejects.toThrow(/connectionString/);
    const client = new FakeClient();
    await expect(runMigrations({ client: client as unknown as Client, lockTimeout: "1s'; drop table x; --" })).rejects.toThrow();
    expect(client.connected).toBe(false);
  });
});

describe('seed', () => {
  const ID = '44444444-4444-4444-8444-444444444444';
  const makeDb = (client: FakeClient) => drizzle({ client: client as unknown as Pool, schema });

  it('一意キーで upsert / do nothing する SQL を 1 トランザクションで流す', async () => {
    const client = new FakeClient((c) => (/returning/.test(c.text) ? [[ID]] : []));
    const result = await seed(
      makeDb(client),
      {
        users: [{ email: 'Owner@Example.com' }],
        organizations: [{ slug: 'demo', name: 'デモ', members: [{ email: 'owner@example.com', role: 'owner' }], projects: [{ name: '案件A' }] }],
      },
      { env: 'development' },
    );
    expect(result).toEqual({ users: 1, organizations: 1, memberships: 1, projects: 1 });
    const texts = client.calls.map((c) => c.text);
    expect(texts[0]).toBe('begin');
    expect(texts.at(-1)).toBe('commit');
    expect(texts.find((t) => t.startsWith('insert into "users"'))).toContain('on conflict ("email") do update set "display_name" = excluded.display_name');
    expect(texts.find((t) => t.startsWith('insert into "organizations"'))).toContain('on conflict ("slug") do update set "name" = excluded.name');
    expect(texts.find((t) => t.startsWith('insert into "memberships"'))).toContain('on conflict ("organization_id","user_id") do nothing');
    expect(texts.find((t) => t.startsWith('insert into "projects"'))).toContain('on conflict ("organization_id","name") do update');
    expect(client.calls.find((c) => c.text.startsWith('insert into "users"'))!.params).toContain('owner@example.com');
  });

  it('本番では拒否し、users にないメンバーは失敗させる', async () => {
    await expect(seed(makeDb(new FakeClient()), {}, { env: 'production' })).rejects.toThrow(/本番/);
    const client = new FakeClient((c) => (/returning/.test(c.text) ? [[ID]] : []));
    await expect(
      seed(makeDb(client), { organizations: [{ slug: 'demo', name: 'デモ', members: [{ email: 'nobody@example.com' }] }] }, { env: 'test' }),
    ).rejects.toThrow(/users にありません/);
    expect(client.calls.at(-1)!.text).toBe('rollback');
    await expect(seed(makeDb(new FakeClient()), { organizations: [{ slug: 'Bad Slug', name: 'x' }] }, { env: 'test' })).rejects.toThrow();
  });
});
