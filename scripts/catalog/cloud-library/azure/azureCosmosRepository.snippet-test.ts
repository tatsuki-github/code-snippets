import type { Container } from '@azure/cosmos';
import { describe, expect, it } from 'vitest';
import { CosmosConflictError, CosmosNotFoundError, CosmosPreconditionFailedError, CosmosRepository, createCosmosClient } from './azureCosmosRepository';

type Order = { id: string; tenantId: string; status: string; total: number };

/** SDK の Container と同じ形の偽物（メモリ上・ETag 付き）。エラーは SDK と同じく code に HTTP ステータスを持つ。 */
function fakeContainer(o: { pageSize?: number; emptyFirstPage?: boolean } = {}) {
  const docs = new Map<string, Record<string, unknown>>();
  let seq = 0;
  const calls: { op: string; options?: unknown }[] = [];
  const err = (code: number) => Object.assign(new Error(`status ${code}`), { code });
  const key = (pk: unknown, id: string) => `${JSON.stringify(pk)}|${id}`;
  const save = (pk: unknown, body: Record<string, unknown>) => {
    const d = { ...body, _rid: 'rid', _self: 'self', _attachments: 'att', _etag: `"e${++seq}"`, _ts: seq };
    docs.set(key(pk, String(body.id)), d);
    return d;
  };
  const checkIfMatch = (cur: Record<string, unknown>, options?: { accessCondition?: { condition: string } }) => {
    if (options?.accessCondition && options.accessCondition.condition !== cur._etag) throw err(412);
  };
  const container = {
    item: (id: string, pk: unknown) => ({
      read: async () => {
        calls.push({ op: 'read' });
        const d = docs.get(key(pk, id));
        return d ? { statusCode: 200, resource: d } : { statusCode: 404, resource: undefined };
      },
      replace: async (body: Record<string, unknown>, options?: { accessCondition?: { condition: string } }) => {
        calls.push({ op: 'replace', options });
        const cur = docs.get(key(pk, id));
        if (!cur) throw err(404);
        checkIfMatch(cur, options);
        return { resource: save(pk, body) };
      },
      patch: async (body: unknown, options?: { accessCondition?: { condition: string } }) => {
        calls.push({ op: 'patch', options: { body, options } });
        const cur = docs.get(key(pk, id));
        if (!cur) throw err(404);
        checkIfMatch(cur, options);
        const ops = Array.isArray(body) ? body : (body as { operations: { op: string; path: string; value: unknown }[]; condition?: string }).operations;
        if (!Array.isArray(body) && (body as { condition?: string }).condition?.includes('closed')) throw err(412);
        const next: Record<string, unknown> = { ...cur };
        for (const op of ops as { op: string; path: string; value: number }[]) {
          const f = op.path.slice(1);
          next[f] = op.op === 'incr' ? Number(next[f]) + op.value : op.value;
        }
        return { resource: save(pk, next) };
      },
      delete: async (options?: { accessCondition?: { condition: string } }) => {
        const cur = docs.get(key(pk, id));
        if (!cur) throw err(404);
        checkIfMatch(cur, options);
        docs.delete(key(pk, id));
        return { statusCode: 204 };
      },
    }),
    items: {
      create: async (body: Order) => {
        if (docs.has(key(body.tenantId, body.id))) throw err(409);
        return { resource: save(body.tenantId, body) };
      },
      upsert: async (body: Order) => ({ resource: save(body.tenantId, body) }),
      query: (spec: { query: string; parameters: { name: string; value: unknown }[] }, options: { maxItemCount: number; continuationToken?: string; partitionKey?: string }) => {
        calls.push({ op: 'query', options: { spec, options } });
        const status = spec.parameters.find((p) => p.name === '@s')?.value;
        const all = [...docs.values()].filter((d) => (!options.partitionKey || d.tenantId === options.partitionKey) && (!status || d.status === status));
        let pos = Number(options.continuationToken ?? 0);
        let first = !!o.emptyFirstPage;
        const size = Math.min(options.maxItemCount, o.pageSize ?? 1e9);
        return {
          fetchNext: async () => {
            if (first) { first = false; return { resources: [], hasMoreResults: true, continuationToken: String(pos), requestCharge: 1 }; }
            const page = all.slice(pos, pos + size);
            pos += size;
            const more = pos < all.length;
            return { resources: page, hasMoreResults: more, continuationToken: more ? String(pos) : undefined, requestCharge: 2.5 };
          },
        };
      },
    },
  };
  return { container: container as unknown as Container, docs, calls };
}

const order = (id: string, extra: Partial<Order> = {}): Order => ({ id, tenantId: 't1', status: 'open', total: 100, ...extra });
const repoOf = (f = fakeContainer()) => ({ ...f, repo: new CosmosRepository<Order>(f.container, (d) => d.tenantId) });

