import { describe, expect, it } from 'vitest';
import { MonorepoError, affectedPackages, type Pkg } from './affectedPackages';

const packages: Pkg[] = [
  { name: '@app/core', dir: 'packages/core', dependsOn: [] },
  { name: '@app/ui', dir: 'packages/ui', dependsOn: ['@app/core'] },
  { name: '@app/web', dir: 'apps/web', dependsOn: ['@app/ui', '@app/core'] },
  { name: '@app/admin', dir: 'apps/admin', dependsOn: ['@app/core'] },
];
const names = (r: ReturnType<typeof affectedPackages>) => r.affected.map((p) => p.name);

describe('affectedPackages', () => {
  it('変更を含むパッケージと、それに依存するパッケージ（推移的）を、依存される側が先の順で返す', () => {
    const r = affectedPackages(packages, ['packages/core/src/index.ts']);
    expect(new Set(names(r))).toEqual(new Set(['@app/core', '@app/ui', '@app/web', '@app/admin']));
    expect(names(r).indexOf('@app/core')).toBeLessThan(names(r).indexOf('@app/ui'));
    expect(names(r).indexOf('@app/ui')).toBeLessThan(names(r).indexOf('@app/web'));
  });
  it('末端のアプリだけの変更なら、そのアプリだけ。理由は changed と dependency を区別する', () => {
    const r = affectedPackages(packages, ['apps/admin/page.tsx']);
    expect(r.affected).toEqual([{ name: '@app/admin', dir: 'apps/admin', reason: 'changed' }]);
    const ui = affectedPackages(packages, ['packages/ui/Button.tsx']);
    expect(ui.affected.map((p) => [p.name, p.reason])).toEqual([['@app/ui', 'changed'], ['@app/web', 'dependency']]);
  });
  it('ルートの設定（ロックファイル・共通の tsconfig・CI の定義）が変わったら、全パッケージを対象にする', () => {
    for (const f of ['package-lock.json', 'tsconfig.base.json', '.github/workflows/ci.yml']) {
      const r = affectedPackages(packages, [f]);
      expect(r.all, f).toBe(true);
      expect(r.affected).toHaveLength(4);
      expect(r.affected.every((p) => p.reason === 'global')).toBe(true);
    }
  });
  it('ドキュメントなどの無視するファイルは影響なし。どのパッケージにも属さないファイルは unmatched に分ける', () => {
    const r = affectedPackages(packages, ['docs/guide.md', 'packages/ui/README.md', 'scripts/release.sh']);
    expect(r.affected).toEqual([]);
    expect(r.ignored).toEqual(['docs/guide.md', 'packages/ui/README.md']);
    expect(r.unmatched).toEqual(['scripts/release.sh']);
  });
  it('ディレクトリの前方一致だけでは属さない（packages/ui と packages/ui-kit は別）。入れ子は長いほうのパッケージ', () => {
    const pk: Pkg[] = [{ name: 'a', dir: 'packages/ui', dependsOn: [] }, { name: 'b', dir: 'packages/ui-kit', dependsOn: [] }, { name: 'c', dir: 'packages/ui/legacy', dependsOn: [] }];
    expect(names(affectedPackages(pk, ['packages/ui-kit/x.ts']))).toEqual(['b']);
    expect(names(affectedPackages(pk, ['packages/ui/legacy/x.ts']))).toEqual(['c']);
    expect(names(affectedPackages(pk, ['packages/ui/x.ts']))).toEqual(['a']);
  });
  it('パターンは差し替えできる。./ や \\ 区切りのパスも読む', () => {
    const r = affectedPackages(packages, ['./apps/web/a.ts', 'infra\\main.tf'], { globalPatterns: ['infra/**'] });
    expect(r.all).toBe(true);
    expect(affectedPackages(packages, ['apps/web/x.md'], { ignorePatterns: [] }).affected.map((p) => p.name)).toEqual(['@app/web']);
  });
  it('依存の循環・存在しない依存先・名前やディレクトリの重複は拒否する', () => {
    expect(() => affectedPackages([{ name: 'a', dir: 'a', dependsOn: ['b'] }, { name: 'b', dir: 'b', dependsOn: ['a'] }], [])).toThrow('循環');
    expect(() => affectedPackages([{ name: 'a', dir: 'a', dependsOn: ['zzz'] }], [])).toThrow('見つかりません');
    expect(() => affectedPackages([{ name: 'a', dir: 'a', dependsOn: [] }, { name: 'a', dir: 'b', dependsOn: [] }], [])).toThrow(MonorepoError);
    expect(() => affectedPackages([{ name: 'a', dir: 'x', dependsOn: [] }, { name: 'b', dir: 'x/', dependsOn: [] }], [])).toThrow(MonorepoError);
  });
  it('親ディレクトリ参照・絶対パスのファイルは拒否する。変更なしなら空', () => {
    expect(() => affectedPackages(packages, ['../outside.ts'])).toThrow('不正');
    expect(() => affectedPackages(packages, ['/etc/passwd'])).toThrow('不正');
    expect(affectedPackages(packages, [])).toEqual({ affected: [], all: false, ignored: [], unmatched: [] });
  });
});
