import { describe, expect, it } from 'vitest';
import { convertValue, DatabricksSqlError, query, toParameters, type DbxSqlConfig, type SqlParams } from './databricksSql';

type Call = { method: string; path: string; body?: Record<string, unknown>; auth: string | null };
function mock(responses: (Response | ((call: Call) => Response))[]) {
  const calls: Call[] = [];
  const sleeps: number[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const call: Call = { method: init?.method ?? 'GET', path: url.pathname + url.search, body: init?.body ? JSON.parse(String(init.body)) : undefined, auth: new Headers(init?.headers).get('authorization') };
    calls.push(call);
    const next = responses.shift();
    if (!next) throw new Error(`想定外の呼び出し: ${call.method} ${call.path}`);
    return typeof next === 'function' ? next(call) : next;
  }) as typeof fetch;
  const config: DbxSqlConfig = { host: 'https://adb-1.2.azuredatabricks.net/', token: 'tok', warehouseId: 'abc123', catalog: 'prod_sales', schema: 'gold', fetchImpl, sleep: async (ms) => { sleeps.push(ms); } };
  return { config, calls, sleeps };
}
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers });
const columns = [{ name: 'n', type_name: 'BIGINT', position: 1 }, { name: 'd', type_name: 'DATE', position: 0 }, { name: 'amount', type_name: 'DECIMAL', position: 2 }, { name: 'ok', type_name: 'BOOLEAN', position: 3 }];
const done = (data: (string | null)[][], extra: object = {}) => ({ statement_id: 'st-1', status: { state: 'SUCCEEDED' }, manifest: { schema: { columns }, truncated: false }, result: { data_array: data }, ...extra });

