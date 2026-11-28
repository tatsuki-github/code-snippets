import { describe, expect, it } from 'vitest';
import { SITEVERIFY_URL, verifyCaptcha } from './captchaVerify';

const reply = (json: unknown, status = 200) => (async () => new Response(JSON.stringify(json), { status })) as unknown as typeof fetch;
const base = { provider: 'turnstile' as const, secret: 's' };

describe('captchaVerify', () => {
  it('成功。送るのは secret・response・remoteip で、宛先はプロバイダごとの siteverify', async () => {
    let seen: { url: string; body: string } | undefined;
    const f = (async (url: string, init: RequestInit) => {
      seen = { url, body: String(init.body) };
      return new Response(JSON.stringify({ success: true, hostname: 'a.com' }));
    }) as unknown as typeof fetch;
    const r = await verifyCaptcha('tok', { ...base, remoteIp: '1.2.3.4', fetchImpl: f });
    expect(r).toMatchObject({ ok: true, hostname: 'a.com' });
    expect(seen!.url).toBe(SITEVERIFY_URL.turnstile);
    expect(new URLSearchParams(seen!.body).get('remoteip')).toBe('1.2.3.4');
    expect(new URLSearchParams(seen!.body).get('response')).toBe('tok');
  });
  it('トークン無し・長すぎるものは通信せずに拒否', async () => {
    const f = (async () => { throw new Error('呼ばれない'); }) as unknown as typeof fetch;
    expect(await verifyCaptcha('', { ...base, fetchImpl: f })).toEqual({ ok: false, reason: 'missing_token' });
    expect(await verifyCaptcha(null, { ...base, fetchImpl: f })).toEqual({ ok: false, reason: 'missing_token' });
    expect(await verifyCaptcha('x'.repeat(5000), { ...base, fetchImpl: f })).toEqual({ ok: false, reason: 'missing_token' });
  });
  it('success:false は rejected とエラーコード', async () => {
    const r = await verifyCaptcha('t', { ...base, fetchImpl: reply({ success: false, 'error-codes': ['timeout-or-duplicate'] }) });
    expect(r).toEqual({ ok: false, reason: 'rejected', errorCodes: ['timeout-or-duplicate'] });
  });
  it('ホスト名・アクション・スコアの不一致を拒否（ホスト名は大文字小文字を区別しない）', async () => {
    const ok = { success: true, hostname: 'WWW.Example.com', action: 'login', score: 0.9 };
    expect((await verifyCaptcha('t', { ...base, expectedHostname: 'www.example.com', fetchImpl: reply(ok) })).ok).toBe(true);
    expect(await verifyCaptcha('t', { ...base, expectedHostname: 'evil.com', fetchImpl: reply(ok) })).toMatchObject({ reason: 'hostname_mismatch' });
    expect(await verifyCaptcha('t', { ...base, expectedAction: 'signup', fetchImpl: reply(ok) })).toMatchObject({ reason: 'action_mismatch' });
    expect(await verifyCaptcha('t', { ...base, fetchImpl: reply({ ...ok, score: 0.3 }) })).toMatchObject({ reason: 'low_score' });
    expect((await verifyCaptcha('t', { ...base, minScore: 0.2, fetchImpl: reply({ ...ok, score: 0.3 }) })).ok).toBe(true);
    // 期待するホスト名があるのに応答に無いときも拒否
    expect(await verifyCaptcha('t', { ...base, expectedHostname: 'a.com', fetchImpl: reply({ success: true }) })).toMatchObject({ reason: 'hostname_mismatch' });
  });
  it('HTTP エラー・例外・壊れた応答は閉じる', async () => {
    expect(await verifyCaptcha('t', { ...base, fetchImpl: reply({}, 500) })).toEqual({ ok: false, reason: 'network' });
    const boom = (async () => { throw new Error('x'); }) as unknown as typeof fetch;
    expect(await verifyCaptcha('t', { ...base, fetchImpl: boom })).toEqual({ ok: false, reason: 'network' });
    expect(await verifyCaptcha('t', { ...base, fetchImpl: reply({ foo: 1 }) })).toEqual({ ok: false, reason: 'bad_response' });
    expect(await verifyCaptcha('t', { ...base, fetchImpl: reply(null) })).toEqual({ ok: false, reason: 'bad_response' });
  });
  it('secret が空なら例外', async () => {
    await expect(verifyCaptcha('t', { provider: 'recaptcha', secret: '' })).rejects.toThrow();
  });
});
