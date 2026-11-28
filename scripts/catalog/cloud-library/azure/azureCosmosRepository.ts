/**
 * Azure Cosmos DB（NoSQL API）の型付きリポジトリ。公式 SDK（@azure/cosmos）+ Microsoft Entra ID（マネージド ID）で接続する。
 * ※ 接続文字列・アカウントキーで REST を直接呼ぶ版（pc-library の azureCosmosClient.ts）とは別物。キーを持たずに済む。
 * 提供: get（404 → undefined）・create（409 → 独自エラー）・upsert・replace（ETag の If-Match、412 → 独自エラー）・
 *       読み直して再実行する update・patch（部分更新と条件）・冪等な delete・パラメーター付きクエリ（継続トークンのページング）。
 * 429（スロットリング）の再試行は SDK の既定（retryOptions）に任せ、ここでは重ねない。
 */
import { CosmosClient, type Container, type PartitionKey, type PatchOperation, type SqlParameter, type JSONValue } from '@azure/cosmos';
import type { TokenCredential } from '@azure/identity';

/** アプリのドキュメント。id は必須（パーティション内で一意、255 文字まで、/ \ ? # は使えない）。 */
export type CosmosDoc = { id: string } & Record<string, unknown>;
/** 読み出した結果。楽観ロック用に _etag と更新時刻 _ts を残し、ほかのシステムプロパティ（_rid・_self・_attachments）は落とす。 */
export type Stored<T> = T & { _etag: string; _ts: number };

export class CosmosRepositoryError extends Error {
  constructor(message: string, readonly status: number, readonly cause?: unknown) {
    super(message);
    this.name = new.target.name;
  }
}
/** create で同じ id がすでにある（409）。 */
export class CosmosConflictError extends CosmosRepositoryError {}
/** If-Match の ETag が古い（412）。最新を読み直してやり直す。 */
export class CosmosPreconditionFailedError extends CosmosRepositoryError {}
/** replace / patch の対象がない（404）。 */
export class CosmosNotFoundError extends CosmosRepositoryError {}

/** SDK のエラー（ErrorResponse）からステータスコードを取り出す。 */
export function cosmosStatus(e: unknown): number | undefined {
  if (e && typeof e === 'object') {
    const code = (e as { code?: unknown; statusCode?: unknown }).code ?? (e as { statusCode?: unknown }).statusCode;
    if (typeof code === 'number') return code;
    if (typeof code === 'string' && /^\d+$/.test(code)) return Number(code);
  }
  return undefined;
}

/**
 * Cosmos のクライアントをマネージド ID で作る。アプリ全体で 1 つを使い回す（接続・メタデータのキャッシュを共有するため）。
 * 必要なロール: Cosmos DB の「データ プレーン」RBAC（Cosmos DB Built-in Data Contributor）。Azure の IAM（コントロール プレーン）の閲覧者等では読めない。
 */
export function createCosmosClient(endpoint: string, credential: TokenCredential, o: { userAgentSuffix?: string; preferredLocations?: string[] } = {}): CosmosClient {
  if (!/^https:\/\/[^/]+\.documents\.azure\.com(:443)?\/?$/.test(endpoint)) throw new Error(`Cosmos のエンドポイントの形式が不正です: ${endpoint}`);
  return new CosmosClient({
    endpoint,
    aadCredentials: credential,
    userAgentSuffix: o.userAgentSuffix,
    connectionPolicy: o.preferredLocations ? { preferredLocations: o.preferredLocations } : undefined,
    // 429 の再試行（既定: 9 回・合計 30 秒まで）は SDK に任せる。長い一括処理なら maxWaitTimeInSeconds を延ばす。
  });
}

export interface QueryPage<T> { items: Stored<T>[]; continuationToken?: string; requestCharge: number }
export interface QueryOptions {
  /** 1 パーティションに絞る（クロスパーティションより安く速い）。 */
  partitionKey?: PartitionKey;
  /** 1 ページの最大件数（既定 100）。 */
  maxItemCount?: number;
  /** 前のページで返った継続トークン（API の次ページ要求にそのまま載せる。中身は解釈しない）。 */
  continuationToken?: string;
}

