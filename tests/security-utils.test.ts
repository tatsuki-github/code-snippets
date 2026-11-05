import { describe, expect, it } from 'vitest';
import { loadSnippetModule } from './ui/snippet-modules';

// 案件でそのまま使われやすいセキュリティ系ユーティリティを、攻撃的な入力で検証する（登録済みコードを直接 import）。
describe('外部URLのSSRF検査', async () => {
  const m = await loadSnippetModule<any>('外部URLのSSRF検査', 'outboundUrlSafety.ts');
  const blocked = [
    'http://localhost/', 'http://LOCALHOST./', 'http://127.0.0.1/', 'http://127.1/', 'http://2130706433/', 'http://0x7f000001/', 'http://0177.0.0.1/',
    'http://10.0.0.1/', 'http://172.16.0.1/', 'http://172.31.255.255/', 'http://192.168.1.1/', 'http://169.254.169.254/latest/meta-data/', 'http://100.64.0.1/',
    'http://0.0.0.0/', 'http://[::1]/', 'http://[::]/', 'http://[::ffff:127.0.0.1]/', 'http://[::ffff:7f00:1]/', 'http://[fe80::1]/', 'http://[fd00::1]/', 'http://[fc00::1]/',
    'http://metadata.google.internal/', 'http://foo.internal/', 'http://printer.local/', 'http://a.localhost/',
    'http://user:pass@example.com/', 'ftp://example.com/', 'file:///etc/passwd', 'javascript:alert(1)', 'gopher://example.com/',
    // 予約・マルチキャスト・テスト用レンジ
    'http://224.0.0.1/', 'http://240.0.0.1/', 'http://255.255.255.255/', 'http://198.18.0.1/', 'http://192.0.2.1/', 'http://198.51.100.1/', 'http://203.0.113.1/', 'http://192.0.0.1/',
    'http://[ff02::1]/', 'http://[64:ff9b::7f00:1]/', 'http://[2002:7f00:1::]/', 'http://[::127.0.0.1]/',
  ];
  for (const url of blocked) it(`拒否: ${url}`, () => expect(m.isSafeOutboundUrl(url), url).toBe(false));
  for (const url of ['https://example.com/', 'http://8.8.8.8/', 'https://[2606:4700:4700::1111]/', 'http://172.32.0.1/', 'http://100.128.0.1/']) {
    it(`許可: ${url}`, () => expect(m.isSafeOutboundUrl(url), url).toBe(true));
  }
  it('DNS 解決後にプライベートアドレスを返すホストを拒否（DNS rebinding 対策の前段）', async () => {
    const lookup = async () => [{ address: '8.8.8.8', family: 4 }, { address: '10.0.0.5', family: 4 }];
    expect((await m.assessOutboundUrlResolved('https://evil.example/', lookup)).ok).toBe(false);
    const ok = await m.assessOutboundUrlResolved('https://good.example/', async () => [{ address: '93.184.216.34', family: 4 }]);
    expect(ok.ok).toBe(true);
    expect(ok.addresses).toEqual(['93.184.216.34']);
  });
});

describe('同一オリジンreturnToのサニタイズ', async () => {
  const { sanitizeReturnPath } = await loadSnippetModule<any>('同一オリジンreturnToのサニタイズ', 'sanitizeReturnPath.ts');
  const origin = 'https://app.example.com';
  for (const bad of ['//evil.com', '/\\evil.com', 'https://evil.com', 'javascript:alert(1)', '/\t/evil.com', '/%2F/evil.com', '/.//evil.com', '/./\\evil.com', '/a/..//evil.com', '', '   ', null, undefined]) {
    it(`拒否または安全化: ${JSON.stringify(bad)}`, () => {
      const r = sanitizeReturnPath(bad as string, origin);
      // 戻り値が null か、リダイレクト先として別オリジンを指せない形（"//" や "/\\" で始まらない）であること
      expect(r === null || (/^\/(?![\/\\])/.test(r) && new URL(r, origin).origin === origin), `${JSON.stringify(bad)} -> ${r}`).toBe(true);
    });
  }
  it('通常のパスとクエリは保持', () => {
    expect(sanitizeReturnPath('/a/b?x=1#h', origin)).toBe('/a/b?x=1#h');
  });
});

