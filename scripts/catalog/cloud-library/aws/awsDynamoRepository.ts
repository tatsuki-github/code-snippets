/**
 * Amazon DynamoDB のリポジトリ（AWS SDK for JavaScript v3・lib-dynamodb の DynamoDBDocumentClient・公式 SDK 版）。
 * 資格情報は既定のチェーン（IAM ロール）。提供: get・作成のみの put（attribute_not_exists）・
 * バージョン属性での楽観ロック更新（ConditionalCheckFailedException → DynamoConflictError）・削除・
 * query のページング（LastEvaluatedKey を base64url のトークンに）・TransactWrite・BatchWrite（25 件ずつ・UnprocessedItems の再試行）。
 * スロットリングの再試行は SDK 既定に任せる（UnprocessedItems だけは SDK が再送しないのでここで再送する）。
 */
import { ConditionalCheckFailedException, DynamoDBClient, TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import {
  BatchWriteCommand, DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, TransactWriteCommand, UpdateCommand,
  type TransactWriteCommandInput,
} from '@aws-sdk/lib-dynamodb';

export type DynamoKey = Record<string, string | number>;
export type DynamoItem = Record<string, unknown>;

/** リージョンは引数か AWS_REGION。undefined の属性は捨てる（そのままだと送信時にエラーになる）。 */
export function createDocumentClient(region = process.env.AWS_REGION): DynamoDBDocumentClient {
  if (!region) throw new Error('リージョンを引数か環境変数 AWS_REGION で指定してください');
  return DynamoDBDocumentClient.from(new DynamoDBClient({ region }), { marshallOptions: { removeUndefinedValues: true } });
}

/** 条件付き書き込みの失敗（作成済み・バージョン不一致・トランザクション内の条件不成立）。取り直して再実行する。 */
export class DynamoConflictError extends Error {
  constructor(message: string, readonly current?: DynamoItem) { super(message); this.name = 'DynamoConflictError'; }
}

const b64url = (o: unknown) => Buffer.from(JSON.stringify(o), 'utf8').toString('base64url');
/** LastEvaluatedKey → 不透明なトークン。署名はしないので、query 側でパーティションキーの一致を必ず確かめる。 */
export const encodePageToken = (key: DynamoItem | undefined) => (key ? b64url(key) : undefined);
export function decodePageToken(token: string): DynamoItem {
  try {
    const v: unknown = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
    if (v && typeof v === 'object' && !Array.isArray(v)) return v as DynamoItem;
  } catch { /* 下で投げる */ }
  throw new RangeError('ページトークンが不正です');
}

export interface DynamoRepositoryOptions {
  /** パーティションキー名と（あれば）ソートキー名。 */
  partitionKey: string;
  sortKey?: string;
  /** 楽観ロックに使う数値属性（既定 'version'）。 */
  versionAttribute?: string;
  /** UnprocessedItems の再送回数（既定 5）と待ち時間。 */
  maxBatchAttempts?: number;
  sleep?: (ms: number) => Promise<void>;
}

export class DynamoRepository<T extends DynamoItem = DynamoItem> {
  private readonly v: string;
  constructor(readonly doc: DynamoDBDocumentClient, readonly tableName: string, private readonly o: DynamoRepositoryOptions) {
    this.v = o.versionAttribute ?? 'version';
  }

  private keyOf(item: DynamoItem): DynamoKey {
    const k: DynamoKey = {};
    for (const n of [this.o.partitionKey, this.o.sortKey]) {
      if (!n) continue;
      const val = item[n];
      if (typeof val !== 'string' && typeof val !== 'number') throw new TypeError(`キー属性 ${n} がありません`);
      k[n] = val;
    }
    return k;
  }

  /** 1 件取得。無ければ undefined。直後の読み取りで最新が必要なら consistent: true（読み込み容量 2 倍）。 */
  async get(key: DynamoKey, o: { consistent?: boolean } = {}): Promise<T | undefined> {
    const res = await this.doc.send(new GetCommand({ TableName: this.tableName, Key: this.keyOf(key), ConsistentRead: o.consistent }));
    return res.Item as T | undefined;
  }

  /** 作成のみ。同じキーがあれば DynamoConflictError。バージョンは 1 から始める。 */
  async create(item: T): Promise<T> {
    const row = { ...item, [this.v]: 1 } as T;
    try {
      await this.doc.send(new PutCommand({
        TableName: this.tableName, Item: row,
        ConditionExpression: 'attribute_not_exists(#pk)', ExpressionAttributeNames: { '#pk': this.o.partitionKey },
      }));
      return row;
    } catch (e) {
      if (e instanceof ConditionalCheckFailedException) throw new DynamoConflictError('同じキーの項目が既にあります');
      throw e;
    }
  }

  /**
   * expectedVersion と一致するときだけ changes を SET し、バージョンを +1 する（楽観ロック）。
   * 不一致・項目なしは DynamoConflictError（current に今の値。ReturnValuesOnConditionCheckFailure で追加の読み取りなし）。
   */
  async update(key: DynamoKey, changes: Partial<T>, expectedVersion: number): Promise<T> {
    const names: Record<string, string> = { '#ver': this.v };
    const values: Record<string, unknown> = { ':expected': expectedVersion, ':one': 1 };
    const sets: string[] = [];
    Object.entries(changes).forEach(([name, value], i) => {
      if (name === this.o.partitionKey || name === this.o.sortKey || name === this.v) throw new TypeError(`${name} は更新できません`);
      if (value === undefined) return;
      names[`#f${i}`] = name; values[`:f${i}`] = value; sets.push(`#f${i} = :f${i}`);
    });
    try {
      const res = await this.doc.send(new UpdateCommand({
        TableName: this.tableName, Key: this.keyOf(key),
        UpdateExpression: `SET ${[...sets, '#ver = #ver + :one'].join(', ')}`,
        ConditionExpression: '#ver = :expected',
        ExpressionAttributeNames: names, ExpressionAttributeValues: values,
        ReturnValues: 'ALL_NEW', ReturnValuesOnConditionCheckFailure: 'ALL_OLD',
      }));
      return res.Attributes as T;
    } catch (e) {
      if (e instanceof ConditionalCheckFailedException) {
        // lib-dynamodb は例外の Item を素の AttributeValue のまま返すので、バージョンだけ取り出して渡す
        const raw = e.Item?.[this.v];
        const current = raw?.N !== undefined ? { [this.v]: Number(raw.N) } : undefined;
        throw new DynamoConflictError(current ? `バージョンが一致しません（期待 ${expectedVersion}・現在 ${current[this.v]}）` : '項目がありません', current);
      }
      throw e;
    }
  }

  /** 削除。expectedVersion を渡すとそのバージョンのときだけ消す。無いキーの削除は（条件なしなら）成功する。 */
  async delete(key: DynamoKey, expectedVersion?: number): Promise<void> {
    try {
      await this.doc.send(new DeleteCommand({
        TableName: this.tableName, Key: this.keyOf(key),
        ...(expectedVersion === undefined ? {} : { ConditionExpression: '#ver = :expected', ExpressionAttributeNames: { '#ver': this.v }, ExpressionAttributeValues: { ':expected': expectedVersion } }),
      }));
    } catch (e) {
      if (e instanceof ConditionalCheckFailedException) throw new DynamoConflictError('バージョンが一致しないため削除しませんでした');
      throw e;
    }
  }

  /**
   * パーティション内を 1 ページ取得する。nextToken をそのまま次の呼び出しへ渡す（API の応答に載せてよい形）。
   * Limit は「評価する件数」なので、FilterExpression を足すと 1 ページが Limit 未満になることがある。
   */
  async queryPage(partitionValue: string | number, o: { limit?: number; nextToken?: string; sortKeyBeginsWith?: string; newestFirst?: boolean; indexName?: string } = {}): Promise<{ items: T[]; nextToken?: string }> {
    const start = o.nextToken ? decodePageToken(o.nextToken) : undefined;
    if (start && start[this.o.partitionKey] !== partitionValue) throw new RangeError('ページトークンが別のパーティションのものです');
    const names: Record<string, string> = { '#pk': this.o.partitionKey };
    const values: Record<string, unknown> = { ':pk': partitionValue };
    let cond = '#pk = :pk';
    if (o.sortKeyBeginsWith !== undefined) {
      if (!this.o.sortKey) throw new TypeError('ソートキーの無いテーブルです');
      names['#sk'] = this.o.sortKey; values[':skp'] = o.sortKeyBeginsWith; cond += ' AND begins_with(#sk, :skp)';
    }
    const res = await this.doc.send(new QueryCommand({
      TableName: this.tableName, IndexName: o.indexName, KeyConditionExpression: cond,
      ExpressionAttributeNames: names, ExpressionAttributeValues: values,
      Limit: Math.min(Math.max(o.limit ?? 50, 1), 1000), ScanIndexForward: !o.newestFirst, ExclusiveStartKey: start,
    }));
    return { items: (res.Items ?? []) as T[], nextToken: encodePageToken(res.LastEvaluatedKey) };
  }

  /** 最大 100 操作をまとめて全部成功か全部失敗に。条件不成立は DynamoConflictError（どの操作かを message に）。 */
  async transactWrite(items: NonNullable<TransactWriteCommandInput['TransactItems']>, clientRequestToken?: string): Promise<void> {
    if (items.length === 0 || items.length > 100) throw new RangeError('TransactWrite は 1〜100 操作です');
    try {
      // ClientRequestToken を渡すと 10 分間は同じ要求の再送が冪等になる
      await this.doc.send(new TransactWriteCommand({ TransactItems: items, ClientRequestToken: clientRequestToken }));
    } catch (e) {
      if (e instanceof TransactionCanceledException && e.CancellationReasons?.some((r) => r.Code === 'ConditionalCheckFailed')) {
        const idx = e.CancellationReasons.flatMap((r, i) => (r.Code === 'ConditionalCheckFailed' ? [i] : []));
        throw new DynamoConflictError(`トランザクションの条件が成り立ちませんでした（操作 ${idx.join(', ')} 番目）`);
      }
      throw e;
    }
  }

  /** まとめて書き込む（条件は付けられない・上書き）。25 件ずつ送り、UnprocessedItems を指数バックオフで再送する。 */
  async batchPut(items: T[]): Promise<void> { await this.batch(items.map((Item) => ({ PutRequest: { Item } }))); }
  async batchDelete(keys: DynamoKey[]): Promise<void> { await this.batch(keys.map((k) => ({ DeleteRequest: { Key: this.keyOf(k) } }))); }

  private async batch(requests: ({ PutRequest: { Item: DynamoItem } } | { DeleteRequest: { Key: DynamoKey } })[]): Promise<void> {
    const max = this.o.maxBatchAttempts ?? 5;
    const sleep = this.o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
    for (let i = 0; i < requests.length; i += 25) {
      let pending: typeof requests | undefined = requests.slice(i, i + 25);
      for (let attempt = 0; pending && pending.length > 0; attempt++) {
        if (attempt >= max) throw new Error(`BatchWrite: ${pending.length} 件が ${max} 回の試行後も未処理です（容量不足の可能性）`);
        if (attempt > 0) await sleep(Math.min(2 ** attempt * 50 + Math.random() * 50, 5_000));
        const res = await this.doc.send(new BatchWriteCommand({ RequestItems: { [this.tableName]: pending } }));
        pending = res.UnprocessedItems?.[this.tableName] as typeof requests | undefined;
      }
    }
  }
}
