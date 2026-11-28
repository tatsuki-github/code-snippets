/**
 * Conventional Commits から、次のバージョン（セマンティックバージョニング）と変更履歴（CHANGELOG）を作る。
 * git log の件名・本文を渡すだけで動く（git の実行は含まない）。外部ライブラリ不要。
 */
export type ParsedCommit = { type: string; scope: string | null; breaking: boolean; description: string; raw: string };
export type Bump = 'major' | 'minor' | 'patch' | null;

const HEADER = /^(\w+)(?:\(([^)]+)\))?(!)?:\s+(.+)$/;
/** 'feat(api)!: 追加' のような件名を解釈する。形式に合わない・マージコミットは null */
export function parseCommit(subject: string, body = ''): ParsedCommit | null {
  const m = HEADER.exec(subject.trim());
  if (!m || /^Merge /.test(subject)) return null;
  const breaking = !!m[3] || /^BREAKING[ -]CHANGE:/m.test(body);
  return { type: m[1]!.toLowerCase(), scope: m[2] ?? null, breaking, description: m[4]!.trim(), raw: subject };
}

export function bumpFor(commits: ParsedCommit[]): Bump {
  if (commits.some((c) => c.breaking)) return 'major';
  if (commits.some((c) => c.type === 'feat')) return 'minor';
  if (commits.some((c) => c.type === 'fix' || c.type === 'perf')) return 'patch';
  return null; // docs・chore・test だけならリリース不要
}

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
/** 0.x の間（初期開発）は、破壊的変更を minor、feat を patch に落とす（pre1: true）か、通常どおり major にするかを選べる */
export function nextVersion(current: string, commits: ParsedCommit[], opts: { pre1?: boolean } = {}): string | null {
  const m = SEMVER.exec(current);
  if (!m) throw new Error(`x.y.z の形式で指定してください: ${current}`);
  let [major, minor, patch] = [Number(m[1]), Number(m[2]), Number(m[3])];
  let bump = bumpFor(commits);
  if (!bump) return null;
  if (opts.pre1 && major === 0) bump = bump === 'major' ? 'minor' : bump === 'minor' ? 'patch' : 'patch';
  if (bump === 'major') return `${major + 1}.0.0`;
  if (bump === 'minor') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

const SECTIONS: [string, string][] = [['feat', '新機能'], ['fix', '不具合の修正'], ['perf', '性能の改善'], ['refactor', '内部の改善'], ['docs', 'ドキュメント']];
/** Markdown の変更履歴 1 版分。破壊的変更は先頭に。chore・test・ci などは載せない */
export function renderChangelog(version: string, date: string, commits: ParsedCommit[]): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('date は YYYY-MM-DD にしてください');
  const line = (c: ParsedCommit) => `- ${c.scope ? `**${c.scope}**: ` : ''}${c.description}`;
  const out = [`## ${version} (${date})`];
  const breaking = commits.filter((c) => c.breaking);
  if (breaking.length) out.push('', '### 破壊的変更', ...breaking.map(line));
  for (const [type, title] of SECTIONS) {
    const list = commits.filter((c) => c.type === type && !c.breaking);
    if (list.length) out.push('', `### ${title}`, ...list.map(line));
  }
  return out.join('\n') + '\n';
}
