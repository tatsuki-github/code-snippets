/**
 * Azure Cosmos DB（NoSQL API）クライアント。接続文字列（AccountEndpoint=…;AccountKey=…;）だけで動く。
 * 公式 SDK なし・依存なし（fetch と crypto.subtle のみ）。REST API のマスターキー認証（HMAC-SHA256）を自前で署名する。
 * 提供: 接続文字列の解析・DB/コンテナの作成（なければ）・CRUD（create/upsert/read/replace/delete）・
 * パラメーター付きクエリ（継続トークンでの全件取得）・ETag による楽観ロック・429 の再試行・システムプロパティの除去。
 */
export interface CosmosConnection { endpoint: string; key: string }

/** 'AccountEndpoint=https://x.documents.azure.com:443/;AccountKey=…;' を解析する（キーの '=' を壊さない）。 */
export function parseCosmosConnectionString(cs: string): CosmosConnection {
  const map = new Map<string, string>();
  for (const part of cs.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) map.set(part.slice(0, i).trim().toLowerCase(), part.slice(i + 1).trim());
  }
  const endpoint = map.get('accountendpoint'), key = map.get('accountkey');
  if (!endpoint || !key) throw new Error('接続文字列に AccountEndpoint と AccountKey が必要です');
  if (!/^https?:\/\//i.test(endpoint)) throw new Error('AccountEndpoint は http(s):// で始めてください');
  return { endpoint: endpoint.replace(/\/+$/, ''), key };
}

export class CosmosError extends Error {
  constructor(message: string, readonly status: number, readonly body?: string, readonly retryAfterMs?: number) { super(message); this.name = 'CosmosError'; }
}
/** If-Match の ETag が古い（412）。取り直して再実行する。 */
export class CosmosConflictError extends CosmosError {}

export type PartitionKey = string | number | boolean | null | undefined;
export type CosmosItem = { id: string; [k: string]: unknown };
export interface CosmosQueryParam { name: string; value: unknown }

export interface CosmosOptions {
  /** 'AccountEndpoint=…;AccountKey=…;'。環境変数から渡し、ログ・リポジトリへ入れない。 */
  connectionString: string;
  fetch?: typeof fetch;
  now?: () => Date;
  /** 429 の再試行回数（既定 5）。x-ms-retry-after-ms に従う。 */
  maxRetries?: number;
  sleep?: (ms: number) => Promise<void>;
}

const enc = new TextEncoder();
const b64decode = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64encode = (b: ArrayBuffer) => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s); };

/** Cosmos の Authorization ヘッダー値（type=master&ver=1.0&sig=…）。 */
export async function cosmosAuthToken(key: string, verb: string, resourceType: string, resourceLink: string, date: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', b64decode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const text = `${verb.toLowerCase()}\n${resourceType.toLowerCase()}\n${resourceLink}\n${date.toLowerCase()}\n\n`;
  const sig = b64encode(await crypto.subtle.sign('HMAC', k, enc.encode(text)));
  return encodeURIComponent(`type=master&ver=1.0&sig=${sig}`);
}

/** _rid / _self / _etag / _attachments / _ts を再帰的に除く（API の応答にそのまま出さないため）。 */
export function stripCosmosSystemProperties<T>(value: T): T {
  if (Array.isArray(value)) return value.map(stripCosmosSystemProperties) as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) if (!['_rid', '_self', '_etag', '_attachments', '_ts', '_lsn'].includes(k)) out[k] = stripCosmosSystemProperties(v);
    return out as T;
  }
  return value;
}

