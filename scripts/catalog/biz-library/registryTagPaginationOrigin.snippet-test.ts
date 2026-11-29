import { describe, expect, it } from 'vitest';
import { nextRegistryTagPage } from './registryTagPaginationOrigin';

const BASE = 'https://registry.example.com/v2/team/app/tags/list?n=100';

describe('registryTagPaginationOrigin', () => {
  it('次のページが無ければ null', () => {
    expect(nextRegistryTagPage(BASE, null, [])).toBeNull();
  });
  it('同じレジストリ・同じパスの次ページ（相対 URL も可）を、パラメーターを並べ替えた絶対 URL で返す', () => {
    expect(nextRegistryTagPage(BASE, '/v2/team/app/tags/list?n=100&last=v1', [])).toBe('https://registry.example.com/v2/team/app/tags/list?last=v1&n=100');
    expect(nextRegistryTagPage(BASE, 'https://registry.example.com/v2/team/app/tags/list?last=v1', [])).toContain('last=v1');
  });
  it('別のホスト・別のパス（別のリポジトリ）への誘導は拒否する', () => {
    expect(() => nextRegistryTagPage(BASE, 'https://evil.example.com/v2/team/app/tags/list?last=v1', [])).toThrow('Invalid registry page scope');
    expect(() => nextRegistryTagPage(BASE, '/v2/team/other/tags/list?last=v1', [])).toThrow('Invalid registry page scope');
  });
  it('last が無い・重複・想定外のパラメーター・資格情報・フラグメントつきは拒否する', () => {
    for (const ref of ['/v2/team/app/tags/list?n=100', '/v2/team/app/tags/list?last=a&last=b', '/v2/team/app/tags/list?last=a&token=x', '/v2/team/app/tags/list?last=a&n=1&n=2', '/v2/team/app/tags/list?last=a#frag', 'https://u:p@registry.example.com/v2/team/app/tags/list?last=a'])
      expect(() => nextRegistryTagPage(BASE, ref, []), ref).toThrow('Invalid registry page scope');
  });
  it('すでに取得した（または最初の）ページへ戻る誘導（循環）は拒否する。並び順の違いは同じ URL とみなす', () => {
    const visited = ['https://registry.example.com/v2/team/app/tags/list?last=v1&n=100'];
    expect(() => nextRegistryTagPage(BASE, '/v2/team/app/tags/list?n=100&last=v1', visited)).toThrow('cycle');
    expect(nextRegistryTagPage(BASE, '/v2/team/app/tags/list?last=v2&n=100', visited)).toContain('last=v2');
  });
  it('最初の URL が https でない・資格情報つき・タグ一覧のパスでなければ拒否する', () => {
    for (const base of ['http://registry.example.com/v2/a/tags/list', 'https://u:p@registry.example.com/v2/a/tags/list', 'https://registry.example.com/v2/a/manifests/latest', 'https://registry.example.com/v2/tags/list'])
      expect(() => nextRegistryTagPage(base, null, []), base).toThrow('Invalid registry base URL');
  });
});
