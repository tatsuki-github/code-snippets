// 依存関係の脆弱性検査（npm audit --json / pip-audit -f json）の結果を、CI で止めるかどうか判定する。
// - 深刻度の基準（既定 high 以上）で止める。開発用の依存を外すかは呼び出し側で（npm audit --omit=dev）
// - 例外（すぐ直せない・影響しない）は「理由と期限つき」でだけ認める。期限切れの例外はかえって失敗にする
// - 使われなくなった例外も知らせる（直ったのに残っている例外は、次の脆弱性を見落とす原因になる）
// - プルリクエストに貼れる Markdown の表を作る

export type Severity = 'critical' | 'high' | 'moderate' | 'low' | 'info' | 'unknown';
const RANK: Record<Severity, number> = { critical: 5, high: 4, moderate: 3, low: 2, info: 1, unknown: 3 };

export type Finding = {
  ecosystem: 'npm' | 'pypi';
  package: string;
  version?: string;
  id: string;
  aliases: string[];
  title: string;
  severity: Severity;
  url?: string;
  direct?: boolean;
  fix?: string;
  cvss?: number;
};

export class AuditParseError extends Error {}

/** npm audit --json（npm 7 以降の auditReportVersion 2） */
export function parseNpmAudit(json: unknown): Finding[] {
  const r = json as { auditReportVersion?: number; vulnerabilities?: Record<string, unknown>; error?: { summary?: string } };
  if (!r || typeof r !== 'object') throw new AuditParseError('npm audit の出力が JSON ではない');
  if (r.error) throw new AuditParseError(`npm audit が失敗: ${r.error.summary ?? ''}`);
  if (r.auditReportVersion !== 2 || !r.vulnerabilities) throw new AuditParseError('npm 7 以降の npm audit --json（auditReportVersion 2）を渡す');
  const out: Finding[] = [];
  for (const [pkg, raw] of Object.entries(r.vulnerabilities)) {
    const v = raw as { isDirect?: boolean; via?: unknown[]; fixAvailable?: boolean | { name: string; version: string; isSemVerMajor?: boolean }; range?: string };
    const fix =
      v.fixAvailable === true
        ? 'npm audit fix'
        : v.fixAvailable && typeof v.fixAvailable === 'object'
          ? `${v.fixAvailable.name}@${v.fixAvailable.version}${v.fixAvailable.isSemVerMajor ? '（メジャー更新）' : ''}`
          : undefined;
    for (const via of v.via ?? []) {
      if (typeof via === 'string') continue; // 別の脆弱なパッケージを経由しているだけ（そちらで数える）
      const a = via as { source?: number; name?: string; title?: string; url?: string; severity?: Severity; cvss?: { score?: number }; range?: string };
      const ghsa = /GHSA-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}/i.exec(a.url ?? '')?.[0];
      out.push({
        ecosystem: 'npm',
        package: a.name ?? pkg,
        id: ghsa ?? `npm-${a.source ?? '?'}`,
        aliases: a.source !== undefined ? [`npm-${a.source}`] : [],
        title: a.title ?? '',
        severity: (a.severity ?? 'unknown') as Severity,
        url: a.url,
        direct: v.isDirect,
        fix,
        cvss: a.cvss?.score || undefined,
        version: a.range,
      });
    }
  }
  return dedupe(out);
}

/** pip-audit -f json（深刻度は含まれないので unknown。必要なら OSV で引いて埋める） */
export function parsePipAudit(json: unknown): Finding[] {
  const deps = Array.isArray(json) ? json : (json as { dependencies?: unknown[] })?.dependencies;
  if (!Array.isArray(deps)) throw new AuditParseError('pip-audit -f json の出力を渡す');
  const out: Finding[] = [];
  for (const d of deps as { name: string; version?: string; vulns?: { id: string; fix_versions?: string[]; aliases?: string[]; description?: string }[] }[])
    for (const v of d.vulns ?? [])
      out.push({
        ecosystem: 'pypi',
        package: d.name,
        version: d.version,
        id: v.id,
        aliases: v.aliases ?? [],
        title: (v.description ?? '').split('\n')[0]!.slice(0, 120),
        severity: 'unknown',
        fix: v.fix_versions?.length ? `${d.name}>=${v.fix_versions[0]}` : undefined,
      });
  return dedupe(out);
}

const dedupe = (fs: Finding[]) => {
  const m = new Map<string, Finding>();
  for (const f of fs) {
    const k = `${f.ecosystem}|${f.package}|${f.id}`;
    const prev = m.get(k);
    if (!prev || RANK[f.severity] > RANK[prev.severity]) m.set(k, f);
  }
  return [...m.values()];
};

