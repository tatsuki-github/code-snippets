import { describe, expect, it } from 'vitest';
import { sandboxEgressPolicy } from './microvmNetworkAllowlist';

describe('sandboxEgressPolicy（一時環境から外への通信を、承認済みのホストだけに絞る）', () => {
  it('承認済みの範囲で依頼されたホストだけを、重複を除いて並べて許可する', () => {
    expect(sandboxEgressPolicy(['https://registry.npmjs.org', 'https://api.example.com/'], ['https://api.example.com', 'https://registry.npmjs.org', 'https://pypi.org'])).toEqual({ allow: ['api.example.com', 'registry.npmjs.org'] });
    expect(sandboxEgressPolicy(['https://api.example.com', 'https://api.example.com/'], ['https://api.example.com'])).toEqual({ allow: ['api.example.com'] });
  });
  it('何も依頼されなければ、全部拒否（deny-all）', () => {
    expect(sandboxEgressPolicy([], ['https://api.example.com'])).toBe('deny-all');
    expect(sandboxEgressPolicy([], [])).toBe('deny-all');
  });
  it('承認されていないホストが 1 つでもあれば、全体を拒否（Error）。サブドメインは別のホスト', () => {
    expect(() => sandboxEgressPolicy(['https://evil.example.net'], ['https://api.example.com'])).toThrow('not approved');
    expect(() => sandboxEgressPolicy(['https://api.example.com', 'https://other.example.com'], ['https://api.example.com'])).toThrow('not approved');
    expect(() => sandboxEgressPolicy(['https://sub.api.example.com'], ['https://api.example.com'])).toThrow('not approved');
  });
  it('ホスト名の大文字小文字は同じ扱い', () => {
    expect(sandboxEgressPolicy(['https://API.Example.com'], ['https://api.example.com'])).toEqual({ allow: ['api.example.com'] });
  });
  it('https 以外・パス・クエリ・ポート・認証情報・フラグメント・IP アドレス・内部ホスト名は、依頼側も承認側も Error', () => {
    const bad = ['http://api.example.com', 'https://api.example.com/path', 'https://api.example.com/?q=1', 'https://api.example.com:8443', 'https://u:p@api.example.com', 'https://api.example.com/#x', 'https://127.0.0.1', 'https://localhost', 'https://10.0.0.1', 'https://internal', 'ftp://api.example.com'];
    for (const u of bad) {
      expect(() => sandboxEgressPolicy([u], ['https://api.example.com']), `requested ${u}`).toThrow();
      expect(() => sandboxEgressPolicy([], [u]), `approved ${u}`).toThrow();
    }
  });
});