describe('databricksSql', () => {
  it('実行の要求: パラメーター・カタログ・一括取得の指定を送り、型に合わせて値を直す', async () => {
    const m = mock([json(done([['2026-04-01', '12', '1234567.89', 'true'], ['2026-04-02', null, '9007199254740993.5', 'false']]))]);
    const result = await query(m.config, 'SELECT d, n, amount, ok FROM t WHERE d >= :from AND shop = :shop', { from: { value: '2026-04-01', type: 'DATE' }, shop: "熊本'; DROP TABLE t; --" }, { rowLimit: 100 });
    expect(m.calls).toHaveLength(1);
    expect(m.calls[0]).toMatchObject({ method: 'POST', path: '/api/2.0/sql/statements', auth: 'Bearer tok' });
    expect(m.calls[0]!.body).toEqual({
      warehouse_id: 'abc123', statement: 'SELECT d, n, amount, ok FROM t WHERE d >= :from AND shop = :shop', catalog: 'prod_sales', schema: 'gold',
      parameters: [{ name: 'from', value: '2026-04-01', type: 'DATE' }, { name: 'shop', value: "熊本'; DROP TABLE t; --", type: 'STRING' }], // 値は文に連結されない
      wait_timeout: '10s', on_wait_timeout: 'CONTINUE', disposition: 'INLINE', format: 'JSON_ARRAY', row_limit: 100,
    });
    expect(result).toEqual({
      statementId: 'st-1', truncated: false,
      columns: [{ name: 'd', type: 'DATE' }, { name: 'n', type: 'BIGINT' }, { name: 'amount', type: 'DECIMAL' }, { name: 'ok', type: 'BOOLEAN' }], // position の順
      rows: [{ d: '2026-04-01', n: 12, amount: '1234567.89', ok: true }, { d: '2026-04-02', n: null, amount: '9007199254740993.5', ok: false }],
    });
  });

  it('完了まで待ち、分割された結果をすべて読む', async () => {
    const pending = { statement_id: 'st-1', status: { state: 'PENDING' } };
    const m = mock([
      json(pending), json({ ...pending, status: { state: 'RUNNING' } }),
      json(done([['2026-04-01', '1', '1', 'true']], { result: { data_array: [['2026-04-01', '1', '1', 'true']], next_chunk_internal_link: '/api/2.0/sql/statements/st-1/result/chunks/1' } })),
      json({ data_array: [['2026-04-02', '2', '2', 'true']], next_chunk_internal_link: '/api/2.0/sql/statements/st-1/result/chunks/2' }),
      json({ data_array: [['2026-04-03', '3', '3', 'true']] }),
    ]);
    const result = await query<{ n: number }>(m.config, 'SELECT 1');
    expect(result.rows.map((r) => r.n)).toEqual([1, 2, 3]);
    expect(m.calls.map((c) => `${c.method} ${c.path}`)).toEqual(['POST /api/2.0/sql/statements', 'GET /api/2.0/sql/statements/st-1', 'GET /api/2.0/sql/statements/st-1', 'GET /api/2.0/sql/statements/st-1/result/chunks/1', 'GET /api/2.0/sql/statements/st-1/result/chunks/2']);
    expect(m.sleeps).toEqual([500, 1000]); // 間隔を広げながら待つ
  });

  it('失敗・取り消し・時間切れ（取り消しを送る）', async () => {
    const failed = mock([json({ statement_id: 'st-1', status: { state: 'FAILED', error: { error_code: 'BAD_REQUEST', message: 'TABLE_OR_VIEW_NOT_FOUND' } } })]);
    await expect(query(failed.config, 'SELECT 1')).rejects.toMatchObject({ code: 'failed', detail: { errorCode: 'BAD_REQUEST', statementId: 'st-1' }, message: expect.stringContaining('TABLE_OR_VIEW_NOT_FOUND') });
    await expect(query(mock([json({ statement_id: 'st-1', status: { state: 'CANCELED' } })]).config, 'SELECT 1')).rejects.toMatchObject({ code: 'canceled' });
    const slow = mock([json({ statement_id: 'st-1', status: { state: 'RUNNING' } }), json({})]);
    await expect(query(slow.config, 'SELECT 1', {}, { timeoutMs: -1 })).rejects.toMatchObject({ code: 'timeout' });
    expect(slow.calls.map((c) => `${c.method} ${c.path}`)).toEqual(['POST /api/2.0/sql/statements', 'POST /api/2.0/sql/statements/st-1/cancel']);
  });

  it('HTTP エラー: 429 / 503 は待って再試行し、それ以外は内容つきで例外にする', async () => {
    const retry = mock([json({}, 429, { 'retry-after': '2' }), json({}, 503), json(done([]))]);
    expect((await query(retry.config, 'SELECT 1')).rows).toEqual([]);
    expect(retry.sleeps).toEqual([2000, 1000]);
    const denied = mock([json({ error_code: 'PERMISSION_DENIED', message: 'no access' }, 403)]);
    await expect(query(denied.config, 'SELECT 1')).rejects.toMatchObject({ code: 'http', detail: { status: 403, errorCode: 'PERMISSION_DENIED' } });
    const always = mock(Array.from({ length: 5 }, () => json({}, 429)));
    await expect(query(always.config, 'SELECT 1')).rejects.toMatchObject({ code: 'http', detail: { status: 429 } });
    expect(always.calls).toHaveLength(5);
    await expect(query(mock([new Response('<html>', { status: 200 })]).config, 'SELECT 1')).rejects.toMatchObject({ code: 'protocol' });
    await expect(query(mock([json({ status: { state: 'SUCCEEDED' } })]).config, 'SELECT 1')).rejects.toMatchObject({ code: 'protocol' });
  });

  it('次の結果の場所は、同じ実行のパスだけをたどる', async () => {
    for (const link of ['https://evil.example/steal', '/api/2.0/sql/statements/other/result/chunks/1', '/api/2.0/token/list']) {
      const m = mock([json(done([], { result: { data_array: [], next_chunk_internal_link: link } }))]);
      await expect(query(m.config, 'SELECT 1')).rejects.toMatchObject({ code: 'protocol' });
      expect(m.calls).toHaveLength(1);
    }
    const loop = mock([json(done([], { result: { next_chunk_internal_link: '/api/2.0/sql/statements/st-1/result/chunks/1' } })), json({ next_chunk_internal_link: '/api/2.0/sql/statements/st-1/result/chunks/1' })]);
    await expect(query(loop.config, 'SELECT 1')).rejects.toMatchObject({ code: 'protocol' });
  });

  it('トークンは毎回取得し、設定の誤りは呼び出す前に例外にする', async () => {
    let n = 0;
    const m = mock([json({ statement_id: 'st-1', status: { state: 'PENDING' } }), json(done([]))]);
    await query({ ...m.config, token: async () => `tok-${++n}` }, 'SELECT 1');
    expect(m.calls.map((c) => c.auth)).toEqual(['Bearer tok-1', 'Bearer tok-2']);
    const bad: [Partial<DbxSqlConfig>, string][] = [[{ host: 'http://adb.example.com' }, 'SELECT 1'], [{ host: 'not a url' }, 'SELECT 1'], [{ host: 'https://user:pass@adb.example.com' }, 'SELECT 1'], [{ warehouseId: '' }, 'SELECT 1'], [{ warehouseId: 'a/b' }, 'SELECT 1'], [{ catalog: 'a.b' }, 'SELECT 1'], [{ schema: 'x; DROP' }, 'SELECT 1'], [{ token: '' }, 'SELECT 1'], [{}, '  ']];
    for (const [patch, statement] of bad) {
      const c = mock([]);
      await expect(query({ ...c.config, ...patch }, statement)).rejects.toBeInstanceOf(DatabricksSqlError);
      expect(c.calls).toHaveLength(0);
    }
    await expect(query(mock([]).config, 'SELECT 1', {}, { rowLimit: 0 })).rejects.toMatchObject({ code: 'config' });
  });

  it('パラメーターと値の変換', () => {
    expect(toParameters({ a: 1, b: 1.5, c: true, d: null, e: 'x', f: new Date('2026-04-01T00:00:00Z'), g: { value: '12.30', type: 'DECIMAL(10,2)' }, h: { value: null, type: 'DATE' } })).toEqual([
      { name: 'a', value: '1', type: 'BIGINT' }, { name: 'b', value: '1.5', type: 'DOUBLE' }, { name: 'c', value: 'true', type: 'BOOLEAN' }, { name: 'd', value: null, type: 'STRING' }, { name: 'e', value: 'x', type: 'STRING' },
      { name: 'f', value: '2026-04-01T00:00:00.000Z', type: 'TIMESTAMP' }, { name: 'g', value: '12.30', type: 'DECIMAL(10,2)' }, { name: 'h', value: null, type: 'DATE' },
    ]);
    const invalid: SqlParams[] = [{ 'a b': 1 }, { a: NaN }, { a: new Date('x') }, { a: { value: 1, type: 'INT); DROP' } }, { a: {} as never }];
    for (const params of invalid) expect(() => toParameters(params)).toThrow(DatabricksSqlError);
    expect([convertValue('42', 'INT'), convertValue('9007199254740993', 'BIGINT'), convertValue('1.5', 'DOUBLE'), convertValue('NaN', 'DOUBLE'), convertValue('false', 'BOOLEAN'), convertValue('0.10', 'DECIMAL'), convertValue(null, 'INT'), convertValue('2026-04-01', 'DATE')]).toEqual([42, '9007199254740993', 1.5, NaN, false, '0.10', null, '2026-04-01']);
  });
});
