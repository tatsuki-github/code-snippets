import { describe, expect, it } from 'vitest';
import { AuditParseError, formatGate, gate, parseNpmAudit, parsePipAudit } from './dependencyAudit';

// npm audit --json（npm 10）の形を縮めたもの
const npm = {
  auditReportVersion: 2,
  vulnerabilities: {
    lodash: {
      name: 'lodash',
      severity: 'critical',
      isDirect: true,
      via: [
        {
          source: 1096305,
          name: 'lodash',
          dependency: 'lodash',
          title: 'Prototype Pollution in lodash',
          url: 'https://github.com/advisories/GHSA-p6mc-m468-83gw',
          severity: 'high',
          cvss: { score: 7.4 },
          range: '<4.17.19',
        },
        {
          source: 1094499,
          name: 'lodash',
          dependency: 'lodash',
          title: 'Command Injection in lodash',
          url: 'https://github.com/advisories/GHSA-35jh-r3h4-6jhm',
          severity: 'critical',
          cvss: { score: 7.2 },
          range: '<4.17.21',
        },
      ],
      fixAvailable: true,
    },
    'some-lib': { name: 'some-lib', severity: 'critical', isDirect: true, via: ['lodash'], fixAvailable: { name: 'some-lib', version: '3.0.0', isSemVerMajor: true } },
    semver: {
      name: 'semver',
      severity: 'moderate',
      isDirect: false,
      via: [
        {
          source: 1101088,
          name: 'semver',
          title: 'semver vulnerable to Regular Expression Denial of Service',
          url: 'https://github.com/advisories/GHSA-c2qf-rxjj-qqgw',
          severity: 'moderate',
          cvss: { score: 5.3 },
          range: '>=7.0.0 <7.5.2',
        },
      ],
      fixAvailable: false,
    },
  },
  metadata: { vulnerabilities: { critical: 2, moderate: 1 } },
};
const pip = {
  dependencies: [
    {
      name: 'jinja2',
      version: '3.1.2',
      vulns: [{ id: 'PYSEC-2024-1', fix_versions: ['3.1.3'], aliases: ['CVE-2024-22195', 'GHSA-h5c8-rqwp-cp95'], description: 'XSS in xmlattr filter\nmore' }],
    },
    { name: 'requests', version: '2.32.0', vulns: [] },
  ],
};
const today = '2026-11-25';

