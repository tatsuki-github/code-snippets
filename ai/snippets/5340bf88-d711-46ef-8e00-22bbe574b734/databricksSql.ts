/**
 * Databricks SQL（SQL ウェアハウス）へ、アプリやバッチから問い合わせるクライアント（Statement Execution API 2.0）。
 * 名前つきパラメーター（:name）で値を渡し、完了まで待ち、分割された結果をすべて読み、型に合わせて値を直す。
 * 管理画面や API サーバーから gold 層の集計を読む用途。Web 標準 API（fetch）だけで動く（Node / Workers / Deno）。
 * 値は必ずパラメーターで渡す（SQL の文字列に連結しない）。表名や列名はパラメーターにできないので、固定の文字列だけを使う。
 * 結果は一括（INLINE・最大 25 MiB）で受け取る。大きな結果の取り出し（EXTERNAL_LINKS）・ストリーミングは扱わない。
 */
export type DbxSqlConfig = {
  /** ワークスペースの URL（https://adb-xxxx.azuredatabricks.net など）。 */
  host: string;
  /** アクセストークン、またはトークンを返す関数（OAuth の更新に対応するため）。 */
  token: string | (() => string | Promise<string>);
  warehouseId: string;
  catalog?: string;
  schema?: string;
  fetchImpl?: typeof fetch;
  /** 待機の差し替え（テスト用）。 */
  sleep?: (ms: number) => Promise<void>;
};
export type SqlValue = string | number | boolean | Date | null;
export type SqlParams = Record<string, SqlValue | { value: SqlValue; type: string }>;
export type QueryOptions = {
  /** 全体の制限時間（既定 120 秒）。超えたら取り消して例外にする。 */
  timeoutMs?: number;
  /** 返す行数の上限。超えた場合は truncated が true になる。 */
  rowLimit?: number;
  signal?: AbortSignal;
};
export type Column = { name: string; type: string };
export type QueryResult<T = Record<string, unknown>> = { statementId: string; columns: Column[]; rows: T[]; truncated: boolean };

export class DatabricksSqlError extends Error {
  constructor(
    message: string,
    readonly code: 'http' | 'failed' | 'canceled' | 'timeout' | 'config' | 'protocol',
    readonly detail: { status?: number; errorCode?: string; statementId?: string } = {},
  ) {
    super(message);
    this.name = 'DatabricksSqlError';
  }
}

const NAME = /^[A-Za-z_][A-Za-z0-9_]{0,254}$/;
const TERMINAL = new Set(['SUCCEEDED', 'FAILED', 'CANCELED', 'CLOSED']);
const INTEGER_TYPES = new Set(['BYTE', 'TINYINT', 'SHORT', 'SMALLINT', 'INT', 'INTEGER', 'LONG', 'BIGINT']);

function baseUrl(host: string): string {
  let url: URL;
  try {
    url = new URL(host);
  } catch {
    throw new DatabricksSqlError('host は https:// で始まる URL にしてください', 'config');
  }
  if (url.protocol !== 'https:' || url.username || url.password) throw new DatabricksSqlError('host は https:// の URL（認証情報なし）にしてください', 'config');
  return url.origin;
}

/** パラメーターを API の形式にする。型を省略した場合は、値から決める（整数は BIGINT、小数は DOUBLE、Date は TIMESTAMP）。 */
export function toParameters(params: SqlParams = {}): { name: string; value: string | null; type: string }[] {
  return Object.entries(params).map(([name, raw]) => {
    if (!NAME.test(name)) throw new DatabricksSqlError(`パラメーター名が不正です: ${name}`, 'config');
    const explicit = typeof raw === 'object' && raw !== null && !(raw instanceof Date);
    const value = explicit ? raw.value : raw;
    let type = explicit ? raw.type : undefined;
    if (type !== undefined && !/^[A-Za-z]+(\(\d+(,\s*\d+)?\))?$/.test(type)) throw new DatabricksSqlError(`パラメーターの型が不正です: ${type}`, 'config');
    let text: string | null;
    if (value === null) { text = null; type ??= 'STRING'; }
    else if (value instanceof Date) {
      if (Number.isNaN(value.getTime())) throw new DatabricksSqlError(`パラメーター ${name} の日時が不正です`, 'config');
      text = value.toISOString(); type ??= 'TIMESTAMP';
    } else if (typeof value === 'number') {
      if (!Number.isFinite(value)) throw new DatabricksSqlError(`パラメーター ${name} が有限の数値ではありません`, 'config');
      text = String(value); type ??= Number.isInteger(value) ? 'BIGINT' : 'DOUBLE';
    } else if (typeof value === 'boolean') { text = String(value); type ??= 'BOOLEAN'; }
    else if (typeof value === 'string') { text = value; type ??= 'STRING'; }
    else throw new DatabricksSqlError(`パラメーター ${name} の値が未対応です`, 'config');
    return { name, value: text, type };
  });
}

/** 結果の文字列を、列の型に合わせて直す。BIGINT は安全な整数の範囲なら number、超える場合と DECIMAL は文字列のまま（桁落ちさせない）。 */
export function convertValue(value: string | null, type: string): unknown {
  if (value === null) return null;
  const t = type.toUpperCase();
  if (INTEGER_TYPES.has(t)) { const n = Number(value); return Number.isSafeInteger(n) ? n : value; }
  if (t === 'FLOAT' || t === 'DOUBLE') return value === 'NaN' ? NaN : value === 'Infinity' ? Infinity : value === '-Infinity' ? -Infinity : Number(value);
  if (t === 'BOOLEAN') return value === 'true';
  return value; // STRING / DECIMAL / DATE / TIMESTAMP / 複合型（JSON 文字列）はそのまま
}

