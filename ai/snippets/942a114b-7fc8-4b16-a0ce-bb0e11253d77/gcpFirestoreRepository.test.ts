import { Timestamp } from '@google-cloud/firestore';
import type { DocumentData, Firestore, FirestoreDataConverter } from '@google-cloud/firestore';
import { describe, expect, it } from 'vitest';
import {
  DocumentAlreadyExistsError, DocumentNotFoundError, FirestoreRepository, GRPC_CODE, StaleDocumentError, typedConverter,
} from './gcpFirestoreRepository';

type Row = { raw: DocumentData; createTime: Timestamp; updateTime: Timestamp };
type Conv = FirestoreDataConverter<unknown, DocumentData>;
const grpcError = (code: number, msg: string) => Object.assign(new Error(`${code} ${msg}`), { code });

/**
 * SDK の Firestore のうち、リポジトリが使う部分だけを持つメモリ上の偽物。
 * 書き込みごとに updateTime を進め、create の ALREADY_EXISTS・lastUpdateTime の FAILED_PRECONDITION・
 * orderBy（文書 ID は FieldPath）＋ startAfter・runTransaction の再実行・batch・bulkWriter を再現する。
 */
function fakeFirestore() {
  const store = new Map<string, Row>();
  let clock = 1_000;
  const tick = () => Timestamp.fromMillis(++clock);
  const log = { batchSizes: [] as number[], txAttempts: 0, queries: [] as unknown[][] };
  let conflictOnce = false;

  const write = (path: string, raw: DocumentData) => {
    const t = tick(); const cur = store.get(path);
    store.set(path, { raw: { ...raw }, createTime: cur?.createTime ?? t, updateTime: t });
    return { writeTime: t };
  };
  const snapOf = (id: string, path: string, conv: Conv) => {
    const row = store.get(path);
    const base = { id, ref: { id, path }, readTime: Timestamp.fromMillis(clock), get: (f: string) => row?.raw[f] };
    if (!row) return { ...base, exists: false, data: () => undefined };
    const s = { ...base, exists: true, createTime: row.createTime, updateTime: row.updateTime, data: () => conv.fromFirestore({ id, data: () => ({ ...row.raw }) } as never) };
    return s;
  };

  const collection = (colPath: string, conv: Conv) => {
    const doc = (id: string) => {
      const path = `${colPath}/${id}`;
      return {
        id, path, __conv: conv,
        get: async () => snapOf(id, path, conv),
        create: async (data: unknown) => {
          if (store.has(path)) throw grpcError(GRPC_CODE.ALREADY_EXISTS, 'ALREADY_EXISTS: Document already exists');
          return write(path, conv.toFirestore(data as never) as DocumentData);
        },
        update: async (patch: DocumentData, pre: { lastUpdateTime?: Timestamp } = {}) => {
          const row = store.get(path);
          if (!row) throw grpcError(GRPC_CODE.NOT_FOUND, 'NOT_FOUND: No document to update');
          if (pre.lastUpdateTime && !pre.lastUpdateTime.isEqual(row.updateTime)) throw grpcError(GRPC_CODE.FAILED_PRECONDITION, 'FAILED_PRECONDITION: stored version does not match');
          return write(path, { ...row.raw, ...patch });
        },
      };
    };
    type Order = { field: string | null; dir: 'asc' | 'desc' };
    const query = (orders: Order[], after?: unknown[], lim?: number) => ({
      orderBy: (field: unknown, dir: 'asc' | 'desc' = 'asc') => query([...orders, { field: typeof field === 'string' ? field : null, dir }], after, lim),
      startAfter: (...vals: unknown[]) => query(orders, vals, lim),
      limit: (n: number) => query(orders, after, n),
      get: async () => {
        log.queries.push([orders, after, lim]);
        const keyOf = (id: string, raw: DocumentData) => orders.map((o) => (o.field === null ? id : raw[o.field]) as string | number);
        const cmp = (a: (string | number)[], b: (string | number)[]) => {
          for (let i = 0; i < orders.length; i++) { const s = orders[i]!.dir === 'asc' ? 1 : -1; if (a[i]! < b[i]!) return -s; if (a[i]! > b[i]!) return s; }
          return 0;
        };
        let rows = [...store.entries()].filter(([p]) => p.startsWith(`${colPath}/`)).map(([p, r]) => ({ id: p.slice(colPath.length + 1), r }));
        rows.sort((x, y) => cmp(keyOf(x.id, x.r.raw), keyOf(y.id, y.r.raw)));
        if (after) rows = rows.filter((x) => cmp(keyOf(x.id, x.r.raw), after as (string | number)[]) > 0);
        if (lim !== undefined) rows = rows.slice(0, lim);
        return { docs: rows.map((x) => snapOf(x.id, `${colPath}/${x.id}`, conv)) };
      },
    });
    return { doc, ...query([]) };
  };

  type Ref = { path: string; id: string; __conv: Conv };
  const db = {
    collection: (p: string) => ({ withConverter: (conv: Conv) => collection(p, conv) }),
    runTransaction: async <R>(fn: (tx: unknown) => Promise<R>, opts: { maxAttempts?: number } = {}) => {
      for (let attempt = 1; ; attempt++) {
        log.txAttempts++;
        const reads = new Map<string, number>(); const writes: [Ref, unknown][] = [];
        const tx = {
          get: async (ref: Ref) => { reads.set(ref.path, store.get(ref.path)?.updateTime.toMillis() ?? 0); return snapOf(ref.id, ref.path, ref.__conv); },
          set: (ref: Ref, data: unknown) => { writes.push([ref, data]); return tx; },
        };
        const result = await fn(tx);
        if (conflictOnce) { conflictOnce = false; const [p] = [...reads.keys()]; if (p) write(p, { ...store.get(p)?.raw, age: 100 }); }
        const changed = [...reads].some(([p, t]) => (store.get(p)?.updateTime.toMillis() ?? 0) !== t);
        if (changed) { if (attempt >= (opts.maxAttempts ?? 5)) throw grpcError(GRPC_CODE.ABORTED, 'ABORTED'); continue; }
        for (const [ref, data] of writes) write(ref.path, ref.__conv.toFirestore(data as never) as DocumentData);
        return result;
      }
    },
    batch: () => {
      const ops: [Ref, unknown][] = [];
      const b = {
        set: (ref: Ref, data: unknown) => { ops.push([ref, data]); return b; },
        commit: async () => {
          if (ops.length > 500) throw grpcError(3, 'INVALID_ARGUMENT: too many writes');
          log.batchSizes.push(ops.length);
          return ops.map(([ref, data]) => write(ref.path, ref.__conv.toFirestore(data as never) as DocumentData));
        },
      };
      return b;
    },
    bulkWriter: () => {
      let onErr: (e: { code: number; failedAttempts: number }) => boolean = () => false;
      const jobs: Promise<unknown>[] = [];
      return {
        onWriteError: (f: typeof onErr) => { onErr = f; },
        delete: (ref: Ref) => {
          const p = (async () => {
            for (let n = 1; ; n++) {
              if (ref.id.startsWith('flaky') && n < 3) { if (onErr({ code: 14, failedAttempts: n })) continue; throw grpcError(14, 'UNAVAILABLE'); }
              if (ref.id.startsWith('denied')) { if (onErr({ code: 7, failedAttempts: n })) continue; throw grpcError(7, 'PERMISSION_DENIED'); }
              store.delete(ref.path); return { writeTime: tick() };
            }
          })();
          jobs.push(p.catch(() => undefined)); return p;
        },
        close: async () => { await Promise.all(jobs); },
      };
    },
  };
  return { db: db as unknown as Firestore, store, log, conflictNextTransaction: () => { conflictOnce = true; } };
}

