import { describe, expect, it } from 'vitest';
import { checkCsrf, issueCsrfToken, verifyCsrfToken } from './csrfProtection';

const secret = 'x'.repeat(40);
const opts = { secret, allowedOrigins: ['https://app.test'] };
const post = (headers: Record<string, string>, body?: string) => new Request('https://app.test/api', { method: 'POST', headers, body });

describe('CSRF トークン', () => {
  it('同じセッションでだけ検証に通り、改ざん・別セッション・形式違いは拒否', async () => {
    const t = await issueCsrfToken(secret, 's1');
    expect(await verifyCsrfToken(secret, 's1', t)).toBe(true);
    expect(await verifyCsrfToken(secret, 's2', t)).toBe(false);
    expect(await verifyCsrfToken('y'.repeat(40), 's1', t)).toBe(false);
    expect(await verifyCsrfToken(secret, 's1', `${t}x`)).toBe(false);
    expect(await verifyCsrfToken(secret, 's1', `${t}.extra`)).toBe(false);
    expect(await verifyCsrfToken(secret, 's1', null)).toBe(false);
    expect(await verifyCsrfToken(secret, 's1', 'a'.repeat(500))).toBe(false);
    expect(await issueCsrfToken(secret, 's1')).not.toBe(t); // 毎回違う
    await expect(issueCsrfToken('short', 's1')).rejects.toThrow(RangeError);
  });
  it('セッション ID と乱数の境目をずらしても通らない', async () => {
    const t = await issueCsrfToken(secret, 'ab');
    const [nonce, sig] = t.split('.');
    expect(await verifyCsrfToken(secret, 'a', `b:${nonce}.${sig}`)).toBe(false);
  });
});

describe('checkCsrf', () => {
  it('安全なメソッドは通し、cross-site・Origin 違い・null Origin は拒否', async () => {
    expect(await checkCsrf(new Request('https://app.test/'), 's', opts)).toEqual({ ok: true });
    expect(await checkCsrf(post({ 'sec-fetch-site': 'cross-site', origin: 'https://app.test' }), 's', opts)).toEqual({ ok: false, reason: 'cross-site' });
    expect(await checkCsrf(post({ origin: 'https://evil.test' }), 's', opts)).toEqual({ ok: false, reason: 'origin-mismatch' });
    expect(await checkCsrf(post({ origin: 'https://app.test.evil.test' }), 's', opts)).toEqual({ ok: false, reason: 'origin-mismatch' });
    expect(await checkCsrf(post({ origin: 'null' }), 's', opts)).toEqual({ ok: false, reason: 'origin-mismatch' });
    expect(await checkCsrf(post({ 'sec-fetch-site': 'same-site', origin: 'https://app.test' }), 's', { ...opts, rejectSameSite: true })).toEqual({ ok: false, reason: 'cross-site' });
  });
  it('Origin が無ければ Referer で判定し、どちらも無ければ requireOrigin に従う', async () => {
    const t = await issueCsrfToken(secret, 's');
    expect(await checkCsrf(post({ referer: 'https://app.test/page?x=1', 'x-csrf-token': t }), 's', opts)).toEqual({ ok: true });
    expect(await checkCsrf(post({ referer: 'not a url', 'x-csrf-token': t }), 's', opts)).toEqual({ ok: false, reason: 'origin-mismatch' });
    expect(await checkCsrf(post({ 'x-csrf-token': t }), 's', opts)).toEqual({ ok: false, reason: 'origin-missing' });
    expect(await checkCsrf(post({ 'x-csrf-token': t }), 's', { ...opts, requireOrigin: false })).toEqual({ ok: true });
  });
  it('トークンはヘッダーかフォームの _csrf から読み、無い・違うは拒否。skipToken なら Origin だけで通す', async () => {
    const t = await issueCsrfToken(secret, 's');
    const o = { origin: 'https://app.test' };
    expect(await checkCsrf(post(o), 's', opts)).toEqual({ ok: false, reason: 'token-missing' });
    expect(await checkCsrf(post({ ...o, 'x-csrf-token': 'bad.token' }), 's', opts)).toEqual({ ok: false, reason: 'token-invalid' });
    const form = post({ ...o, 'content-type': 'application/x-www-form-urlencoded' }, `amount=1&_csrf=${encodeURIComponent(t)}`);
    expect(await checkCsrf(form, 's', opts)).toEqual({ ok: true });
    expect(await form.text()).toContain('amount=1'); // 本文は後続の処理でも読める
    expect(await checkCsrf(post(o), 's', { ...opts, skipToken: true })).toEqual({ ok: true });
  });
});
