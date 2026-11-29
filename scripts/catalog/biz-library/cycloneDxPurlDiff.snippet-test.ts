import { describe, expect, it } from 'vitest';
import { diffCycloneDxPackages } from './cycloneDxPurlDiff';

type Bom = Parameters<typeof diffCycloneDxPackages>[0];
const sha = (c: string) => c.repeat(64);
const bom = (components: Bom['components'], specVersion = '1.6'): Bom => ({ bomFormat: 'CycloneDX', specVersion, components });
const comp = (purl: string, hash?: string, components?: NonNullable<Bom['components']>) => ({ purl, ...(hash ? { hashes: [{ alg: 'SHA-256', content: hash }] } : {}), ...(components ? { components } : {}) });

describe('diffCycloneDxPackages（purl と SHA-256 による SBOM の差分）', () => {
  it('追加・削除・ハッシュだけ変わったものを、並び替えた一覧で返す', () => {
    const before = bom([comp('pkg:npm/a@1.0.0', sha('a')), comp('pkg:npm/b@1.0.0', sha('b')), comp('pkg:npm/c@1.0.0', sha('c'))]);
    const after = bom([comp('pkg:npm/c@1.0.0', sha('d')), comp('pkg:npm/a@1.0.0', sha('a')), comp('pkg:npm/z@2.0.0'), comp('pkg:npm/y@1.0.0')]);
    expect(diffCycloneDxPackages(before, after)).toEqual({
      added: ['pkg:npm/y@1.0.0', 'pkg:npm/z@2.0.0'],
      removed: ['pkg:npm/b@1.0.0'],
      hashChanged: ['pkg:npm/c@1.0.0'],
    });
  });
  it('入れ子の components も辿る。同じ内容なら差分なし', () => {
    const b = bom([comp('pkg:npm/a@1.0.0', sha('a'), [comp('pkg:npm/dep@1.0.0', sha('e'), [comp('pkg:npm/deep@1.0.0')])])]);
    expect(diffCycloneDxPackages(b, JSON.parse(JSON.stringify(b)))).toEqual({ added: [], removed: [], hashChanged: [] });
    expect(diffCycloneDxPackages(bom([]), b).added).toEqual(['pkg:npm/a@1.0.0', 'pkg:npm/deep@1.0.0', 'pkg:npm/dep@1.0.0']);
  });
  it('ハッシュの大文字小文字は同じとみなす。ハッシュ無し ↔ あり は変更扱い', () => {
    const lower = bom([comp('pkg:npm/a@1.0.0', sha('a')), comp('pkg:npm/b@1.0.0')]);
    const upper = bom([comp('pkg:npm/a@1.0.0', sha('A')), comp('pkg:npm/b@1.0.0', sha('f'))]);
    expect(diffCycloneDxPackages(lower, upper)).toEqual({ added: [], removed: [], hashChanged: ['pkg:npm/b@1.0.0'] });
  });
  it('purl にバージョンが無い・形式が違う・文字列でないものは TypeError', () => {
    for (const purl of ['pkg:npm/a', 'npm/a@1', 'pkg:npm/a@1 2', '']) expect(() => diffCycloneDxPackages(bom([comp(purl)]), bom([])), purl).toThrow(TypeError);
    expect(() => diffCycloneDxPackages(bom([{} as never]), bom([]))).toThrow(TypeError);
    expect(diffCycloneDxPackages(bom([comp('pkg:maven/org.x/y@1.0?type=jar#sub')]), bom([])).removed).toHaveLength(1); // qualifiers / subpath は許す
  });
  it('同じ purl で違うハッシュ・SHA-256 が複数で食い違う・不正な長さは TypeError', () => {
    expect(() => diffCycloneDxPackages(bom([comp('pkg:npm/a@1', sha('a')), comp('pkg:npm/a@1', sha('b'))]), bom([]))).toThrow(TypeError);
    const two = { purl: 'pkg:npm/a@1', hashes: [{ alg: 'SHA-256', content: sha('a') }, { alg: 'SHA-256', content: sha('b') }] };
    expect(() => diffCycloneDxPackages(bom([two]), bom([]))).toThrow(TypeError);
    expect(() => diffCycloneDxPackages(bom([comp('pkg:npm/a@1', 'abc')]), bom([]))).toThrow(TypeError);
  });
  it('形式・仕様バージョンが違えば TypeError。1.5〜1.7 は可', () => {
    expect(() => diffCycloneDxPackages({ bomFormat: 'SPDX', specVersion: '1.6' }, bom([]))).toThrow(TypeError);
    expect(() => diffCycloneDxPackages(bom([], '1.4'), bom([]))).toThrow(TypeError);
    for (const v of ['1.5', '1.6', '1.7']) expect(diffCycloneDxPackages(bom([], v), bom([], v))).toEqual({ added: [], removed: [], hashChanged: [] });
  });
  it('components が無い BOM も扱える', () => {
    expect(diffCycloneDxPackages({ bomFormat: 'CycloneDX', specVersion: '1.6' }, bom([comp('pkg:npm/a@1')])).added).toEqual(['pkg:npm/a@1']);
  });
});
