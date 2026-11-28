import { describe, expect, it } from 'vitest';
import { bumpFor, nextVersion, parseCommit, renderChangelog } from './releaseNotes';

const c = (s: string, body = '') => parseCommit(s, body)!;

describe('releaseNotes', () => {
  it('件名の解釈: 種類・スコープ・! ・本文の BREAKING CHANGE', () => {
    expect(c('feat(api): 追加')).toMatchObject({ type: 'feat', scope: 'api', breaking: false, description: '追加' });
    expect(c('fix: 直す')).toMatchObject({ type: 'fix', scope: null });
    expect(c('feat(ui)!: 刷新').breaking).toBe(true);
    expect(c('refactor: x', 'BREAKING CHANGE: 互換なし').breaking).toBe(true);
    expect(c('Feat: 大文字').type).toBe('feat');
  });
  it('形式に合わない件名・マージコミットは null', () => {
    expect(parseCommit('Merge pull request #1 from a/b')).toBeNull();
    expect(parseCommit('Merge branch: x')).toBeNull();
    expect(parseCommit('修正しました')).toBeNull();
    expect(parseCommit('feat:説明なし')).toBeNull(); // コロンの後に空白が必要
  });
  it('上げ幅: 破壊的 > feat > fix/perf。docs・chore だけなら null', () => {
    expect(bumpFor([c('fix: a'), c('feat: b'), c('chore: c')])).toBe('minor');
    expect(bumpFor([c('fix: a'), c('feat!: b')])).toBe('major');
    expect(bumpFor([c('perf: a')])).toBe('patch');
    expect(bumpFor([c('docs: a'), c('chore: b'), c('test: c')])).toBeNull();
    expect(bumpFor([])).toBeNull();
  });
  it('次のバージョン', () => {
    expect(nextVersion('1.4.2', [c('feat: a')])).toBe('1.5.0');
    expect(nextVersion('1.4.2', [c('fix: a')])).toBe('1.4.3');
    expect(nextVersion('1.4.2', [c('feat!: a')])).toBe('2.0.0');
    expect(nextVersion('1.4.2', [c('docs: a')])).toBeNull();
    expect(() => nextVersion('1.4', [c('fix: a')])).toThrow();
    expect(() => nextVersion('v1.4.2', [c('fix: a')])).toThrow();
  });
  it('0.x の間は pre1 で破壊的変更を minor に、feat を patch に落とせる', () => {
    expect(nextVersion('0.3.1', [c('feat!: a')])).toBe('1.0.0');
    expect(nextVersion('0.3.1', [c('feat!: a')], { pre1: true })).toBe('0.4.0');
    expect(nextVersion('0.3.1', [c('feat: a')], { pre1: true })).toBe('0.3.2');
    expect(nextVersion('1.3.1', [c('feat: a')], { pre1: true })).toBe('1.4.0'); // 1.x 以降は通常どおり
  });
  it('変更履歴: 破壊的変更が先頭、chore は載せない、同じ種類は元の順', () => {
    const md = renderChangelog('2.0.0', '2026-04-01', [c('feat(api): 一括出力'), c('fix(auth): 修正'), c('chore: 依存'), c('feat(ui)!: 刷新'), c('feat: 二つ目')]);
    expect(md).toBe(
      ['## 2.0.0 (2026-04-01)', '', '### 破壊的変更', '- **ui**: 刷新', '', '### 新機能', '- **api**: 一括出力', '- 二つ目', '', '### 不具合の修正', '- **auth**: 修正', ''].join('\n'),
    );
    expect(() => renderChangelog('1.0.0', '2026/04/01', [])).toThrow();
  });
});