type User = { name: string; age: number };
const userConverter = typedConverter<User>((d, id) => {
  if (typeof d.name !== 'string' || typeof d.age !== 'number') throw new TypeError(`users/${id} の形が不正です`);
  return { name: d.name, age: d.age };
});
const mk = () => { const f = fakeFirestore(); return { f, repo: new FirestoreRepository<User>(f.db, 'users', userConverter) }; };

describe('get / create', () => {
  it('なければ undefined、作成後は型付きで読める。重複作成は DocumentAlreadyExistsError', async () => {
    const { repo } = mk();
    expect(await repo.get('u1')).toBeUndefined();
    const c = await repo.create('u1', { name: 'A', age: 20 });
    expect(c.updateTime).toBeInstanceOf(Timestamp);
    const got = await repo.get('u1');
    expect(got?.data).toEqual({ name: 'A', age: 20 });
    expect(got?.updateTime.isEqual(c.updateTime)).toBe(true);
    await expect(repo.create('u1', { name: 'B', age: 1 })).rejects.toBeInstanceOf(DocumentAlreadyExistsError);
  });
  it('変換器の parse で形の崩れたデータを弾く。不正な ID は RangeError', async () => {
    const { f, repo } = mk();
    f.store.set('users/bad', { raw: { name: 1 }, createTime: Timestamp.fromMillis(1), updateTime: Timestamp.fromMillis(1) });
    await expect(repo.get('bad')).rejects.toThrow(/形が不正/);
    expect(() => repo.ref('a/b')).toThrow(RangeError);
    expect(() => repo.ref('__x__')).toThrow(RangeError);
    expect(() => repo.ref('')).toThrow(RangeError);
  });
});