export class CosmosRepository<T extends CosmosDoc> {
  /**
   * @param container `client.database(db).container(name)`。コンテナの作成はアプリで行わず IaC で（データプレーン RBAC では作れない）。
   * @param partitionKeyOf ドキュメントからパーティションキーの値を取り出す（例: (d) => d.tenantId）。
   */
  constructor(private readonly container: Container, private readonly partitionKeyOf: (doc: T) => PartitionKey) {}

  /** id とパーティションキーで 1 件読む（ポイント読み取り。最も安い）。なければ undefined。 */
  async get(id: string, partitionKey: PartitionKey): Promise<Stored<T> | undefined> {
    try {
      const res = await this.container.item(id, partitionKey).read<T>();
      // SDK は 404 を例外にせず statusCode 404・resource undefined で返す。
      if (res.statusCode === 404 || !res.resource) return undefined;
      return strip<T>(res.resource);
    } catch (e) {
      if (cosmosStatus(e) === 404) return undefined;
      throw e;
    }
  }

  /** 新規作成。同じ id がすでにあれば CosmosConflictError（二重登録の防止に使える）。 */
  async create(doc: T): Promise<Stored<T>> {
    try {
      const { resource } = await this.container.items.create<T>(doc);
      return strip<T>(must(resource, 'create'));
    } catch (e) {
      if (cosmosStatus(e) === 409) throw new CosmosConflictError(`同じ id のドキュメントがすでにあります: ${doc.id}`, 409, e);
      throw e;
    }
  }

  /** あれば置き換え、なければ作成（最後に書いた方が勝つ。競合を検出したいなら replace + ifMatch か update を使う）。 */
  async upsert(doc: T): Promise<Stored<T>> {
    const { resource } = await this.container.items.upsert<T>(doc);
    return strip<T>(must(resource, 'upsert'));
  }

  /**
   * 置き換え。ifMatch に読んだときの _etag を渡すと、その後に他者が更新していれば CosmosPreconditionFailedError（412）。
   * 渡す doc に _etag が付いていれば、それを ifMatch として使う。
   */
  async replace(doc: T | Stored<T>, o: { ifMatch?: string } = {}): Promise<Stored<T>> {
    const { _etag, _ts, ...rest } = doc as Stored<T>;
    void _ts;
    const body = rest as unknown as T;
    const etag = o.ifMatch ?? _etag;
    try {
      const { resource } = await this.container
        .item(doc.id, this.partitionKeyOf(body))
        .replace<T>(body, etag ? { accessCondition: { type: 'IfMatch', condition: etag } } : {});
      return strip<T>(must(resource, 'replace'));
    } catch (e) {
      throw this.mapWriteError(e, doc.id);
    }
  }

  /**
   * 読み直して再実行する更新（楽観ロック）。mutate は最新のドキュメントから新しいドキュメントを作る純粋な関数にする（何度も呼ばれうる）。
   * 412 のたびに読み直し、maxAttempts（既定 5）回で諦める。対象がなければ CosmosNotFoundError。
   */
  async update(id: string, partitionKey: PartitionKey, mutate: (current: T) => T | Promise<T>, o: { maxAttempts?: number } = {}): Promise<Stored<T>> {
    const max = o.maxAttempts ?? 5;
    for (let attempt = 1; ; attempt++) {
      const current = await this.get(id, partitionKey);
      if (!current) throw new CosmosNotFoundError(`更新対象がありません: ${id}`, 404);
      const { _etag, _ts, ...plain } = current;
      void _ts;
      const next = await mutate(structuredClone(plain) as unknown as T);
      if (next.id !== id) throw new Error('update で id は変えられません（新しい id で create し、古い方を delete する）');
      try {
        return await this.replace(next, { ifMatch: _etag });
      } catch (e) {
        if (e instanceof CosmosPreconditionFailedError && attempt < max) continue;
        throw e;
      }
    }
  }

