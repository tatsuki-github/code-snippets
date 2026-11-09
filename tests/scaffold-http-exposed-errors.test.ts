import { describe, expect, it, vi } from 'vitest';
import { createApp, HttpError, isExposedClientError } from '../scripts/catalog/scaffold-library/httpApp';
import { IdempotencyConflictError } from '../scripts/catalog/scaffold-library/sqliteIdempotency';
import { IdempotencyConflictError as MemoryConflict } from '../scripts/catalog/biz-library/idempotency';

class Exposed extends Error { status = 409; code = 'busy'; expose = true as const; }
class Unmarked extends Error { status = 422; }
describe('httpApp: expose を名乗る 4xx の例外', () => {
  const build = (thrown: unknown, onError = vi.fn()) => {
    const app = createApp({ onError });
    app.get('/x', () => { throw thrown; });
    return { app, onError };
  };
  const call = async (thrown: unknown) => { const b = build(thrown); const r = await b.app.fetch(new Request('http://localhost/x')); return { status: r.status, body: await r.json(), onError: b.onError }; };
  it('冪等性キーの再利用(SQLite 版・メモリ版)は 500 ではなく 422 で、コードとメッセージを返す', async () => {
    for (const E of [IdempotencyConflictError, MemoryConflict]) {
      const r = await call(new E());
      expect(r.status).toBe(422);
      expect(r.body.error).toMatchObject({ code: 'idempotency_key_reused', message: expect.stringContaining('Idempotency-Key') });
      expect(r.onError).not.toHaveBeenCalled();
    }
  });
  it('expose: true の任意の 4xx 例外はその status で返る。名乗らない例外(status だけ持つ)は 500 のまま内部の文言を返さない', async () => {
    expect(await call(new Exposed('混み合っています'))).toMatchObject({ status: 409, body: { error: { code: 'busy', message: '混み合っています' } } });
    const u = await call(new Unmarked('secret detail'));
    expect(u.status).toBe(500);
    expect(JSON.stringify(u.body)).not.toContain('secret');
    expect(u.onError).toHaveBeenCalled();
  });
  it('5xx の status を名乗る例外や HttpError 以外の status は expose にならない', () => {
    const e = Object.assign(new Error('x'), { status: 502, expose: true });
    expect(isExposedClientError(e)).toBe(false);
    expect(isExposedClientError(Object.assign(new Error('x'), { status: 404.5, expose: true }))).toBe(false);
    expect(isExposedClientError({ status: 404, expose: true, message: 'not an Error' })).toBe(false);
    expect(isExposedClientError(new HttpError(404, 'x'))).toBe(false); // HttpError は従来の分岐で処理される
  });
});
