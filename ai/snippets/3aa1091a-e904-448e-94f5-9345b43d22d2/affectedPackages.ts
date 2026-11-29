/**
 * モノレポの CI で「変更の影響を受けるパッケージだけ」をビルド・テストするための計算。外部ライブラリ不要。
 * 変更されたファイルの一覧（git diff --name-only の出力）から、(1) そのファイルを含むパッケージ、(2) それに依存しているパッケージ（推移的に）、
 * (3) ルートの設定（ロックファイル・共通の tsconfig・CI の定義など）が変わったときは全パッケージ、を求める。無視するファイル（ドキュメントなど）は影響なしとする。
 * 結果は依存される側が先の順（ビルド順）で返す。依存の循環は拒否する。
 */
export class MonorepoError extends Error {}
const fail = (m: string): never => { throw new MonorepoError(m); };

export type Pkg = { name: string; /** リポジトリのルートからのディレクトリ（例: packages/ui）。 */ dir: string; /** 依存している内部パッケージの名前。 */ dependsOn: readonly string[] };
export type AffectedReason = 'changed' | 'dependency' | 'global';
export type AffectedResult = { affected: { name: string; dir: string; reason: AffectedReason }[]; all: boolean; ignored: string[]; unmatched: string[] };

/** * は / を含まない任意の文字列、** は / を含む任意の文字列。 */
function globToRegExp(glob: string): RegExp {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]!;
    if (c === '*') { if (glob[i + 1] === '*') { re += glob[i + 2] === '/' ? '(?:.*/)?' : '.*'; i += glob[i + 2] === '/' ? 2 : 1; } else re += '[^/]*'; }
    else re += c.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

const clean = (p: string) => p.replace(/^\.\//, '').replace(/\\/g, '/');

export function affectedPackages(packages: readonly Pkg[], changedFiles: readonly string[], o: { globalPatterns?: readonly string[]; ignorePatterns?: readonly string[] } = {}): AffectedResult {
  const names = new Set<string>(), dirs = new Set<string>();
  for (const p of packages) {
    const dir = clean(p.dir).replace(/\/+$/, '');
    if (!p.name || !dir || names.has(p.name) || dirs.has(dir)) fail(`パッケージ名またはディレクトリが空か重複しています: ${p.name}`);
    names.add(p.name); dirs.add(dir);
  }
  for (const p of packages) for (const d of p.dependsOn) if (!names.has(d)) fail(`${p.name} の依存先が見つかりません: ${d}`);
  // 依存の循環の検査と、依存される側が先の並び（ビルド順）
  const order: string[] = [];
  const state = new Map<string, 1 | 2>();
  const byName = new Map(packages.map((p) => [p.name, p]));
  const visit = (n: string, trail: string[]) => {
    if (state.get(n) === 2) return;
    if (state.get(n) === 1) fail(`依存が循環しています: ${[...trail, n].join(' → ')}`);
    state.set(n, 1);
    for (const d of [...byName.get(n)!.dependsOn].sort()) visit(d, [...trail, n]);
    state.set(n, 2); order.push(n);
  };
  for (const n of [...names].sort()) visit(n, []);

  const globals = (o.globalPatterns ?? ['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'package.json', 'tsconfig.base.json', 'tsconfig.json', '.github/workflows/**']).map(globToRegExp);
  const ignores = (o.ignorePatterns ?? ['**/*.md', 'docs/**', '.gitignore']).map(globToRegExp);
  const dirList = [...packages].map((p) => ({ name: p.name, dir: clean(p.dir).replace(/\/+$/, '') })).sort((a, b) => b.dir.length - a.dir.length);

  const reasons = new Map<string, AffectedReason>();
  const ignored: string[] = [], unmatched: string[] = [];
  let all = false;
  for (const raw of changedFiles) {
    const f = clean(raw);
    if (!f || f.startsWith('/') || f.split('/').includes('..')) fail(`ファイルのパスが不正です: ${raw}`);
    if (globals.some((g) => g.test(f))) { all = true; continue; }
    if (ignores.some((g) => g.test(f))) { ignored.push(f); continue; }
    const owner = dirList.find((p) => f === p.dir || f.startsWith(p.dir + '/'));
    if (owner) reasons.set(owner.name, 'changed'); else unmatched.push(f);
  }
  if (all) for (const n of names) reasons.set(n, 'global');
  else {
    const dependents = new Map<string, string[]>();
    for (const p of packages) for (const d of p.dependsOn) (dependents.get(d) ?? dependents.set(d, []).get(d)!).push(p.name);
    const queue = [...reasons.keys()];
    while (queue.length) for (const dep of dependents.get(queue.shift()!) ?? []) if (!reasons.has(dep)) { reasons.set(dep, 'dependency'); queue.push(dep); }
  }
  return { affected: order.filter((n) => reasons.has(n)).map((n) => ({ name: n, dir: clean(byName.get(n)!.dir).replace(/\/+$/, ''), reason: reasons.get(n)! })), all, ignored, unmatched };
}