export type Exception = { id: string; package?: string; reason: string; expires: string; owner?: string };

export type GateResult = {
  pass: boolean;
  blocking: Finding[];
  allowed: { finding: Finding; exception: Exception }[];
  belowThreshold: Finding[];
  expired: Exception[];
  unused: Exception[];
  invalid: { exception: Exception; problem: string }[];
};

/**
 * 判定。today は YYYY-MM-DD（その日まで例外は有効）。
 * 例外は id（GHSA / CVE / PYSEC / npm-数字 のどれでも、aliases も見る）と、任意で package で照合する。
 */
export function gate(findings: Finding[], o: { minSeverity?: Severity; exceptions?: Exception[]; today: string; maxExceptionDays?: number }): GateResult {
  const min = RANK[o.minSeverity ?? 'high'];
  const res: GateResult = { pass: true, blocking: [], allowed: [], belowThreshold: [], expired: [], unused: [], invalid: [] };
  const used = new Set<Exception>();
  const valid: Exception[] = [];
  for (const e of o.exceptions ?? []) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.expires) || Number.isNaN(Date.parse(e.expires + 'T00:00:00Z'))) res.invalid.push({ exception: e, problem: '期限が YYYY-MM-DD ではない' });
    else if (!e.reason || e.reason.trim().length < 10) res.invalid.push({ exception: e, problem: '理由が短すぎる（なぜ直せないか・影響しない理由を書く）' });
    else if (o.maxExceptionDays && (Date.parse(e.expires) - Date.parse(o.today)) / 86_400_000 > o.maxExceptionDays)
      res.invalid.push({ exception: e, problem: `期限が ${o.maxExceptionDays} 日より先` });
    else if (e.expires < o.today) res.expired.push(e);
    else valid.push(e);
  }
  for (const f of findings) {
    if (RANK[f.severity] < min) {
      res.belowThreshold.push(f);
      continue;
    }
    const ids = [f.id, ...f.aliases].map((x) => x.toUpperCase());
    const ex = valid.find((e) => ids.includes(e.id.toUpperCase()) && (!e.package || e.package === f.package));
    if (ex) {
      used.add(ex);
      res.allowed.push({ finding: f, exception: ex });
    } else res.blocking.push(f);
  }
  res.unused = valid.filter((e) => !used.has(e) && !findings.some((f) => [f.id, ...f.aliases].map((x) => x.toUpperCase()).includes(e.id.toUpperCase())));
  res.blocking.sort((a, b) => RANK[b.severity] - RANK[a.severity] || a.package.localeCompare(b.package));
  res.pass = res.blocking.length === 0 && res.expired.length === 0 && res.invalid.length === 0;
  return res;
}

const ICON: Record<Severity, string> = { critical: '🟥', high: '🟧', moderate: '🟨', low: '🟦', info: '⬜', unknown: '⬜' };

export function formatGate(r: GateResult) {
  const row = (f: Finding) =>
    `| ${ICON[f.severity]} ${f.severity} | ${f.package}${f.direct === false ? '（間接）' : ''} | ${f.url ? `[${f.id}](${f.url})` : f.id} | ${f.title.replace(/\|/g, '\\|')} | ${f.fix ?? '未提供'} |`;
  const lines = [r.pass ? '✅ 依存関係の脆弱性: 止める基準のものはありません' : `❌ 依存関係の脆弱性: ${r.blocking.length} 件を直す必要があります`];
  if (r.blocking.length) lines.push('', '| 深刻度 | パッケージ | ID | 内容 | 直し方 |', '|---|---|---|---|---|', ...r.blocking.map(row));
  if (r.expired.length) lines.push('', `期限切れの例外（更新するか直す）: ${r.expired.map((e) => `${e.id}（${e.expires}）`).join(', ')}`);
  if (r.invalid.length) lines.push('', `書き方の誤った例外: ${r.invalid.map((x) => `${x.exception.id}: ${x.problem}`).join(' / ')}`);
  if (r.allowed.length) lines.push('', `例外として認めたもの: ${r.allowed.map((a) => `${a.finding.id}（${a.exception.expires} まで）`).join(', ')}`);
  if (r.unused.length) lines.push('', `使われていない例外（消してよい）: ${r.unused.map((e) => e.id).join(', ')}`);
  if (r.belowThreshold.length) lines.push('', `基準未満: ${r.belowThreshold.length} 件`);
  return lines.join('\n');
}
