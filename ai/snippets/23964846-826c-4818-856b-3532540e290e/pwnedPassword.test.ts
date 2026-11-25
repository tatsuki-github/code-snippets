import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { assessPassword, checkPwnedPassword, contextIssues, PwnedCheckError } from './pwnedPassword';

const sha1 = (s: string) => createHash('sha1').update(s).digest('hex').toUpperCase();

// 偽の Pwned Passwords API: 漏洩済みとする一覧から、接頭辞に合う行とパディングを返す
const fakeApi = (leaked: Record<string, number>) => {
  const calls: { url: string; headers: Headers }[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    calls.push({ url, headers: new Headers(init?.headers) });
    const prefix = url.slice(-5);
    const lines = Object.entries(leaked)
      .map(([p, n]) => [sha1(p), n] as const)
      .filter(([h]) => h.startsWith(prefix))
      .map(([h, n]) => `${h.slice(5)}:${n}`);
    lines.push('0000000000000000000000000000000000A:0', 'FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF:0'); // パディング
    return new Response(lines.join('\r\n'));
  }) as typeof fetch;
  return { f, calls };
};

describe('checkPwnedPassword', () => {
  it('SHA-1 の先頭 5 文字だけを送り、手元で照合する', async () => {
    const api = fakeApi({ 'P@ssw0rd': 1234, 'correct horse': 3 });
    const r = await checkPwnedPassword('P@ssw0rd', { fetch: api.f });
    expect(r).toEqual({ pwned: true, count: 1234, checked: true });
    expect(api.calls[0]!.url).toBe(`https://api.pwnedpasswords.com/range/${sha1('P@ssw0rd').slice(0, 5)}`);
    expect(api.calls[0]!.url).not.toContain(sha1('P@ssw0rd').slice(5));
    expect(api.calls[0]!.headers.get('add-padding')).toBe('true');
    expect(await checkPwnedPassword('xK9#mQ2$vL7!nB4@', { fetch: api.f })).toEqual({ pwned: false, count: 0, checked: true });
  });
  it('パディングの行（件数 0）は漏洩扱いしない', async () => {
    const f = (async () => new Response(`${sha1('zz').slice(5)}:0`)) as unknown as typeof fetch;
    expect(await checkPwnedPassword('zz', { fetch: f })).toEqual({ pwned: false, count: 0, checked: true });
  });
  it('同じ接頭辞はキャッシュから', async () => {
    const api = fakeApi({ a: 1 });
    const cache = new Map<string, string>();
    await checkPwnedPassword('a', { fetch: api.f, cache });
    await checkPwnedPassword('a', { fetch: api.f, cache });
    expect(api.calls).toHaveLength(1);
  });
  it('API に届かない: 既定は例外、failOpen なら未確認で通す', async () => {
    const down = (async () => new Response('x', { status: 503 })) as unknown as typeof fetch;
    await expect(checkPwnedPassword('a', { fetch: down })).rejects.toThrow(PwnedCheckError);
    expect(await checkPwnedPassword('a', { fetch: down, failOpen: true })).toEqual({ pwned: false, count: 0, checked: false });
    const hang = ((_: string, init?: RequestInit) =>
      new Promise((_r, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))))) as unknown as typeof fetch;
    await expect(checkPwnedPassword('a', { fetch: hang, timeoutMs: 20 })).rejects.toThrow(/届かない/);
  });
});

describe('contextIssues / assessPassword', () => {
  it('よく使われるもの（1337 文字・末尾の数字も含めて）', () => {
    expect(contextIssues('password')).toContain('common');
    expect(contextIssues('P@ssw0rd')).toContain('common');
    expect(contextIssues('Password2026!')).toContain('common');
    expect(contextIssues('ｐａｓｓｗｏｒｄ')).toContain('common'); // 全角
    expect(contextIssues('Sakura-Mochi-7')).toEqual([]);
  });
  it('利用者の情報を含む', () => {
    expect(contextIssues('taro.yamada2026', ['taro.yamada@example.com'])).toContain('contains_user_info');
    expect(contextIssues('MyShopnet!!88', ['山田 太郎', 'shopnet'])).toContain('contains_user_info');
    expect(contextIssues('Blue-Kettle-93', ['taro.yamada@example.com'])).toEqual([]);
  });
  it('繰り返し・連続・短い', () => {
    expect(contextIssues('abcabcabc')).toContain('repetitive');
    expect(contextIssues('aaaaaaab')).toContain('repetitive');
    expect(contextIssues('abcdefgh')).toContain('sequential');
    expect(contextIssues('98765432')).toContain('sequential');
    expect(contextIssues('ab1')).toContain('too_short');
    expect(contextIssues('x1y2z3w4')).toEqual([]);
  });
  it('assessPassword はまとめて判定し、利用者向けの文言を返す', async () => {
    const api = fakeApi({ 'Hunter2-Rocks!': 12 });
    expect(await assessPassword('Hunter2-Rocks!', { fetch: api.f })).toMatchObject({
      ok: false,
      issues: ['pwned'],
      messages: ['過去に漏洩したパスワードです。別のものにしてください'],
      breach: { count: 12 },
    });
    expect((await assessPassword('Blue-Kettle-93', { fetch: api.f })).ok).toBe(true);
    const r = await assessPassword('short', { fetch: api.f });
    expect(r.issues).toEqual(['too_short']);
    expect(api.calls).toHaveLength(2); // 短いものは照会しない
  });
});