  /**
   * 部分更新（読まずに書けるので RU が安く、競合も起きにくい）。1 回 10 操作まで。
   * condition は SQL の条件（例: 'FROM c WHERE c.status = "open"'）。満たさなければ 412。ifMatch も使える。
   */
  async patch(id: string, partitionKey: PartitionKey, operations: PatchOperation[], o: { condition?: string; ifMatch?: string } = {}): Promise<Stored<T>> {
    if (operations.length === 0 || operations.length > 10) throw new RangeError('patch の操作は 1〜10 個にしてください');
    try {
      const { resource } = await this.container
        .item(id, partitionKey)
        .patch<T>(o.condition ? { operations, condition: o.condition } : operations, o.ifMatch ? { accessCondition: { type: 'IfMatch', condition: o.ifMatch } } : {});
      return strip<T>(must(resource, 'patch'));
    } catch (e) {
      throw this.mapWriteError(e, id);
    }
  }

  /** 削除。なければ false（冪等。再試行で 2 回呼ばれても失敗にしない）。ifMatch で他者の更新後なら 412。 */
  async delete(id: string, partitionKey: PartitionKey, o: { ifMatch?: string } = {}): Promise<boolean> {
    try {
      await this.container.item(id, partitionKey).delete(o.ifMatch ? { accessCondition: { type: 'IfMatch', condition: o.ifMatch } } : {});
      return true;
    } catch (e) {
      if (cosmosStatus(e) === 404) return false;
      throw this.mapWriteError(e, id);
    }
  }

  /**
   * パラメーター付きクエリを 1 ページ返す（値は必ず parameters に。文字列連結は SQL インジェクションの元）。
   * 例: queryPage('SELECT * FROM c WHERE c.status = @s ORDER BY c._ts DESC', { '@s': 'open' }, { partitionKey: 't1' })
   * 空ページが続くことがある（クロスパーティション）ので、結果が出るか終わるまで読み進める。
   */
  async queryPage(query: string, parameters: Record<string, JSONValue> = {}, o: QueryOptions = {}): Promise<QueryPage<T>> {
    const params: SqlParameter[] = Object.entries(parameters).map(([name, value]) => {
      if (!name.startsWith('@')) throw new Error(`パラメーター名は @ で始めてください: ${name}`);
      return { name, value };
    });
    const iterator = this.container.items.query<Stored<T>>(
      { query, parameters: params },
      { maxItemCount: o.maxItemCount ?? 100, continuationToken: o.continuationToken, partitionKey: o.partitionKey },
    );
    let requestCharge = 0;
    for (;;) {
      const page = await iterator.fetchNext();
      requestCharge += page.requestCharge ?? 0;
      const token = page.hasMoreResults ? page.continuationToken || undefined : undefined;
      if (page.resources.length > 0 || !token) return { items: page.resources.map((r) => strip<T>(r)), continuationToken: token, requestCharge };
    }
  }

  /** すべてのページを順に読む（バッチ処理用。API で全件を返すのは避け、queryPage でページングする）。 */
  async *queryAll(query: string, parameters: Record<string, JSONValue> = {}, o: Omit<QueryOptions, 'continuationToken'> = {}): AsyncGenerator<Stored<T>> {
    let continuationToken: string | undefined;
    do {
      const page = await this.queryPage(query, parameters, { ...o, continuationToken });
      yield* page.items;
      continuationToken = page.continuationToken;
    } while (continuationToken);
  }

  private mapWriteError(e: unknown, id: string): unknown {
    const s = cosmosStatus(e);
    if (s === 412) return new CosmosPreconditionFailedError(`他の更新と競合しました（ETag / 条件の不一致）: ${id}`, 412, e);
    if (s === 404) return new CosmosNotFoundError(`対象がありません: ${id}`, 404, e);
    return e;
  }
}

function must<R>(r: R | undefined, op: string): R {
  if (!r) throw new CosmosRepositoryError(`${op} の応答に本文がありません`, 500);
  return r;
}

function strip<U>(r: object): Stored<U> {
  const { _rid, _self, _attachments, ...rest } = r as Record<string, unknown>;
  void _rid; void _self; void _attachments;
  return rest as Stored<U>;
}
