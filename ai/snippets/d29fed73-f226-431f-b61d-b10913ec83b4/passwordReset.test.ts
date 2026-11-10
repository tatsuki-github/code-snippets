
import { describe, expect, it } from 'vitest';
import { checkPasswordPolicy, checkToken, issueToken } from './passwordReset';

describe('passwordReset', () => {
  it('トークン: 照合・期限・使用済み・ハッシュのみ保存', async () => {
    const now = 1_000_000;
    const { token, tokenHash, expiresAt } = await issueToken(60_000, now);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(tokenHash).not.toContain(token);
    expect(await checkToken(token, { tokenHash, expiresAt }, now + 1000)).toEqual({ ok: true });
    expect(await checkToken(token, { tokenHash, expiresAt }, expiresAt)).toEqual({ ok: false, reason: 'expired' });
    expect(await checkToken(token, { tokenHash, expiresAt, usedAt: now }, now + 1)).toEqual({ ok: false, reason: 'used' });
    expect(await checkToken(token + 'x', { tokenHash, expiresAt }, now)).toEqual({ ok: false, reason: 'invalid' });
    expect(await checkToken(token, null, now)).toEqual({ ok: false, reason: 'invalid' });
    expect((await issueToken()).token).not.toBe(token);
  });
  it('パスワードポリシー', () => {
    expect(checkPasswordPolicy('short').ok).toBe(false);
    expect(checkPasswordPolicy('a-long-passphrase-2026').ok).toBe(true);
    expect(checkPasswordPolicy('password1').problems.join()).toContain('よく使われる');
    expect(checkPasswordPolicy('aaaaaaaaaaaa').ok).toBe(false);
    expect(checkPasswordPolicy('taro.yamada-2026!', { email: 'taro.yamada@example.com' }).ok).toBe(false);
    expect(checkPasswordPolicy('ＰａｓｓＷｏｒｄ１').problems.join()).toContain('よく使われる'); // 全角でも検出
    expect(checkPasswordPolicy('x'.repeat(129)).ok).toBe(false);
  });
});
