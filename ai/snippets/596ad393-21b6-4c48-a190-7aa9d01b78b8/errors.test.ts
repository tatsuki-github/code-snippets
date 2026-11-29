import { describe, expect, it, vi } from 'vitest';
import { AppError, assertNever, attempt, err, ok, toErrorResponse } from './errors';

describe('errors', () => {
  it('AppError は種類に応じた HTTP ステータスを持つ', () => {
    expect(AppError.badRequest('x').status).toBe(400);
    expect(AppError.unauthorized().status).toBe(401);
    expect(AppError.forbidden().status).toBe(403);
    expect(AppError.notFound().status).toBe(404);
    expect(AppError.conflict('x').status).toBe(409);
    expect(new AppError('unprocessable', 'x').status).toBe(422);
    expect(new AppError('rate_limited', 'x').status).toBe(429);
    expect(AppError.notFound()).toMatchObject({ name: 'AppError', code: 'not_found', message: '見つかりません' });
    expect(AppError.badRequest('x') instanceof Error).toBe(true);
  });
  it('4xx の AppError は、メッセージ・詳細・リクエスト ID つきで返す', () => {
    expect(toErrorResponse(AppError.badRequest('入力が不正', { field: 'name' }), { requestId: 'r1' })).toEqual({
      status: 400, body: { error: { code: 'bad_request', message: '入力が不正', details: { field: 'name' }, requestId: 'r1' } },
    });
  });
  it('想定外の例外は、内容を利用者へ返さず固定文言の 500 にし、元の例外はログ用の関数へ渡す', () => {
    const onUnexpected = vi.fn();
    const boom = new Error('DB password=secret');
    const r = toErrorResponse(boom, { requestId: 'r2', onUnexpected });
    expect(r).toEqual({ status: 500, body: { error: { code: 'internal', message: 'サーバーエラーが発生しました', requestId: 'r2' } } });
    expect(JSON.stringify(r)).not.toContain('secret');
    expect(onUnexpected).toHaveBeenCalledWith(boom);
  });
  it('5xx の AppError も詳細を隠す。4xx ではログ用の関数を呼ばない', () => {
    const onUnexpected = vi.fn();
    const r = toErrorResponse(new AppError('internal', '内部の事情', { sql: 'x' }), { onUnexpected });
    expect(r.status).toBe(500);
    expect(JSON.stringify(r)).not.toContain('内部の事情');
    expect(onUnexpected).toHaveBeenCalledTimes(1);
    toErrorResponse(AppError.notFound(), { onUnexpected });
    expect(onUnexpected).toHaveBeenCalledTimes(1);
  });
  it('Error 以外が投げられても 500 にする', () => {
    expect(toErrorResponse('string thrown').status).toBe(500);
    expect(toErrorResponse(undefined).status).toBe(500);
  });
  it('Result 型: ok / err と、attempt による例外の変換（Error 以外は Error に包む）', async () => {
    expect(ok(1)).toEqual({ ok: true, value: 1 });
    expect(err('e')).toEqual({ ok: false, error: 'e' });
    expect(await attempt(async () => 5)).toEqual({ ok: true, value: 5 });
    const failed = await attempt(async () => { throw new Error('x'); });
    expect(failed.ok).toBe(false);
    if (!failed.ok) expect(failed.error.message).toBe('x');
    const wrapped = await attempt(async () => { throw 'plain'; });
    if (!wrapped.ok) expect(wrapped.error).toBeInstanceOf(Error);
    if (!wrapped.ok) expect(wrapped.error.message).toBe('plain');
  });
  it('assertNever は到達したら例外', () => {
    expect(() => assertNever('x' as never)).toThrow('unexpected value: "x"');
  });
});