describe('dependencyAudit', () => {
  it('npm audit: 経由しているだけの項目は数えず、助言ごとに 1 件', () => {
    const f = parseNpmAudit(npm);
    expect(f.map((x) => [x.package, x.id, x.severity])).toEqual([
      ['lodash', 'GHSA-p6mc-m468-83gw', 'high'],
      ['lodash', 'GHSA-35jh-r3h4-6jhm', 'critical'],
      ['semver', 'GHSA-c2qf-rxjj-qqgw', 'moderate'],
    ]);
    expect(f[0]).toMatchObject({ aliases: ['npm-1096305'], fix: 'npm audit fix', cvss: 7.4, direct: true });
    expect(f[2]).toMatchObject({ direct: false, fix: undefined });
    expect(() => parseNpmAudit({ auditReportVersion: 1 })).toThrow(AuditParseError);
    expect(() => parseNpmAudit({ error: { summary: 'ENOLOCK' } })).toThrow(/ENOLOCK/);
  });
  it('pip-audit: 深刻度は unknown（moderate 相当で数える）', () => {
    expect(parsePipAudit(pip)).toEqual([
      {
        ecosystem: 'pypi',
        package: 'jinja2',
        version: '3.1.2',
        id: 'PYSEC-2024-1',
        aliases: ['CVE-2024-22195', 'GHSA-h5c8-rqwp-cp95'],
        title: 'XSS in xmlattr filter',
        severity: 'unknown',
        fix: 'jinja2>=3.1.3',
      },
    ]);
    expect(() => parsePipAudit({})).toThrow(AuditParseError);
  });
  it('基準以上を止め、深刻な順に並べる', () => {
    const r = gate(parseNpmAudit(npm), { today });
    expect(r.pass).toBe(false);
    expect(r.blocking.map((f) => f.id)).toEqual(['GHSA-35jh-r3h4-6jhm', 'GHSA-p6mc-m468-83gw']);
    expect(r.belowThreshold.map((f) => f.package)).toEqual(['semver']);
    expect(gate(parseNpmAudit(npm), { today, minSeverity: 'moderate' }).blocking).toHaveLength(3);
  });
  it('理由と期限つきの例外。別名（CVE）でも当たる。package を指定したら一致が必要', () => {
    const exceptions = [
      { id: 'GHSA-35jh-r3h4-6jhm', reason: 'template 関数を使っていないため影響なし。v5 移行で解消', expires: '2026-12-31' },
      { id: 'npm-1096305', package: 'lodash', reason: '入力は信頼できる管理者だけ。来月の更新で直す', expires: '2026-11-25' },
      { id: 'CVE-2024-22195', package: 'other', reason: '別のパッケージ向けの例外なので当たらない', expires: '2027-01-01' },
    ];
    const r = gate([...parseNpmAudit(npm), ...parsePipAudit(pip)], { today, exceptions, minSeverity: 'moderate' });
    expect(r.allowed.map((a) => a.finding.id)).toEqual(['GHSA-p6mc-m468-83gw', 'GHSA-35jh-r3h4-6jhm']);
    // unknown は moderate と同じ順位なので、パッケージ名の順（jinja2 → semver）
    expect(r.blocking.map((f) => f.id)).toEqual(['PYSEC-2024-1', 'GHSA-c2qf-rxjj-qqgw']);
    expect(r.unused).toEqual([]); // CVE-2024-22195 の検出はあるので「使われていない」とはしない
  });
  it('期限切れ・書き方の誤り・長すぎる期限は失敗。直った脆弱性の例外は「使われていない」', () => {
    const r = gate([], {
      today,
      maxExceptionDays: 90,
      exceptions: [
        { id: 'GHSA-aaaa-bbbb-cccc', reason: '古い例外で、もう期限が過ぎている', expires: '2026-11-24' },
        { id: 'GHSA-dddd-eeee-ffff', reason: 'あとで', expires: '2026-12-01' },
        { id: 'GHSA-gggg-hhhh-iiii', reason: '一年先まで放置する予定の例外', expires: '2027-11-01' },
        { id: 'GHSA-jjjj-kkkk-llll', reason: '日付の書き方が違っている例外', expires: '2026/12/01' },
        { id: 'GHSA-mmmm-nnnn-oooo', reason: '既に直ったので不要になった例外', expires: '2026-12-15' },
      ],
    });
    expect(r.pass).toBe(false);
    expect(r.expired.map((e) => e.id)).toEqual(['GHSA-aaaa-bbbb-cccc']);
    expect(r.invalid.map((x) => x.problem)).toEqual([expect.stringContaining('理由が短すぎる'), '期限が 90 日より先', '期限が YYYY-MM-DD ではない']);
    expect(r.unused.map((e) => e.id)).toEqual(['GHSA-mmmm-nnnn-oooo']);
  });
  it('Markdown の報告', () => {
    const md = formatGate(gate(parseNpmAudit(npm), { today }));
    expect(md).toContain('❌ 依存関係の脆弱性: 2 件を直す必要があります');
    expect(md).toContain('| 🟥 critical | lodash | [GHSA-35jh-r3h4-6jhm](https://github.com/advisories/GHSA-35jh-r3h4-6jhm) | Command Injection in lodash | npm audit fix |');
    expect(md).toContain('基準未満: 1 件');
    expect(formatGate(gate([], { today }))).toBe('✅ 依存関係の脆弱性: 止める基準のものはありません');
  });
});