describe('SAML returnToの安全な解決', async () => {
  const { resolveSafeSamlReturnTo } = await loadSnippetModule<any>('SAML returnToの安全な解決', 'samlReturnToValidation.ts');
  const ctx = { allowedOrigins: ['https://app.example.com/', 'http://localhost:5173'], frontendOrigin: 'https://app.example.com' };
  for (const bad of ['//evil.com', 'https://evil.com/', 'https://app.example.com.evil.com/', 'https://user:p@app.example.com/', 'javascript:alert(1)', 'https://app.example.com@evil.com/', 'data:text/html,x']) {
    it(`拒否: ${bad}`, () => expect(resolveSafeSamlReturnTo(bad, ctx)).toBeNull());
  }
  it('許可リスト内は許可、空リストは全拒否', () => {
    expect(resolveSafeSamlReturnTo('/dashboard', ctx)).toBe('https://app.example.com/dashboard');
    expect(resolveSafeSamlReturnTo('http://localhost:5173/x', ctx)).toBe('http://localhost:5173/x');
    expect(resolveSafeSamlReturnTo('/x', { ...ctx, allowedOrigins: [] })).toBeNull();
  });
});

describe('Origin許可リストの照合', async () => {
  const { isOriginInAllowedList } = await loadSnippetModule<any>('Origin許可リストの照合', 'allowedOriginMatch.ts');
  it('完全一致・末尾スラッシュ・ワイルドカード', () => {
    expect(isOriginInAllowedList('https://a.example.com/', ['https://a.example.com'])).toBe(true);
    expect(isOriginInAllowedList('https://x.example.com', ['https://*.example.com'])).toBe(true);
    expect(isOriginInAllowedList('http://localhost:3000', ['http://localhost:*'])).toBe(true);
  });
  for (const evil of ['https://evil.com/.example.com', 'https://evil.com#.example.com', 'https://evil.com?.example.com', 'https://example.com.evil.com', 'https://user@evil.com/.example.com']) {
    it(`ワイルドカードで第三者オリジンを許可しない: ${evil}`, () => expect(isOriginInAllowedList(evil, ['https://*.example.com'])).toBe(false));
  }
  it('ワイルドカードの多用で正規表現が壊滅的に遅くならない', () => {
    const t = Date.now();
    isOriginInAllowedList('https://' + 'a'.repeat(5000) + '!', ['*a*a*a*a*a*a*a*a*b']);
    expect(Date.now() - t).toBeLessThan(500);
  });
});

describe('テキストのHTMLエスケープ', async () => {
  it('Node（document なし）でも動き、属性値の文脈でも安全（クォートをエスケープ）', async () => {
    const { escapeHtml } = await loadSnippetModule<any>('テキストのHTMLエスケープ', 'escapeHtml.ts');
    expect(escapeHtml('<script>alert("x")</script>&\'')).toBe('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&amp;&#39;');
  });
});

