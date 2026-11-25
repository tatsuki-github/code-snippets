import { describe, expect, it } from 'vitest';
import { auditCsp, createNonce, isNoise, parseCsp, parseViolationReports, serializeCsp, strictCsp, summarizeViolations } from './cspPolicy';

describe('cspPolicy', () => {
  it('nonce は毎回違う 16 バイト以上の base64', () => {
    const a = createNonce(),
      b = createNonce();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9+/]{22}==$/);
  });
  it('strict CSP を組み立て、点検で high / medium が出ない', () => {
    const nonce = createNonce();
    const h = serializeCsp(strictCsp({ nonce, reportUri: '/csp', reportTo: 'csp', trustedTypes: true }));
    expect(h).toContain(`script-src 'nonce-${nonce}' 'strict-dynamic'`);
    expect(h).toContain("object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
    expect(h).toContain('upgrade-insecure-requests;');
    expect(h).toContain("require-trusted-types-for 'script'");
    expect(auditCsp(h)).toEqual([]);
    expect(auditCsp(serializeCsp(strictCsp({ nonce, legacyFallback: true })))).toEqual([{ level: 'low', directive: 'report-uri', message: expect.any(String) }]);
  });
  it('extra で上書き・追加。不正な値は出さない', () => {
    const d = strictCsp({ nonce: createNonce(), extra: { 'connect-src': ["'self'", 'https://api.test'], 'worker-src': ["'self'"] } });
    expect(serializeCsp(d)).toContain("connect-src 'self' https://api.test");
    expect(() => serializeCsp({ 'script-src': ["'self'; script-src *"] })).toThrow(/不正/);
    expect(() => serializeCsp({ 'script-src': ['a b'] })).toThrow(/不正/);
    expect(() => serializeCsp({ 'Script Src': ["'self'"] })).toThrow(/ディレクティブ名/);
    expect(() => strictCsp({ nonce: 'short' })).toThrow(/nonce/);
  });
  it('parseCsp は大文字小文字をそろえ、重複は最初だけ', () => {
    expect(parseCsp("Script-Src 'self'; script-src *; upgrade-insecure-requests;  ")).toEqual({ 'script-src': ["'self'"], 'upgrade-insecure-requests': true });
  });
  it('弱い指定を理由つきで挙げる', () => {
    const f = auditCsp("default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https: *.example.com https://cdn.jsdelivr.net");
    const msgs = f.map((x) => `${x.level}:${x.directive}:${x.message.slice(0, 14)}`);
    expect(f.filter((x) => x.level === 'high').map((x) => x.directive)).toEqual(['script-src', 'script-src', 'object-src']);
    expect(msgs.some((m) => m.includes("'unsafe-eval'"))).toBe(true);
    expect(f.some((x) => x.message.includes('*.example.com'))).toBe(true);
    expect(f.some((x) => x.message.includes('cdn.jsdelivr.net'))).toBe(true);
    expect(f.some((x) => x.directive === 'base-uri')).toBe(true);
    expect(auditCsp('img-src *')[0]).toMatchObject({ level: 'high', directive: 'script-src' });
    // nonce があれば 'unsafe-inline' は古いブラウザ向けの保険として無視される
    expect(
      auditCsp("script-src 'nonce-AAAAAAAAAAAAAAAAAAAAAA==' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; report-uri /r").filter(
        (x) => x.level !== 'low',
      ),
    ).toEqual([]);
    expect(auditCsp("script-src 'nonce-abc' 'strict-dynamic'; object-src 'none'; base-uri 'self'").some((x) => x.message.includes('nonce が短い'))).toBe(true);
  });
  it('違反レポート: 旧形式と Reporting API', () => {
    const legacy = {
      'csp-report': {
        'document-uri': 'https://shop.test/cart?x=1',
        'violated-directive': 'script-src-elem',
        'effective-directive': 'script-src-elem',
        'blocked-uri': 'https://evil.test/x.js',
        'line-number': 3,
        'source-file': 'https://shop.test/cart',
        'script-sample': 'a'.repeat(100),
        disposition: 'report',
      },
    };
    const modern = [
      {
        type: 'csp-violation',
        user_agent: 'UA',
        body: { documentURL: 'https://shop.test/', effectiveDirective: 'img-src', blockedURL: 'https://img.test/a.png', disposition: 'enforce' },
      },
      { type: 'deprecation', body: {} },
    ];
    const a = parseViolationReports(legacy, 'UA0');
    expect(a).toEqual([
      {
        documentUri: 'https://shop.test/cart?x=1',
        blockedUri: 'https://evil.test/x.js',
        directive: 'script-src-elem',
        sourceFile: 'https://shop.test/cart',
        line: 3,
        sample: 'a'.repeat(40),
        disposition: 'report',
        userAgent: 'UA0',
      },
    ]);
    const b = parseViolationReports(modern);
    expect(b).toHaveLength(1);
    expect(b[0]).toMatchObject({ directive: 'img-src', blockedUri: 'https://img.test/a.png', userAgent: 'UA', disposition: 'enforce' });
    expect(parseViolationReports(null)).toEqual([]);
    expect(parseViolationReports('x')).toEqual([]);
  });
  it('拡張機能などの違反を外し、origin ごとにまとめる', () => {
    const v = (blockedUri: string, documentUri = 'https://shop.test/a', directive = 'script-src-elem') => ({ blockedUri, documentUri, directive, disposition: 'enforce' as const });
    expect(isNoise(v('chrome-extension://abc/x.js'))).toBe(true);
    expect(isNoise(v('inline'))).toBe(false);
    const s = summarizeViolations([
      v('https://evil.test/1.js'),
      v('https://evil.test/2.js', 'https://shop.test/b'),
      v('inline'),
      v('moz-extension://x'),
      v('https://evil.test/3.js'),
    ]);
    expect(s).toEqual([
      { directive: 'script-src-elem', blocked: 'https://evil.test', count: 3, pages: ['/a', '/b'], sample: undefined },
      { directive: 'script-src-elem', blocked: 'inline', count: 1, pages: ['/a'], sample: undefined },
    ]);
  });
});
