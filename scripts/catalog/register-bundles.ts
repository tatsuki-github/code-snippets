/**
 * Register multi-file candidates that register-from-scan.ts rejects for relative imports,
 * plus standalone React hooks. The relative-import closure is flattened into one snippet.
 * Usage: tsx scripts/catalog/register-bundles.ts [--dry]
 */
import { createHash, randomUUID } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { CatalogStore, projectRoot } from '../../backend/src/catalog/store';
import { analyzeFiles } from '../../backend/src/catalog/analyze';
import { normalizeSnippet } from '../../shared/snippet';

const DRY = process.argv.includes('--dry');
const WORK_ROOT = join(projectRoot, '..', '..');
const HOME = homedir();
const relOf = (full: string) => (full.startsWith(WORK_ROOT + '/') ? relative(WORK_ROOT, full) : relative(HOME, full)).replace(/^aiplatform\//, '');
const SKIP_DIR = /(^|[\\/])(node_modules|\.venv|dist|dist-mcp|coverage|\.git|__pycache__|site-packages|vendor|target|\.next|out|build|code-snippets)([\\/]|$)/i;
const ROOTS = readdirSync(HOME, { withFileTypes: true })
  .filter((e) => e.isDirectory() && !/^(Library|Downloads|Applications|Movies|Music|Pictures|Public|\.[^/]*)$/.test(e.name))
  .map((e) => join(HOME, e.name));

const EXT = ['.ts', '.tsx', '.js', '.jsx'];
const MAX_FILES = 5;
const MAX_LINES = 400;
const ALLOWED_EXTERNAL = new Set(['react', 'react-dom', 'express', 'zod', 'semver']);
const BAD_NAME = /(apply_|import_|test_|\.test\.|\.spec\.|Example\.|Preview\.|authCentral|authSession|authMe|ensureAdmin|Billing|Workspace|VectorStore|Voucher|Chatbot|Entra|Graph|Cosmos|Blob|Redis|Msal|SidCookie|SamlBootstrap|MenusSync|getUserBy|\.d\.ts$)/i;
const APP_SPECIFIC = /(ciam|legacy|[Mm]igration|tests[\\/]helpers|ApiLog|apiLog|useScopedApi|AppInsights|defaultGroup|ragContent|nova[\\/]model|sidebarSessionLists|chat-sessions|limitDialogState|simpleAiAgent|tokenLimitApiError|chatSseTokenLimit|prepareAuthRefresh|emailLoginUsername|contactValidation|cookieFilter|useResetSidebar|useGlobalScrollbars)/;
const BAD_CODE =
  /(import\.meta\.env|process\.env|api[_-]?key\s*[:=]|password\s*[:=]\s*['"][^'"]+['"]|BEGIN (RSA |OPENSSH )?PRIVATE|\/Users\/\w+|SpeechRecognition|useAppStore|getMenusSync|from ['"]@\/|from ['"]~\/)/i;

async function walk(dir: string, out: string[] = []): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const full = join(dir, e.name);
    if (SKIP_DIR.test(full)) continue;
    if (e.isDirectory()) await walk(full, out);
    else if (e.isFile() && EXT.includes(extname(e.name))) out.push(full);
  }
  return out;
}

function imports(code: string): string[] {
  return [...code.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
}

async function resolveRel(from: string, spec: string): Promise<string | null> {
  const base = resolve(dirname(from), spec);
  for (const c of [base, ...EXT.map((e) => base + e), ...EXT.map((e) => join(base, 'index' + e))]) {
    try {
      const code = await readFile(c, 'utf8');
      if (extname(c)) return c && code !== undefined ? c : null;
    } catch {
      /* try next */
    }
  }
  return null;
}

type Closure = { files: { path: string; code: string }[] } | { reject: string };

async function closure(main: string): Promise<Closure> {
  const seen = new Map<string, string>();
  const queue: [string, number][] = [[main, 0]];
  while (queue.length) {
    const [p, depth] = queue.shift()!;
    if (seen.has(p)) continue;
    let code: string;
    try {
      code = await readFile(p, 'utf8');
    } catch {
      return { reject: '読取失敗' };
    }
    if (BAD_CODE.test(code)) return { reject: '環境依存/秘密' };
    if (BAD_NAME.test(basename(p)) && p !== main) return { reject: `依存がアプリ固有: ${basename(p)}` };
    seen.set(p, code);
    if (seen.size > MAX_FILES) return { reject: 'ファイル数超過' };
    for (const spec of imports(code)) {
      if (spec.startsWith('.')) {
        if (depth >= 2) return { reject: '依存が深い' };
        const r = await resolveRel(p, spec);
        if (!r) return { reject: `解決不可: ${spec}` };
        queue.push([r, depth + 1]);
      } else if (!spec.startsWith('node:')) {
        const root = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
        if (!ALLOWED_EXTERNAL.has(root)) return { reject: `外部依存: ${root}` };
      }
    }
  }
  const files = [...seen].map(([path, code]) => ({ path, code }));
  const names = files.map((f) => basename(f.path));
  if (new Set(names).size !== names.length) return { reject: 'ファイル名衝突' };
  if (files.some((f) => !/^[\w.-]+\.(tsx?|jsx?)$/.test(basename(f.path)))) return { reject: 'ファイル名不正' };
  if (files.reduce((n, f) => n + f.code.split('\n').length, 0) > MAX_LINES) return { reject: '行数超過' };
  return { files };
}

function flatten(code: string): string {
  // './x' / '../a/x' / '../x.js' -> './x'
  return code.replace(/(from\s*['"]|import\s*\(\s*['"])(\.{1,2}\/[^'"]*)(['"])/g, (_m, a, spec: string, c) => {
    const b = basename(spec).replace(/\.(tsx?|jsx?)$/, '');
    return `${a}./${b}${c}`;
  });
}

function gitCommit(p: string): string | null {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: dirname(p), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

const store = new CatalogStore();
const existing = await store.list();
const bySource = new Set(existing.map((s) => String(s.source?.path ?? '').replace(/\\/g, '/')).filter(Boolean));
const byHash = new Set(existing.map((s) => String(s.source?.sha256 ?? '')).filter(Boolean));
const names = new Set(existing.flatMap((s) => s.files.map((f) => f.name.toLowerCase())));
const hashes = new Set(existing.flatMap((s) => s.files.map((f) => createHash('sha256').update(f.code).digest('hex'))));

// Main-file candidates: utils/lib files rejected earlier for relative imports, and hooks.
const report = JSON.parse(await readFile(join(projectRoot, 'reports/reuse-candidates.json'), 'utf8')) as { adopted: { path: string; score: number; lines: number }[] };
const mains = new Set<string>();
for (const a of report.adopted) if (a.score >= 60 && a.lines <= 250) mains.add(a.path);
const all: string[] = [];
for (const r of ROOTS) await walk(r, all);
for (const f of all) if (/[\\/]use[A-Z][\w]*\.(ts|tsx)$/.test(f) && /[\\/](frontend|src|hooks)[\\/]/.test(f)) mains.add(f);

const rejects = new Map<string, number>();
const chosen: { main: string; files: { path: string; code: string }[] }[] = [];
for (const m of [...mains].sort()) {
  const rel = relOf(m);
  const name = basename(m);
  if (APP_SPECIFIC.test(rel)) continue;
  if (bySource.has(rel) || BAD_NAME.test(name) || names.has(name.toLowerCase())) continue;
  if (!EXT.includes(extname(m))) continue;
  const c = await closure(m);
  if ('reject' in c) {
    rejects.set(c.reject.split(':')[0], (rejects.get(c.reject.split(':')[0]) ?? 0) + 1);
    continue;
  }
  const mainCode = c.files.find((f) => f.path === m)!.code;
  const h = createHash('sha256').update(mainCode).digest('hex');
  if (byHash.has(h) || hashes.has(h)) continue;
  // Only genuine bundles (relative deps) or hooks; plain single files are handled by register-from-scan.
  if (c.files.length === 1 && !/use[A-Z]/.test(name)) continue;
  if (!/\bexport\s+(default\s+)?(async\s+)?(function|const|class)\b/.test(mainCode)) continue;
  chosen.push({ main: m, files: c.files });
  byHash.add(h);
  names.add(name.toLowerCase());
}
const perDir = new Map<string, number>();
const final = chosen.filter((c) => {
  const k = relOf(c.main).split('/').slice(0, 3).join('/');
  const n = perDir.get(k) ?? 0;
  perDir.set(k, n + 1);
  return n < 12;
});
console.log(`bundles: ${final.length} (reject reasons: ${JSON.stringify([...rejects])})`);
if (DRY) {
  for (const c of final) console.log(' ', relOf(c.main), c.files.length);
  process.exit(0);
}

const now = new Date().toISOString();
const registered: string[] = [];
for (const c of final) {
  const mainName = basename(c.main);
  const stem = mainName.replace(/\.[^.]+$/, '');
  const files = c.files.map((f) => ({
    name: basename(f.path),
    language: 'typescript',
    code: flatten(f.code).replace(/\r\n/g, '\n'),
    role: 'implementation' as const,
  }));
  const analyzed = analyzeFiles(files);
  const mainFile = files.find((f) => f.name === mainName)!;
  const fn = [...mainFile.code.matchAll(/\bexport\s+(?:async\s+)?(?:function|const|class)\s+([A-Za-z_]\w*)/g)].map((m) => m[1])[0];
  const isDefault = !fn && /export default/.test(mainFile.code);
  const example = {
    name: 'Example.ts',
    language: 'typescript',
    code: fn ? `import { ${fn} } from './${stem}';\nexport const example = typeof ${fn};\n` : isDefault ? `import ${stem} from './${stem}';\nexport const example = typeof ${stem};\n` : `import './${stem}';\nexport const example = true;\n`,
    role: 'example' as const,
  };
  const isHook = /^use[A-Z]/.test(stem);
  const hasReact = analyzed.imports.some((i) => i === 'react' || i.startsWith('react-dom'));
  const usesNode = analyzed.imports.some((i) => i.startsWith('node:'));
  const rel = relOf(c.main);
  const commit = gitCommit(c.main);
  const lead = mainFile.code.match(/\/\*\*([\s\S]*?)\*\//)?.[1]?.split(/\r?\n/).map((l) => l.replace(/^\s*\*\s?/, '').trim()).find((l) => l && !l.startsWith('@'));
  const purpose = (lead || `${stem} の再利用可能な${isHook ? 'フック' : '処理'}。`).slice(0, 120);
  const deps = new Map<string, { name: string; range: string | null; kind: 'builtin' | 'runtime'; notes: string }>();
  for (const x of analyzed.imports.filter((x) => !x.startsWith('.'))) {
    const name = x.startsWith('node:') ? x.slice(5).split('/')[0] : x.startsWith('@') ? x.split('/').slice(0, 2).join('/') : x.split('/')[0];
    deps.set(name, { name, range: null, kind: x.startsWith('node:') ? 'builtin' : 'runtime', notes: x.startsWith('node:') ? 'Node.js builtin' : '元コードに依存。' });
  }
  const snippet = normalizeSnippet({
    schemaVersion: 2,
    id: randomUUID(),
    title: stem,
    description: [purpose, `前提・注意: 抽出元は ${rel}。同梱ファイル: ${files.map((f) => f.name).join(', ')}。利用先の規約に合わせて調整する。`, `出典: ${rel}${commit ? ` (commit ${commit})` : ''}`, '抽出時の変更: 相対importを同一ディレクトリ向けに書き換え。'].join('\n'),
    technologies: hasReact ? ['React', 'TypeScript'] : ['TypeScript'],
    category: isHook ? 'Hooks' : 'Utilities',
    tags: [isHook ? 'hook' : 'bundle', 'scanned', hasReact ? 'react' : 'typescript'],
    files: [...files, example],
    favorite: false,
    createdAt: now,
    updatedAt: now,
    revision: 1,
    reuse: {
      status: 'ready',
      purpose,
      useCases: [`${stem} の処理を他プロジェクトで再利用するとき。`, purpose],
      notFor: ['アプリ固有の配線・画面全体の代替'],
      aliases: [stem, isHook ? 'フック' : '共通処理', 'hook'].filter(Boolean),
      runtime: hasReact ? 'browser' : usesNode ? 'node' : 'universal',
      ssr: hasReact ? 'client-only' : 'compatible',
      dependencies: [...deps.values()],
      requirements: [hasReact ? 'React 18以上が必要。' : usesNode ? 'Node.js で使用する（node: の組み込みモジュールを使う）。' : '必要な標準APIが実行環境にあることを確認する。'],
      exports: analyzed.exports,
      exampleFiles: ['Example.ts'],
      steps: ['対象アプリのルールと既存実装を確認する。', `同梱ファイル(${files.map((f) => f.name).join(', ')})を同じディレクトリに配置する。`, 'Example.ts を参考に呼び出す。'],
      adaptations: ['配置先・名前を対象アプリの規約に合わせる。'],
      invariants: ['入力条件とエラー時の挙動を維持する。'],
      limitations: ['個別アプリとの組み合わせは未検証。', '利用先での動作を検証する。'],
      checks: ['対象アプリの型チェックを実行する。', '使用例の入出力を確認する。'],
    },
    source: { path: rel, commit, sha256: createHash('sha256').update(mainFile.code).digest('hex'), modified: true, scannedFrom: rel },
    provenance: c.files.map((f) => ({ file: basename(f.path), path: relOf(f.path), commit: gitCommit(f.path), note: 'スキャン抽出（相対import書き換えあり）。' })),
  });
  await store.write(snippet);
  registered.push(`${snippet.id} ${rel}`);
}
await writeFile(join(projectRoot, 'reports/register-bundles.json'), JSON.stringify({ added: registered.length, registered }, null, 2) + '\n');
console.log(`registered ${registered.length} bundle/hook snippets`);