describe('CSVセルのエスケープ', async () => {
  const mod = await loadSnippetModule<any>('CSVセルのエスケープ', 'csvCell.ts');
  const fn = mod.wrapInvoiceCsvValue ?? Object.values(mod)[0];
  it('クォートを二重化', () => expect(fn('a"b')).toBe('"a""b"'));
  for (const f of ['=1+1', '+SUM(A1)', '-2+3', '@cmd', '\t=1', '\r=1']) {
    it(`数式インジェクション対策: ${JSON.stringify(f)}`, () => expect(fn(f)).toMatch(/^"'/));
  }
  it('数値の負数は数値のまま', () => expect(fn(-5)).toBe('"-5"'));
});

describe('OData / メール / IP', async () => {
  it('OData エスケープ', async () => {
    const m = await loadSnippetModule<any>('OData文字列のエスケープ', 'odataEscape.ts');
    expect(m.escapeODataString("o'brien")).toBe("o''brien");
    expect(m.oDataEquals('name', "x' or 1 eq 1 or name eq '")).toBe("name eq 'x'' or 1 eq 1 or name eq '''");
  });
  it('メール簡易チェック', async () => {
    const { isValidEmail } = await loadSnippetModule<any>('メールアドレスの簡易形式チェック', 'isValidEmail.ts');
    expect(isValidEmail('a@b.co')).toBe(true);
    for (const bad of ['', ' ', 'a@b', 'a b@c.d', '@b.c', 'a@@b.c', null as unknown as string]) expect(isValidEmail(bad)).toBe(false);
  });
  it('クライアントIPの正規化', async () => {
    const { normalizeClientIp } = await loadSnippetModule<any>('クライアントIPの正規化', 'normalizeClientIp.ts');
    expect(normalizeClientIp('1.2.3.4, 5.6.7.8')).toBe('1.2.3.4');
    expect(normalizeClientIp('::ffff:1.2.3.4')).toBe('1.2.3.4');
    expect(normalizeClientIp('1.2.3.4:5555')).toBe('1.2.3.4');
    expect(normalizeClientIp('[2001:db8::1]:443')).toBe('2001:db8::1');
    expect(normalizeClientIp('')).toBe('unknown');
  });
  it('レート制限用 IP の正規化は IPv6 の大文字小文字を同一視する', async () => {
    const { canonicalizeClientIpForRateLimit } = await loadSnippetModule<any>('rateLimitClientIp', 'rateLimitClientIp.ts');
    expect(canonicalizeClientIpForRateLimit('2001:DB8::1')).toBe(canonicalizeClientIpForRateLimit('2001:db8::1'));
    expect(canonicalizeClientIpForRateLimit('::ffff:1.2.3.4')).toBe('1.2.3.4');
  });
});

describe('rate-limit', async () => {
  it('上限・リセット・古いエントリーの掃除（メモリが無限に増えない）', async () => {
    const m = await loadSnippetModule<any>('rate-limit', 'rate-limit.ts');
    const key = 'k';
    expect(m.checkRateLimit(key, { windowMs: 1000, max: 2 }).allowed).toBe(true);
    expect(m.checkRateLimit(key, { windowMs: 1000, max: 2 }).allowed).toBe(true);
    expect(m.checkRateLimit(key, { windowMs: 1000, max: 2 }).allowed).toBe(false);
    // 大量の異なるキーを短い窓で投入しても、期限切れ分が掃除される
    for (let i = 0; i < 25000; i++) m.checkRateLimit(`ip-${i}`, { windowMs: 1, max: 1 });
    await new Promise((r) => setTimeout(r, 5));
    m.checkRateLimit('trigger', { windowMs: 1, max: 1 });
    expect(m.rateLimitStoreSize()).toBeLessThan(25000);
  });
});

describe('ログのマスキング', async () => {
  it('maskSensitiveData: JSON 文字列中の password / Bearer / メールも伏せる', async () => {
    const { maskSensitiveData } = await loadSnippetModule<any>('ログ用の機密値マスキング', 'maskSensitiveData.ts');
    const s = maskSensitiveData('{"password":"hunter2","note":"x"} Authorization: Bearer abc.def-ghi mail me@example.com api_key=SECRET123') as string;
    expect(s).not.toContain('hunter2');
    expect(s).not.toContain('abc.def-ghi');
    expect(s).not.toContain('me@example.com');
    expect(s).not.toContain('SECRET123');
    const o = maskSensitiveData({ user: { password: 'x', name: 'n' }, list: [{ token: 't' }] }) as any;
    expect(o.user.password).toBe('[REDACTED]');
    expect(o.list[0].token).toBe('[REDACTED]');
    expect(o.user.name).toBe('n');
  });
  it('HTTP ヘッダーの伏せ字', async () => {
    const { redactIncomingHttpHeadersForLog } = await loadSnippetModule<any>('HTTPヘッダーのログマスキング', 'httpLogRedaction.ts');
    const out = redactIncomingHttpHeadersForLog({ Authorization: 'Bearer x', cookie: 'a=b', 'x-api-key': 'k', 'x-auth-token': 't', 'x-csrf-token': 'c', 'x-amz-security-token': 's', accept: 'a' });
    for (const k of ['Authorization', 'cookie', 'x-api-key', 'x-auth-token', 'x-csrf-token', 'x-amz-security-token']) expect(out[k]).toBe('[REDACTED]');
    expect(out.accept).toBe('a');
  });
});
