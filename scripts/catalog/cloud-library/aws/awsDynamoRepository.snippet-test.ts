import { ConditionalCheckFailedException, DynamoDBClient, TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import {
  BatchWriteCommand, DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, TransactWriteCommand, UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { describe, expect, it } from 'vitest';
import { DynamoConflictError, DynamoRepository, decodePageToken, encodePageToken } from './awsDynamoRepository';

type Row = { tenant: string; id: string; name?: string; version?: number };
type In = Record<string, any>;
const md = { $metadata: {} };

/** DocumentClient の send を差し替えた疑似テーブル（pk: tenant, sk: id）。このリポジトリが組む式だけを解釈する。 */
function fakeTable(o: { unprocessedOnce?: number } = {}) {
  const base = new DynamoDBClient({ region: 'ap-northeast-1', credentials: { accessKeyId: 'AKIDTESTONLY', secretAccessKey: 'test-only-secret' } });
  const doc = DynamoDBDocumentClient.from(base);
  const rows = new Map<string, In>();
  const calls: In[] = [];
  let unprocessed = o.unprocessedOnce ?? 0;
  const k = (key: In) => `${key.tenant}|${key.id}`;
  (doc as unknown as { send: (c: { input: In }) => Promise<unknown> }).send = async (cmd) => {
    const i = cmd.input; calls.push(cmd);
    if (cmd instanceof GetCommand) return { Item: rows.get(k(i.Key)), ...md };
    if (cmd instanceof PutCommand) {
      if (i.ConditionExpression === 'attribute_not_exists(#pk)' && rows.has(k(i.Item))) throw new ConditionalCheckFailedException({ message: 'The conditional request failed', $metadata: {} });
      rows.set(k(i.Item), i.Item); return md;
    }
    if (cmd instanceof UpdateCommand) {
      const cur = rows.get(k(i.Key));
      if (!cur || cur.version !== i.ExpressionAttributeValues[':expected']) {
        throw new ConditionalCheckFailedException({ message: 'The conditional request failed', $metadata: {}, Item: cur ? { version: { N: String(cur.version) } } : undefined });
      }
      const next = { ...cur };
      for (const [nk, name] of Object.entries<string>(i.ExpressionAttributeNames)) if (nk.startsWith('#f')) next[name] = i.ExpressionAttributeValues[`:f${nk.slice(2)}`];
      next.version = cur.version + 1; rows.set(k(i.Key), next);
      return { Attributes: next, ...md };
    }
    if (cmd instanceof DeleteCommand) {
      const cur = rows.get(k(i.Key));
      if (i.ConditionExpression && cur?.version !== i.ExpressionAttributeValues[':expected']) throw new ConditionalCheckFailedException({ message: 'failed', $metadata: {} });
      rows.delete(k(i.Key)); return md;
    }
    if (cmd instanceof QueryCommand) {
      const pk = i.ExpressionAttributeValues[':pk'], prefix = i.ExpressionAttributeValues[':skp'] ?? '';
      let all = [...rows.values()].filter((r) => r.tenant === pk && r.id.startsWith(prefix)).sort((a, b) => a.id.localeCompare(b.id));
      if (i.ScanIndexForward === false) all = all.reverse();
      const from = i.ExclusiveStartKey ? all.findIndex((r) => r.id === i.ExclusiveStartKey.id) + 1 : 0;
      const page = all.slice(from, from + i.Limit);
      const last = page.at(-1);
      return { Items: page, LastEvaluatedKey: from + i.Limit < all.length && last ? { tenant: last.tenant, id: last.id } : undefined, ...md };
    }
    if (cmd instanceof BatchWriteCommand) {
      const reqs: In[] = Object.values<In[]>(i.RequestItems)[0]!;
      const take = unprocessed > 0 ? reqs.slice(0, -1) : reqs, rest = unprocessed > 0 ? reqs.slice(-1) : [];
      if (unprocessed > 0) unprocessed--;
      for (const r of take) r.PutRequest ? rows.set(k(r.PutRequest.Item), r.PutRequest.Item) : rows.delete(k(r.DeleteRequest.Key));
      return { UnprocessedItems: rest.length ? { [Object.keys(i.RequestItems)[0]!]: rest } : {}, ...md };
    }
    if (cmd instanceof TransactWriteCommand) {
      throw new TransactionCanceledException({ message: 'Transaction cancelled', $metadata: {}, CancellationReasons: [{ Code: 'None' }, { Code: 'ConditionalCheckFailed' }] });
    }
    throw new Error('想定外のコマンド');
  };
  const sleeps: number[] = [];
  const repo = new DynamoRepository<Row>(doc, 'items', { partitionKey: 'tenant', sortKey: 'id', sleep: async (ms) => { sleeps.push(ms); } });
  return { repo, rows, calls, sleeps };
}

describe('get / create', () => {
  it('作成はバージョン 1、同じキーの 2 回目は DynamoConflictError', async () => {
    const { repo, calls } = fakeTable();
    expect(await repo.create({ tenant: 't1', id: 'a', name: 'A' })).toEqual({ tenant: 't1', id: 'a', name: 'A', version: 1 });
    expect(calls[0]!.input).toMatchObject({ ConditionExpression: 'attribute_not_exists(#pk)', ExpressionAttributeNames: { '#pk': 'tenant' } });
    await expect(repo.create({ tenant: 't1', id: 'a' })).rejects.toBeInstanceOf(DynamoConflictError);
    expect(await repo.get({ tenant: 't1', id: 'a' })).toMatchObject({ name: 'A' });
    expect(await repo.get({ tenant: 't1', id: 'zz' })).toBeUndefined();
  });
  it('キー属性が欠けていれば送信前に失敗する', async () => {
    const { repo, calls } = fakeTable();
    await expect(repo.get({ tenant: 't1' })).rejects.toThrow(/id/);
    expect(calls).toHaveLength(0);
  });
});

describe('楽観ロック付きの更新・削除', () => {
  it('期待バージョンが合えば SET して +1、古ければ現在のバージョン付きで失敗する', async () => {
    const { repo, calls } = fakeTable();
    await repo.create({ tenant: 't1', id: 'a', name: 'A' });
    const u = await repo.update({ tenant: 't1', id: 'a' }, { name: 'B' }, 1);
    expect(u).toMatchObject({ name: 'B', version: 2 });
    expect(calls[1]!.input).toMatchObject({ UpdateExpression: 'SET #f0 = :f0, #ver = #ver + :one', ConditionExpression: '#ver = :expected', ReturnValuesOnConditionCheckFailure: 'ALL_OLD' });
    const err = await repo.update({ tenant: 't1', id: 'a' }, { name: 'C' }, 1).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(DynamoConflictError);
    expect((err as DynamoConflictError).current).toEqual({ version: 2 });
    await expect(repo.update({ tenant: 't1', id: 'none' }, { name: 'x' }, 1)).rejects.toThrow(/項目がありません/);
  });
  it('キーとバージョン属性は更新させない', async () => {
    const { repo } = fakeTable();
    await expect(repo.update({ tenant: 't1', id: 'a' }, { version: 9 }, 1)).rejects.toThrow(TypeError);
    await expect(repo.update({ tenant: 't1', id: 'a' }, { tenant: 't2' }, 1)).rejects.toThrow(TypeError);
  });
  it('削除は expectedVersion が違えば DynamoConflictError', async () => {
    const { repo, rows } = fakeTable();
    await repo.create({ tenant: 't1', id: 'a' });
    await expect(repo.delete({ tenant: 't1', id: 'a' }, 5)).rejects.toBeInstanceOf(DynamoConflictError);
    await repo.delete({ tenant: 't1', id: 'a' }, 1);
    expect(rows.size).toBe(0);
  });
});

describe('query のページング', () => {
  it('nextToken（base64url）で続きを取り、別パーティションのトークンは拒否する', async () => {
    const { repo } = fakeTable();
    for (const id of ['o#1', 'o#2', 'o#3', 'o#4', 'x#1']) await repo.create({ tenant: 't1', id });
    const p1 = await repo.queryPage('t1', { limit: 3, sortKeyBeginsWith: 'o#' });
    expect(p1.items.map((r) => r.id)).toEqual(['o#1', 'o#2', 'o#3']);
    expect(p1.nextToken).toMatch(/^[A-Za-z0-9_-]+$/);
    const p2 = await repo.queryPage('t1', { limit: 3, sortKeyBeginsWith: 'o#', nextToken: p1.nextToken });
    expect(p2.items.map((r) => r.id)).toEqual(['o#4']);
    expect(p2.nextToken).toBeUndefined();
    await expect(repo.queryPage('t2', { nextToken: p1.nextToken })).rejects.toThrow(/別のパーティション/);
    expect((await repo.queryPage('t1', { newestFirst: true, limit: 1 })).items[0]!.id).toBe('x#1');
  });
  it('トークンの往復と不正なトークン', () => {
    expect(decodePageToken(encodePageToken({ tenant: 't', id: 'a' })!)).toEqual({ tenant: 't', id: 'a' });
    expect(() => decodePageToken('!!!')).toThrow(RangeError);
    expect(() => decodePageToken(Buffer.from('[1]').toString('base64url'))).toThrow(RangeError);
  });
});

describe('TransactWrite / BatchWrite', () => {
  it('条件不成立のキャンセルを DynamoConflictError にし、何番目の操作かを示す', async () => {
    const { repo } = fakeTable();
    await expect(repo.transactWrite([
      { Put: { TableName: 'items', Item: { tenant: 't1', id: 'a' } } },
      { ConditionCheck: { TableName: 'items', Key: { tenant: 't1', id: 'b' }, ConditionExpression: 'attribute_exists(id)' } },
    ], 'req-1')).rejects.toThrow(/操作 1 番目/);
    await expect(repo.transactWrite([])).rejects.toThrow(RangeError);
  });
  it('25 件ずつ送り、UnprocessedItems をバックオフして再送する', async () => {
    const { repo, rows, calls, sleeps } = fakeTable({ unprocessedOnce: 1 });
    await repo.batchPut(Array.from({ length: 30 }, (_, n) => ({ tenant: 't1', id: `i${n}` })));
    expect(rows.size).toBe(30);
    const sizes = calls.map((c) => Object.values<unknown[]>(c.input.RequestItems)[0]!.length);
    expect(sizes).toEqual([25, 1, 5]);
    expect(sleeps).toHaveLength(1);
    await repo.batchDelete([{ tenant: 't1', id: 'i0' }]);
    expect(rows.has('t1|i0')).toBe(false);
  });
  it('再送しても残れば失敗する', async () => {
    const { repo } = fakeTable({ unprocessedOnce: 99 });
    await expect(repo.batchPut([{ tenant: 't1', id: 'a' }, { tenant: 't1', id: 'b' }])).rejects.toThrow(/未処理/);
  });
});
