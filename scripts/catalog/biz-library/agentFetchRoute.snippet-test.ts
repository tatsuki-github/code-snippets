import { describe, expect, it } from 'vitest';
import { authorizeAgentFetch } from './agentFetchRoute';

const rules = [{ origin: 'https://docs.example.com', pathPrefix: '/public/' }];

describe('agentFetchRoute', () => {
  it('許可された接続先・パスの接頭辞の下の URL だけを通す', () => {
    expect(authorizeAgentFetch('https://docs.example.com/public/guide/intro', rules)).toBe('https://docs.example.com/public/guide/intro');
  });
  it('接頭辞の外・似た名前のパス・別のホストは許可しない', () => {
    for (const url of ['https://docs.example.com/private/x', 'https://docs.example.com/publicity/x', 'https://docs.example.com/public', 'https://other.example.com/public/x'])
      expect(() => authorizeAgentFetch(url, rules), url).toThrow('not authorized');
  });
  it('親ディレクトリへの移動（正規化後に接頭辞の外へ出る）は許可しない', () => {
    expect(() => authorizeAgentFetch('https://docs.example.com/public/../secret', rules)).toThrow('not authorized');
  });
  it('エンコードされた . / \\ %、空白・バックスラッシュ・フラグメント・クエリは拒否する', () => {
    for (const url of ['https://docs.example.com/public/%2e%2e/secret', 'https://docs.example.com/public/a%2fb', 'https://docs.example.com/public/a%5cb', 'https://docs.example.com/public/a%25b', 'https://docs.example.com/public/a b', 'https://docs.example.com/public/a#x', 'https://docs.example.com/public/a?x=1', 'https://docs.example.com/public\\a'])
      expect(() => authorizeAgentFetch(url, rules), url).toThrow('Unsafe agent fetch URL');
  });
  it('https でない・内部アドレス・localhost・資格情報つき・長すぎる URL は、規則に合っていても拒否する', () => {
    const open = [{ origin: 'http://docs.example.com', pathPrefix: '/public/' }, { origin: 'https://127.0.0.1', pathPrefix: '/' }];
    for (const url of ['http://docs.example.com/public/x', 'https://127.0.0.1/x', 'https://localhost/x', 'https://u:p@docs.example.com/public/x', 'https://docs.example.com/public/' + 'a'.repeat(2100)])
      expect(() => authorizeAgentFetch(url, open), url.slice(0, 40)).toThrow('Unsafe agent fetch URL');
  });
  it('接頭辞の書式が不正な規則（末尾の / が無い・ . を含む）では、何も許可しない', () => {
    expect(() => authorizeAgentFetch('https://docs.example.com/public/x', [{ origin: 'https://docs.example.com', pathPrefix: '/public' }])).toThrow('not authorized');
    expect(() => authorizeAgentFetch('https://docs.example.com/a.b/x', [{ origin: 'https://docs.example.com', pathPrefix: '/a.b/' }])).toThrow('not authorized');
    expect(() => authorizeAgentFetch('https://docs.example.com/public/x', [])).toThrow('not authorized');
  });
});