describe('CosmosRepository', () => {
  it('get: 404 は undefined、システムプロパティは _etag/_ts 以外を落とす', async () => {
    const { repo } = repoOf();
    expect(await repo.get('nope', 't1')).toBeUndefined();
    await repo.create(order('o1'));
    const got = await repo.get('o1', 't1');
    expect(got).toEqual({ ...order('o1'), _etag: '"e1"', _ts: 1 });
  });

  it('create: 同じ id は CosmosConflictError（409）', async () => {
    const { repo } = repoOf();
    await repo.create(order('o1'));
    await expect(repo.create(order('o1'))).rejects.toBeInstanceOf(CosmosConflictError);
    expect((await repo.upsert(order('o1', { total: 5 }))).total).toBe(5);
  });

  it('replace: 古い ETag は CosmosPreconditionFailedError（412）、読んだ _etag をそのまま使う', async () => {
    const { repo, calls } = repoOf();
    const v1 = await repo.create(order('o1'));
    const v2 = await repo.replace({ ...v1, status: 'paid' });
    expect(calls.at(-1)!.options).toEqual({ accessCondition: { type: 'IfMatch', condition: '"e1"' } });
    expect(v2.status).toBe('paid');
    await expect(repo.replace({ ...v1, status: 'void' })).rejects.toBeInstanceOf(CosmosPreconditionFailedError);
    await expect(repo.replace(order('ghost'))).rejects.toBeInstanceOf(CosmosNotFoundError);
  });

  it('update: 412 なら読み直して再実行する', async () => {
    const f = repoOf();
    await f.repo.create(order('o1', { total: 100 }));
    let raced = false;
    const result = await f.repo.update('o1', 't1', async (cur) => {
      if (!raced) { raced = true; await f.repo.upsert({ ...order('o1'), total: 150 }); } // 途中で他者が更新
      return { ...cur, total: cur.total + 1 };
    });
    expect(result.total).toBe(151);
    expect(f.calls.filter((c) => c.op === 'read')).toHaveLength(2);
    await expect(f.repo.update('none', 't1', (c) => c)).rejects.toBeInstanceOf(CosmosNotFoundError);
    await expect(f.repo.update('o1', 't1', (c) => ({ ...c, id: 'x' }))).rejects.toThrow(/id は変えられません/);
  });

  it('update: 競合が続けば maxAttempts で諦める', async () => {
    const f = repoOf();
    await f.repo.create(order('o1'));
    await expect(f.repo.update('o1', 't1', async (cur) => { await f.repo.upsert(order('o1')); return cur; }, { maxAttempts: 3 })).rejects.toBeInstanceOf(CosmosPreconditionFailedError);
    expect(f.calls.filter((c) => c.op === 'read')).toHaveLength(3);
  });

  it('patch: 操作と条件を渡す。条件不成立は 412、件数の上限を検査', async () => {
    const f = repoOf();
    await f.repo.create(order('o1'));
    const p = await f.repo.patch('o1', 't1', [{ op: 'incr', path: '/total', value: 5 }, { op: 'set', path: '/status', value: 'paid' }]);
    expect(p).toMatchObject({ total: 105, status: 'paid' });
    await expect(f.repo.patch('o1', 't1', [{ op: 'set', path: '/status', value: 'x' }], { condition: 'FROM c WHERE c.status = "closed"' })).rejects.toBeInstanceOf(CosmosPreconditionFailedError);
    await expect(f.repo.patch('o1', 't1', [])).rejects.toThrow(RangeError);
    await expect(f.repo.patch('none', 't1', [{ op: 'set', path: '/status', value: 'x' }])).rejects.toBeInstanceOf(CosmosNotFoundError);
  });

  it('delete: 冪等（2 回目は false）、ETag 不一致は 412', async () => {
    const { repo } = repoOf();
    const v = await repo.create(order('o1'));
    await repo.upsert(order('o1'));
    await expect(repo.delete('o1', 't1', { ifMatch: v._etag })).rejects.toBeInstanceOf(CosmosPreconditionFailedError);
    expect(await repo.delete('o1', 't1')).toBe(true);
    expect(await repo.delete('o1', 't1')).toBe(false);
  });

  it('queryPage: パラメーターを渡し、継続トークンでページングする（空ページは読み飛ばす）', async () => {
    const f = repoOf(fakeContainer({ pageSize: 2, emptyFirstPage: true }));
    for (const i of [1, 2, 3, 4, 5]) await f.repo.create(order(`o${i}`, { status: i === 3 ? 'paid' : 'open' }));
    const p1 = await f.repo.queryPage('SELECT * FROM c WHERE c.status = @s', { '@s': 'open' }, { partitionKey: 't1', maxItemCount: 2 });
    expect(p1.items.map((d) => d.id)).toEqual(['o1', 'o2']);
    expect(p1.continuationToken).toBe('2');
    expect(p1.requestCharge).toBe(3.5);
    const q = f.calls.find((c) => c.op === 'query')!.options as { spec: unknown; options: unknown };
    expect(q.spec).toEqual({ query: 'SELECT * FROM c WHERE c.status = @s', parameters: [{ name: '@s', value: 'open' }] });
    const p2 = await f.repo.queryPage('SELECT * FROM c WHERE c.status = @s', { '@s': 'open' }, { partitionKey: 't1', maxItemCount: 2, continuationToken: p1.continuationToken });
    expect(p2.items.map((d) => d.id)).toEqual(['o4', 'o5']);
    expect(p2.continuationToken).toBeUndefined();
    await expect(f.repo.queryPage('SELECT 1', { s: 1 })).rejects.toThrow(/@ で始めて/);
  });

  it('queryAll: 全ページを順に返す', async () => {
    const f = repoOf(fakeContainer({ pageSize: 2 }));
    for (const i of [1, 2, 3, 4, 5]) await f.repo.create(order(`o${i}`));
    const ids: string[] = [];
    for await (const d of f.repo.queryAll('SELECT * FROM c', {}, { maxItemCount: 2 })) ids.push(d.id);
    expect(ids).toEqual(['o1', 'o2', 'o3', 'o4', 'o5']);
  });

  it('createCosmosClient: エンドポイントの形式を検査する', () => {
    const cred = { getToken: async () => ({ token: 't', expiresOnTimestamp: 0 }) };
    expect(() => createCosmosClient('https://evil.example.com', cred)).toThrow(/形式が不正/);
    expect(createCosmosClient('https://acct.documents.azure.com:443/', cred)).toBeDefined();
  });
});
