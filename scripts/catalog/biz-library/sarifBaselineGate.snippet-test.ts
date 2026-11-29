import { describe, expect, it } from 'vitest';
import { findSarifRegressions } from './sarifBaselineGate';

type R = Parameters<typeof findSarifRegressions>[0];
const result = (o: { ruleId?: string; level?: string; uri?: string; hash?: string } = {}) => ({
  ruleId: o.ruleId ?? 'js/sql-injection',
  ...(o.level === undefined ? {} : { level: o.level }),
  partialFingerprints: { primaryLocationLineHash: o.hash ?? 'h1' },
  locations: [{ physicalLocation: { artifactLocation: { uri: o.uri ?? 'src/a.ts' } } }],
});
const report = (...results: ReturnType<typeof result>[]): R => ({ version: '2.1.0', runs: [{ results }] });
const key = (rule: string, path: string, hash: string) => JSON.stringify([rule, path, hash]);

describe('findSarifRegressions（ベースライン以外の新しい指摘だけを失敗にする）', () => {
  it('ベースラインに無い警告・エラーは回帰として返す（キーは規則・パス・指紋）', () => {
    const r = findSarifRegressions(report(result({ level: 'error' })), new Set());
    expect(r.ok).toBe(false);
    expect(r.regressions).toEqual([{ key: key('js/sql-injection', 'src/a.ts', 'h1'), rule: 'js/sql-injection', path: 'src/a.ts', level: 'error' }]);
  });
  it('ベースラインにある指摘は通す。同じ規則でも指紋やパスが違えば新規', () => {
    const base = new Set([key('js/sql-injection', 'src/a.ts', 'h1')]);
    expect(findSarifRegressions(report(result()), base)).toEqual({ ok: true, regressions: [] });
    expect(findSarifRegressions(report(result({ hash: 'h2' })), base).ok).toBe(false);
    expect(findSarifRegressions(report(result({ uri: 'src/b.ts' })), base).ok).toBe(false);
  });
  it('レベルは省略時 warning。none と note は対象外', () => {
    expect(findSarifRegressions(report(result()), new Set()).regressions[0]!.level).toBe('warning');
    expect(findSarifRegressions(report(result({ level: 'note' }), result({ level: 'none', hash: 'h2' })), new Set()).ok).toBe(true);
  });
  it('パスの %エンコード（日本語）は戻して比較する', () => {
    const r = findSarifRegressions(report(result({ uri: 'src/%E6%97%A5%E6%9C%AC%E8%AA%9E.ts' })), new Set());
    expect(r.regressions[0]!.path).toBe('src/日本語.ts');
  });
  it('危険なパス（.. ・ . ・空の要素・コロン・バックスラッシュ・%2f・クエリ・制御文字）は TypeError', () => {
    for (const uri of ['../etc/passwd', 'a/../b.ts', './a.ts', 'a//b.ts', 'C:/x.ts', 'a\\b.ts', 'a%2Fb.ts', 'a%5cb.ts', 'a.ts?x=1', 'a.ts#L1', 'a%00b.ts', '/abs.ts'])
      expect(() => findSarifRegressions(report(result({ uri })), new Set()), uri).toThrow(TypeError);
  });
  it('指紋・規則 ID・場所が欠けた結果、不正なレベル、uriBaseId つきは TypeError（見逃さない）', () => {
    expect(() => findSarifRegressions(report({ ...result(), partialFingerprints: {} as never }), new Set())).toThrow(TypeError);
    expect(() => findSarifRegressions(report({ ...result(), ruleId: '' }), new Set())).toThrow(TypeError);
    expect(() => findSarifRegressions(report({ ...result(), locations: [] }), new Set())).toThrow(TypeError);
    expect(() => findSarifRegressions(report(result({ level: 'fatal' })), new Set())).toThrow(TypeError);
    const based = result();
    based.locations[0]!.physicalLocation.artifactLocation = { uri: 'a.ts', uriBaseId: '%SRCROOT%' } as never;
    expect(() => findSarifRegressions(report(based), new Set())).toThrow(TypeError);
  });
  it('SARIF のバージョン・run の数が違えば TypeError', () => {
    expect(() => findSarifRegressions({ ...report(), version: '2.0.0' }, new Set())).toThrow(TypeError);
    expect(() => findSarifRegressions({ version: '2.1.0', runs: [] }, new Set())).toThrow(TypeError);
    expect(() => findSarifRegressions({ version: '2.1.0', runs: [{ results: [] }, { results: [] }] }, new Set())).toThrow(TypeError);
    expect(findSarifRegressions(report(), new Set())).toEqual({ ok: true, regressions: [] });
  });
});
