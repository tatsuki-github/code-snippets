import { describe, expect, it } from 'vitest';
import { problem, problemResponse, problemType, readProblem, toProblem, validationProblem } from './problemDetails';

describe('problem', () => {
  it('about:blank は title を HTTP の理由句にし、独自 type は指定の title を使う', () => {
    expect(problem(404, { title: '無視される' })).toEqual({ type: 'about:blank', title: 'Not Found', status: 404 });
    const conflict = problemType('https://x.test/p/dup', '登録済みです', 409);
    expect(conflict('メールアドレスは使われています', { field: 'email' })).toEqual({ type: 'https://x.test/p/dup', title: '登録済みです', status: 409, detail: 'メールアドレスは使われています', field: 'email' });
    expect(validationProblem([{ pointer: '/a', message: 'm' }])).toMatchObject({ status: 422, errors: [{ pointer: '/a', message: 'm' }] });
    expect(() => problem(200)).toThrow(RangeError);
    expect(() => problem(600)).toThrow(RangeError);
  });
});

describe('toProblem', () => {
  it('expose: true の例外だけ内容を出し、それ以外は 500 にして隠す', () => {
    const exposed = Object.assign(new Error('Idempotency-Key was reused'), { status: 422, expose: true, code: 'idempotency_key_reused' });
    expect(toProblem(exposed)).toMatchObject({ status: 422, detail: 'Idempotency-Key was reused', code: 'idempotency_key_reused' });
    const secret = Object.assign(new Error('password authentication failed for user "admin"'), { status: 400 }); // expose なし
    const p = toProblem(secret, { traceId: 't-1', instance: '/orders' });
    expect(p).toMatchObject({ status: 500, title: 'Internal Server Error', traceId: 't-1', instance: '/orders' });
    expect(JSON.stringify(p)).not.toContain('password');
    expect(toProblem('string thrown').status).toBe(500);
    expect(toProblem(null).status).toBe(500);
    expect(toProblem({ expose: true, status: 'abc', message: 'x' }).status).toBe(500);
  });

  it('retryAfterMs は秒に切り上げ、Response の Retry-After に出す', async () => {
    const busy = Object.assign(new Error('busy'), { status: 503, expose: true, retryAfterMs: 1200 });
    const res = problemResponse(toProblem(busy));
    expect(res.status).toBe(503);
    expect(res.headers.get('retry-after')).toBe('2');
    expect(res.headers.get('content-type')).toBe('application/problem+json; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toMatchObject({ status: 503, retryAfter: 2 });
  });
});

describe('readProblem', () => {
  it('problem+json を読み、そうでない応答・壊れた JSON は status から作る', async () => {
    const ok = await readProblem(problemResponse(validationProblem([{ pointer: '/x', message: 'bad' }])));
    expect(ok.errors).toEqual([{ pointer: '/x', message: 'bad' }]);
    expect(await readProblem(new Response('<html>', { status: 502, headers: { 'content-type': 'text/html' } }))).toEqual({ type: 'about:blank', title: 'Bad Gateway', status: 502 });
    expect((await readProblem(new Response('{bad', { status: 400, headers: { 'content-type': 'application/problem+json' } }))).title).toBe('Bad Request');
    expect((await readProblem(new Response(JSON.stringify({ status: 999, title: 'x' }), { status: 409, headers: { 'content-type': 'application/problem+json' } }))).status).toBe(409);
  });
});
