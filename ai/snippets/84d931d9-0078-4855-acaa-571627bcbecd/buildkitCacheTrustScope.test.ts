import { describe, expect, it } from 'vitest';
import { isolateBuildCache } from './buildkitCacheTrustScope';

const commit = 'a'.repeat(40);
const build = (over = {}) => ({ repository: 'acme/app', commit, event: 'protected' as const, ...over });

describe('buildkitCacheTrustScope', () => {
  it('保護されたブランチのビルドは、信頼キャッシュを読み書きする', () => {
    expect(isolateBuildCache(build())).toEqual({ read: ['acme/app:protected'], write: 'acme/app:protected' });
  });
  it('フォークからの PR は、キャッシュを読まず書かない（汚染の持ち込みを防ぐ）', () => {
    expect(isolateBuildCache(build({ event: 'fork_pr' }))).toEqual({ read: [], write: null });
  });
  it('その他のブランチは、コミットごとの隔離キャッシュだけを使い、信頼キャッシュには触れない', () => {
    const r = isolateBuildCache(build({ event: 'branch' }));
    expect(r).toEqual({ read: ['acme/app:branch-' + commit], write: 'acme/app:branch-' + commit });
    expect(r.read).not.toContain('acme/app:protected');
  });
  it('不正なリポジトリ名・コミット・イベントは拒否する', () => {
    for (const bad of [{ repository: 'App/Repo' }, { repository: 'noslash' }, { repository: 'a/b/c' }, { commit: 'abc' }, { commit: 'A'.repeat(40) }, { event: 'push' }])
      expect(() => isolateBuildCache(build(bad)), JSON.stringify(bad)).toThrow('Invalid build cache identity');
  });
});