type StatementResponse = {
  statement_id?: string;
  status?: { state?: string; error?: { error_code?: string; message?: string } };
  manifest?: { schema?: { columns?: { name?: string; type_name?: string; type_text?: string; position?: number }[] }; truncated?: boolean };
  result?: Chunk;
};
type Chunk = { data_array?: (string | null)[][]; next_chunk_internal_link?: string };

/** SQL を実行し、すべての行を返す。失敗・取り消し・時間切れは DatabricksSqlError。 */
export async function query<T = Record<string, unknown>>(config: DbxSqlConfig, statement: string, params: SqlParams = {}, options: QueryOptions = {}): Promise<QueryResult<T>> {
  const origin = baseUrl(config.host);
  if (!config.warehouseId || !/^[A-Za-z0-9]+$/.test(config.warehouseId)) throw new DatabricksSqlError('warehouseId が不正です', 'config');
  if (!statement.trim()) throw new DatabricksSqlError('statement が空です', 'config');
  for (const [k, v] of [['catalog', config.catalog], ['schema', config.schema]] as const) if (v !== undefined && !NAME.test(v)) throw new DatabricksSqlError(`${k} が不正です: ${v}`, 'config');
  if (options.rowLimit !== undefined && (!Number.isInteger(options.rowLimit) || options.rowLimit < 1)) throw new DatabricksSqlError('rowLimit は 1 以上の整数にしてください', 'config');
  const timeoutMs = options.timeoutMs ?? 120_000;
  const fetchImpl = config.fetchImpl ?? fetch;
  const sleep = config.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const started = Date.now();
  let statementId: string | undefined;

  const call = async (method: 'GET' | 'POST', path: string, body?: unknown): Promise<unknown> => {
    for (let attempt = 0; ; attempt++) {
      const token = typeof config.token === 'function' ? await config.token() : config.token;
      if (!token) throw new DatabricksSqlError('token が空です', 'config');
      const response = await fetchImpl(origin + path, { method, headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body), signal: options.signal });
      // 429 / 503 は一時的な混雑。POST（実行の開始）は、受け付けられていない場合だけ再試行する
      if ((response.status === 429 || response.status === 503) && attempt < 4) {
        const retryAfter = Number(response.headers.get('retry-after'));
        await sleep(Math.min(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 500 * 2 ** attempt, 10_000));
        continue;
      }
      const text = await response.text();
      let json: unknown;
      try { json = text ? JSON.parse(text) : {}; } catch { json = undefined; }
      if (!response.ok) {
        const e = (json ?? {}) as { error_code?: string; message?: string };
        throw new DatabricksSqlError(`Databricks SQL の呼び出しに失敗しました（HTTP ${response.status}）${e.message ? `: ${e.message}` : ''}`, 'http', { status: response.status, errorCode: e.error_code, statementId });
      }
      if (json === undefined || typeof json !== 'object' || json === null) throw new DatabricksSqlError('応答を JSON として読めません', 'protocol', { statementId });
      return json;
    }
  };
  const cancel = async () => { if (statementId) await call('POST', `/api/2.0/sql/statements/${statementId}/cancel`).catch(() => undefined); };

  try {
    let res = (await call('POST', '/api/2.0/sql/statements', {
      warehouse_id: config.warehouseId, statement, parameters: toParameters(params), catalog: config.catalog, schema: config.schema,
      wait_timeout: '10s', on_wait_timeout: 'CONTINUE', disposition: 'INLINE', format: 'JSON_ARRAY', row_limit: options.rowLimit,
    })) as StatementResponse;
    statementId = res.statement_id;
    if (!statementId || !/^[A-Za-z0-9-]+$/.test(statementId)) throw new DatabricksSqlError('statement_id がありません', 'protocol');
    for (let wait = 500; !TERMINAL.has(res.status?.state ?? ''); wait = Math.min(wait * 2, 5_000)) {
      if (Date.now() - started > timeoutMs) { await cancel(); throw new DatabricksSqlError(`${timeoutMs} ミリ秒以内に完了しませんでした（取り消しました）`, 'timeout', { statementId }); }
      await sleep(wait);
      res = (await call('GET', `/api/2.0/sql/statements/${statementId}`)) as StatementResponse;
    }
    const state = res.status?.state;
    if (state !== 'SUCCEEDED') {
      const e = res.status?.error;
      throw new DatabricksSqlError(`SQL の実行が${state === 'FAILED' ? '失敗しました' : '取り消されました'}${e?.message ? `: ${e.message}` : ''}`, state === 'FAILED' ? 'failed' : 'canceled', { errorCode: e?.error_code, statementId });
    }
    const columns: Column[] = [...(res.manifest?.schema?.columns ?? [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0)).map((c) => ({ name: String(c.name), type: String(c.type_name ?? 'STRING') }));
    const rows: T[] = [];
    const seen = new Set<string>();
    for (let chunk: Chunk | undefined = res.result; chunk; ) {
      for (const row of chunk.data_array ?? []) rows.push(Object.fromEntries(columns.map((c, i) => [c.name, convertValue(row[i] ?? null, c.type)])) as T);
      const next = chunk.next_chunk_internal_link;
      if (!next) break;
      // 次の分割のパスは、同じ実行のものだけをたどる（応答に書かれた任意の URL を呼ばない）
      if (!next.startsWith(`/api/2.0/sql/statements/${statementId}/`) || seen.has(next)) throw new DatabricksSqlError('次の結果の場所が不正です', 'protocol', { statementId });
      seen.add(next);
      chunk = (await call('GET', next)) as Chunk;
    }
    return { statementId, columns, rows, truncated: res.manifest?.truncated === true };
  } catch (error) {
    if (options.signal?.aborted) await cancel(); // 呼び出し側が中止したら、ウェアハウス側の実行も止める
    throw error;
  }
}