describe('lastUpdateTime による楽観ロック', () => {
  it('読んだ時点の updateTime なら更新でき、古い値では StaleDocumentError、なければ DocumentNotFoundError', async () => {
    const { repo } = mk();
    await repo.create('u1', { name: 'A', age: 20 });
    const first = (await repo.get('u1'))!;
    const t2 = await repo.update('u1', { age: 21 }, first.updateTime);
    expect((await repo.get('u1'))!.data.age).toBe(21);
    await expect(repo.update('u1', { age: 99 }, first.updateTime)).rejects.toBeInstanceOf(StaleDocumentError);
    await repo.update('u1', { age: 22 }, t2);
    await expect(repo.update('none', { age: 1 }, t2)).rejects.toBeInstanceOf(DocumentNotFoundError);
  });
});

describe('ページング', () => {
  it('文書 ID 順に startAfter で続きを読み、最後のページは nextCursor なし', async () => {
    const { repo } = mk();
    for (const id of ['e', 'a', 'd', 'b', 'c']) await repo.create(id, { name: id, age: 1 });
    const p1 = await repo.list({ pageSize: 2 });
    expect(p1.items.map((x) => x.id)).toEqual(['a', 'b']);
    const p2 = await repo.list({ pageSize: 2, cursor: p1.nextCursor });
    expect(p2.items.map((x) => x.id)).toEqual(['c', 'd']);
    const p3 = await repo.list({ pageSize: 2, cursor: p2.nextCursor });
    expect(p3.items.map((x) => x.id)).toEqual(['e']);
    expect(p3.nextCursor).toBeUndefined();
    const exact = await repo.list({ pageSize: 5 });
    expect(exact.nextCursor).toBeUndefined(); // ちょうど割り切れても空のページを返さない
  });
  it('フィールド＋文書 ID で並べ（同値でも安定）、降順も扱う。壊れたカーソルは RangeError', async () => {
    const { f, repo } = mk();
    for (const [id, age] of [['a', 30], ['b', 20], ['c', 20], ['d', 10]] as const) await repo.create(id, { name: id, age });
    const p1 = await repo.list({ orderBy: 'age', pageSize: 2 });
    expect(p1.items.map((x) => x.id)).toEqual(['d', 'b']);
    const p2 = await repo.list({ orderBy: 'age', pageSize: 2, cursor: p1.nextCursor });
    expect(p2.items.map((x) => x.id)).toEqual(['c', 'a']);
    expect(f.log.queries.at(-1)![1]).toEqual([20, 'b']);
    const desc = await repo.list({ orderBy: 'age', direction: 'desc', pageSize: 3 });
    expect(desc.items.map((x) => x.id)).toEqual(['a', 'c', 'b']);
    await expect(repo.list({ cursor: 'not-a-cursor' })).rejects.toBeInstanceOf(RangeError);
    await expect(repo.list({ pageSize: 0 })).rejects.toBeInstanceOf(RangeError);
  });
});

describe('トランザクション', () => {
  it('読み取り→変更→書き込み。競合すると mutate が再実行される', async () => {
    const { f, repo } = mk();
    expect(await repo.mutate('c', (cur) => ({ name: 'counter', age: (cur?.age ?? 0) + 1 }))).toEqual({ name: 'counter', age: 1 });
    f.conflictNextTransaction();
    const seen: (number | undefined)[] = [];
    const r = await repo.mutate('c', (cur) => { seen.push(cur?.age); return { name: 'counter', age: (cur?.age ?? 0) + 1 }; });
    expect(seen).toEqual([1, 100]); // 1 回目は割り込まれて捨てられ、最新値で再実行
    expect(r?.age).toBe(101);
    expect((await repo.get('c'))!.data.age).toBe(101);
    expect(await repo.mutate('c', () => undefined)).toEqual({ name: 'counter', age: 101 });
  });
});

describe('一括書き込み・削除', () => {
  it('setMany は 500 件ずつのバッチに分けてコミットする', async () => {
    const { f, repo } = mk();
    const items = Array.from({ length: 1201 }, (_, i) => ({ id: `u${i}`, data: { name: `n${i}`, age: i } }));
    expect(await repo.setMany(items)).toBe(1201);
    expect(f.log.batchSizes).toEqual([500, 500, 201]);
    expect(f.store.size).toBe(1201);
    await expect(repo.setMany(items, { chunkSize: 501 })).rejects.toBeInstanceOf(RangeError);
  });
  it('deleteMany は BulkWriter で削除し、一時的な失敗は再試行・恒久的な失敗は返す', async () => {
    const { f, repo } = mk();
    await repo.setMany(['a', 'flaky1', 'denied1'].map((id) => ({ id, data: { name: id, age: 0 } })));
    const r = await repo.deleteMany(['a', 'flaky1', 'denied1', 'missing']);
    expect(r.deleted).toBe(3);
    expect(r.failed).toEqual([{ id: 'denied1', code: 7 }]);
    expect([...f.store.keys()]).toEqual(['users/denied1']);
  });
});