const pkHeader = (pk: PartitionKey) => JSON.stringify([pk === undefined ? {} : pk]);
const seg = (s: string, what: string) => {
  // id・コンテナ名は REST のパスに入る（署名には生の値、URL には request() で 1 区間ずつエンコードして使う）。'/'・'\\'・'?'・'#' は拒否（Cosmos の id でも使えない）。
  if (!s || /[/\\?#]/.test(s) || s.length > 255) throw new RangeError(`${what} が不正です（空・255 文字超・/ \\ ? # を含む）: ${s}`);
  return s;
};

export class CosmosClient {
  private readonly conn: CosmosConnection;
  private readonly f: typeof fetch;
  constructor(private readonly o: CosmosOptions) {
    this.conn = parseCosmosConnectionString(o.connectionString);
    this.f = o.fetch ?? fetch;
  }

  /** データベースを返す（なければ作る場合は createDatabaseIfNotExists を先に呼ぶ）。 */
  database(id: string) { return new CosmosDatabase(this, id); }
  async createDatabaseIfNotExists(id: string): Promise<void> {
    const res = await this.request('POST', 'dbs', '', 'dbs', { id }, {}, [201, 409]);
    await res.arrayBuffer();
  }

  /**
   * @internal REST 呼び出し（署名・429 の再試行・エラー整形）。
   * signLink は署名に使う資源リンク（アイテム単位は dbs/x/colls/y/docs/z、作成・クエリは親の dbs/x/colls/y、DB の作成は空）。
   * path は URL のパス（dbs/x/colls/y/docs）。
   */
  async request(verb: string, resourceType: string, signLink: string, path: string, body?: unknown, headers: Record<string, string> = {}, okStatuses: number[] = []): Promise<Response> {
    const max = this.o.maxRetries ?? 5;
    for (let attempt = 0; ; attempt++) {
      const date = (this.o.now?.() ?? new Date()).toUTCString();
      const auth = await cosmosAuthToken(this.conn.key, verb, resourceType, signLink, date);
      const res = await this.f(`${this.conn.endpoint}/${path.split('/').map(encodeURIComponent).join('/')}`, {
        method: verb,
        headers: {
          authorization: auth, 'x-ms-date': date, 'x-ms-version': '2018-12-31', accept: 'application/json',
          ...(body !== undefined ? { 'content-type': headers['content-type'] ?? 'application/json' } : {}), ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (res.status === 429 && attempt < max) {
        const ms = Number(res.headers.get('x-ms-retry-after-ms'));
        await res.arrayBuffer();
        await (this.o.sleep ?? ((t) => new Promise((r) => setTimeout(r, t))))(Math.min(Number.isFinite(ms) && ms >= 0 ? ms : 2 ** attempt * 100, 30_000));
        continue;
      }
      if (res.ok || okStatuses.includes(res.status)) return res;
      const text = await res.text();
      const ra = Number(res.headers.get('x-ms-retry-after-ms'));
      const msg = `Cosmos DB ${verb} ${path} に失敗しました (${res.status}): ${text.slice(0, 300)}`;
      throw res.status === 412 ? new CosmosConflictError(msg, 412, text) : new CosmosError(msg, res.status, text, Number.isFinite(ra) ? ra : undefined);
    }
  }
}

export class CosmosDatabase {
  constructor(readonly client: CosmosClient, readonly id: string) { seg(id, 'データベース名'); }
  container<T extends CosmosItem = CosmosItem>(id: string, partitionKeyPath = '/id') { return new CosmosContainer<T>(this.client, this.id, id, partitionKeyPath); }
  /** コンテナがなければ作る（既にあれば何もしない）。partitionKeyPath は '/tenantId' など。 */
  async createContainerIfNotExists<T extends CosmosItem = CosmosItem>(id: string, partitionKeyPath = '/id'): Promise<CosmosContainer<T>> {
    const res = await this.client.request('POST', 'colls', `dbs/${seg(this.id, 'データベース名')}`, `dbs/${seg(this.id, 'データベース名')}/colls`, { id, partitionKey: { paths: [partitionKeyPath], kind: 'Hash', version: 2 } }, {}, [201, 409]);
    await res.arrayBuffer();
    return this.container<T>(id, partitionKeyPath);
  }
}

export interface QueryOptions { partitionKey?: PartitionKey; /** 1 ページの件数（既定 100） */ pageSize?: number; /** 上限件数（暴走防止。既定 10000） */ maxItems?: number }

export class CosmosContainer<T extends CosmosItem = CosmosItem> {
  private readonly link: string;
  constructor(private readonly client: CosmosClient, readonly databaseId: string, readonly id: string, readonly partitionKeyPath: string) {
    this.link = `dbs/${seg(databaseId, 'データベース名')}/colls/${seg(id, 'コンテナ名')}`;
  }
  /** partitionKeyPath（'/tenantId'）に従って、アイテムからパーティションキーの値を取り出す。 */
  partitionKeyOf(item: Record<string, unknown>): PartitionKey {
    let v: unknown = item;
    for (const p of this.partitionKeyPath.split('/').filter(Boolean)) v = (v as Record<string, unknown> | undefined)?.[p];
    return v as PartitionKey;
  }
  private itemLink(id: string) { return `${this.link}/docs/${seg(id, 'id')}`; }

  /** 作成（同じ id・パーティションキーが既にあれば CosmosError 409）。 */
  async create(item: T): Promise<T & { _etag: string }> {
    const res = await this.client.request('POST', 'docs', this.link, `${this.link}/docs`, item, { 'x-ms-documentdb-partitionkey': pkHeader(this.partitionKeyOf(item)) });
    return (await res.json()) as T & { _etag: string };
  }
  /** なければ作り、あれば置き換える。 */
  async upsert(item: T): Promise<T & { _etag: string }> {
    const res = await this.client.request('POST', 'docs', this.link, `${this.link}/docs`, item, { 'x-ms-documentdb-partitionkey': pkHeader(this.partitionKeyOf(item)), 'x-ms-documentdb-is-upsert': 'True' });
    return (await res.json()) as T & { _etag: string };
  }
  /** 1 件読む。なければ undefined。 */
  async read(id: string, partitionKey: PartitionKey = id): Promise<(T & { _etag: string }) | undefined> {
    const res = await this.client.request('GET', 'docs', this.itemLink(id), this.itemLink(id), undefined, { 'x-ms-documentdb-partitionkey': pkHeader(partitionKey) }, [404]);
    if (res.status === 404) { await res.arrayBuffer(); return undefined; }
    return (await res.json()) as T & { _etag: string };
  }
  /** 置き換える。etag を渡すと、他で更新されていれば CosmosConflictError（楽観ロック）。 */
  async replace(item: T, etag?: string): Promise<T & { _etag: string }> {
    const res = await this.client.request('PUT', 'docs', this.itemLink(item.id), this.itemLink(item.id), item, { 'x-ms-documentdb-partitionkey': pkHeader(this.partitionKeyOf(item)), ...(etag ? { 'if-match': etag } : {}) });
    return (await res.json()) as T & { _etag: string };
  }
  /** 削除。なければ false。 */
  async delete(id: string, partitionKey: PartitionKey = id, etag?: string): Promise<boolean> {
    const res = await this.client.request('DELETE', 'docs', this.itemLink(id), this.itemLink(id), undefined, { 'x-ms-documentdb-partitionkey': pkHeader(partitionKey), ...(etag ? { 'if-match': etag } : {}) }, [404]);
    await res.arrayBuffer();
    return res.status !== 404;
  }

  /** 読み → 更新関数 → 置き換え。ETag が古ければ読み直して最大 retries 回やり直す（同時更新の取りこぼしを防ぐ）。 */
  async update(id: string, partitionKey: PartitionKey, fn: (current: T) => T, retries = 3): Promise<T & { _etag: string }> {
    for (let i = 0; ; i++) {
      const cur = await this.read(id, partitionKey);
      if (!cur) throw new CosmosError(`id=${id} が見つかりません`, 404);
      try { return await this.replace({ ...fn(cur), id } as T, cur._etag); } catch (e) { if (!(e instanceof CosmosConflictError) || i >= retries) throw e; }
    }
  }

  /** ページごとに返す（継続トークンをたどる）。パーティションキーを渡すとそのパーティションだけ、渡さないと全体（クロスパーティション）。 */
  async *queryPages<R = T>(query: string, parameters: CosmosQueryParam[] = [], o: QueryOptions = {}): AsyncGenerator<R[]> {
    let token: string | null = null, total = 0;
    const max = o.maxItems ?? 10_000;
    do {
      const headers: Record<string, string> = {
        'content-type': 'application/query+json', 'x-ms-documentdb-isquery': 'True', 'x-ms-max-item-count': String(o.pageSize ?? 100),
        ...('partitionKey' in o ? { 'x-ms-documentdb-partitionkey': pkHeader(o.partitionKey) } : { 'x-ms-documentdb-query-enablecrosspartition': 'True' }),
      };
      if (token) headers['x-ms-continuation'] = token;
      const res = await this.client.request('POST', 'docs', this.link, `${this.link}/docs`, { query, parameters }, headers);
      const body = (await res.json()) as { Documents: R[] };
      token = res.headers.get('x-ms-continuation');
      const docs = body.Documents.slice(0, Math.max(0, max - total));
      total += docs.length;
      if (docs.length) yield docs;
      if (total >= max) return;
    } while (token);
  }
  /** 全件を配列で返す（maxItems で打ち切る）。件数が多いときは queryPages を使う。 */
  async query<R = T>(query: string, parameters: CosmosQueryParam[] = [], o: QueryOptions = {}): Promise<R[]> {
    const out: R[] = [];
    for await (const page of this.queryPages<R>(query, parameters, o)) out.push(...page);
    return out;
  }
}
