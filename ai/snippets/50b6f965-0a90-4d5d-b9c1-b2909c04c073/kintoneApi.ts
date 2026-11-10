/** kintone REST API クライアント。カーソルによる全件取得（途中失敗でもカーソルを削除）・100 件ずつの一括登録/更新・`{field:{value}}` と単純なオブジェクトの相互変換。 */
type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

export class KintoneError extends Error {
  constructor(public readonly status: number, public readonly code: string | undefined, message: string) {
    super(message);
    this.name = 'KintoneError';
  }
}
export type KintoneOptions = {
  subdomain: string; // https://{subdomain}.cybozu.com の {subdomain}
  /** アプリごとの API トークン（複数ある場合はカンマ区切りで最大 9 個）。 */
  apiToken?: string;
  /** パスワード認証（管理者権限が広いため API トークンを推奨）。 */
  basic?: { user: string; password: string };
  guestSpaceId?: number;
  domain?: 'cybozu.com' | 'kintone.com' | 'cybozu-dev.com';
  fetchImpl?: Fetch;
};
export type KintoneRecord = Record<string, { value: unknown }>;

function request(o: KintoneOptions) {
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(o.subdomain)) throw new RangeError('invalid subdomain');
  if (!o.apiToken && !o.basic) throw new RangeError('apiToken or basic is required');
  const base = `https://${o.subdomain}.${o.domain ?? 'cybozu.com'}/k${o.guestSpaceId ? `/guest/${Math.trunc(o.guestSpaceId)}` : ''}/v1`;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (o.apiToken) headers['X-Cybozu-API-Token'] = o.apiToken;
  else headers['X-Cybozu-Authorization'] = btoa(unescape(encodeURIComponent(`${o.basic!.user}:${o.basic!.password}`)));
  return async <T>(method: string, path: string, body?: unknown, query = ''): Promise<T> => {
    const res = await (o.fetchImpl ?? (fetch as unknown as Fetch))(`${base}/${path}.json${query}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    if (!res.ok) {
      let code: string | undefined, message = text.slice(0, 200);
      try {
        const j = JSON.parse(text) as { code?: string; message?: string };
        code = j.code;
        message = j.message ?? message;
      } catch { /* JSON 以外のエラー本文 */ }
      throw new KintoneError(res.status, code, `kintone API failed: HTTP ${res.status} ${code ?? ''} ${message}`);
    }
    return (text ? JSON.parse(text) : {}) as T;
  };
}

/** `{ title: { value: 'a' } }` → `{ title: 'a' }`（システムフィールド $id 等も同様）。 */
export const flattenRecord = (r: KintoneRecord): Record<string, unknown> => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.value]));
/** `{ title: 'a' }` → `{ title: { value: 'a' } }`。undefined は送らない。 */
export const toKintoneRecord = (o: Record<string, unknown>): KintoneRecord => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, { value: v }]));

/** $revision を含む 1 レコードを取得する。 */
export async function getKintoneRecord(o: KintoneOptions, app: number, id: number): Promise<KintoneRecord> {
  const query = new URLSearchParams({ app: String(app), id: String(id) });
  return (await request(o)<{ record: KintoneRecord }>('GET', 'record', undefined, `?${query}`)).record;
}

/** revision の照合を必須にして 1 レコードを更新する。-1 による検査の無効化は拒否する。 */
export async function updateKintoneRecordAtRevision(o: KintoneOptions, app: number, id: number, revision: string, record: KintoneRecord): Promise<string> {
  if (!/^\d+$/.test(revision)) throw new RangeError('a valid revision is required');
  const result = await request(o)<{ revision: string }>('PUT', 'record', { app, id, revision, record });
  if (typeof result.revision !== 'string' || !/^\d+$/.test(result.revision)) throw new TypeError('invalid kintone revision response');
  return result.revision;
}

/** 条件に合う全件を取得する（カーソル API。offset の 10,000 件制限なし）。query は kintone のクエリ構文（order by は可、limit/offset は不可）。 */
export async function fetchAllRecords(o: KintoneOptions, app: number, opts: { query?: string; fields?: string[]; size?: number } = {}): Promise<KintoneRecord[]> {
  if (/\b(limit|offset)\b/i.test(opts.query ?? '')) throw new RangeError('query must not contain limit/offset (cursor is used)');
  const call = request(o);
  const cursor = await call<{ id: string; totalCount: string }>('POST', 'records/cursor', { app, query: opts.query ?? '', fields: opts.fields, size: Math.min(500, opts.size ?? 500) });
  const out: KintoneRecord[] = [];
  try {
    for (;;) {
      const page = await call<{ records: KintoneRecord[]; next: boolean }>('GET', 'records/cursor', undefined, `?id=${encodeURIComponent(cursor.id)}`);
      out.push(...page.records);
      if (!page.next) return out;
    }
  } catch (e) {
    await call('DELETE', 'records/cursor', { id: cursor.id }).catch(() => undefined); // 取得途中の失敗でカーソルを残さない（上限 10 個）
    throw e;
  }
}

/** 100 件ずつに分けて登録する。途中で失敗した場合、それ以前のバッチは登録済み（トランザクションは 1 バッチ内のみ）。登録された id を返す。 */
export async function addRecords(o: KintoneOptions, app: number, records: KintoneRecord[]): Promise<string[]> {
  const call = request(o);
  const ids: string[] = [];
  for (let i = 0; i < records.length; i += 100) ids.push(...(await call<{ ids: string[] }>('POST', 'records', { app, records: records.slice(i, i + 100) })).ids);
  return ids;
}
/** 100 件ずつに分けて更新する（id 指定）。 */
export async function updateRecords(o: KintoneOptions, app: number, updates: { id: number | string; record: KintoneRecord; revision?: number }[]): Promise<void> {
  const call = request(o);
  for (let i = 0; i < updates.length; i += 100) await call('PUT', 'records', { app, records: updates.slice(i, i + 100) });
}
