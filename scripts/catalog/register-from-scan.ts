/**
 * Register high-purity candidates from reports/reuse-candidates.json.
 * Strict filter: few deps, no app wiring, self-contained exports.
 */
import { createHash, randomUUID } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { CatalogStore, projectRoot } from '../../backend/src/catalog/store';
import { analyzeFiles } from '../../backend/src/catalog/analyze';
import { normalizeSnippet, type Snippet } from '../../shared/snippet';

type Adopted = {
  path: string;
  rel: string;
  ext: string;
  lines: number;
  score: number;
  sha256: string;
  reasons: string[];
};

const report = JSON.parse(
  await readFile(join(projectRoot, 'reports/reuse-candidates.json'), 'utf8'),
) as { adopted: Adopted[] };

const ONE_OFF =
  /(apply_|import_|demote_|promote_|enrich_|generate_|jobcan_|ocr_|pack_|lint_|add_daily|build_personal|test_|__init__|\.test\.|\.spec\.|Example\.|Preview\.)/i;
const APPISH_NAME =
  /(authCentral|authSession|authMe|ensureAdmin|Billing|Workspace|VectorStore|Voucher|Chatbot|Entra|Graph|Cosmos|Blob|Redis|Msal|SidCookie|SamlBootstrap|MenusSync|getUserBy)/i;

function langMeta(ext: string): { language: string; technology: string; runtime: Snippet['reuse']['runtime'] } {
  switch (ext) {
    case '.py':
      return { language: 'python', technology: 'Python', runtime: 'universal' };
    case '.sh':
      return { language: 'shell', technology: 'Shell', runtime: 'node' };
    case '.ps1':
      return { language: 'powershell', technology: 'PowerShell', runtime: 'node' };
    case '.sql':
      return { language: 'sql', technology: 'SQL', runtime: 'universal' };
    case '.go':
      return { language: 'go', technology: 'Go', runtime: 'universal' };
    case '.tsx':
    case '.jsx':
      return { language: 'tsx', technology: 'React', runtime: 'browser' };
    default:
      return { language: 'typescript', technology: 'TypeScript', runtime: 'universal' };
  }
}

function listImports(code: string, ext: string): string[] {
  const out: string[] = [];
  if (ext === '.py') {
    for (const m of code.matchAll(/^(?:from\s+(\S+)\s+import|import\s+(\S+))/gm)) {
      out.push((m[1] || m[2]).split('.')[0]);
    }
    return out;
  }
  for (const m of code.matchAll(/from\s+['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]|require\(\s*['"]([^'"]+)['"]\s*\)/g)) {
    out.push(m[1] || m[2] || m[3]);
  }
  return out;
}

function isPure(code: string, ext: string, rel: string): { ok: boolean; reason?: string } {
  const name = basename(rel);
  if (ONE_OFF.test(name) || ONE_OFF.test(rel)) return { ok: false, reason: 'ワンオフ/テスト' };
  if (APPISH_NAME.test(name)) return { ok: false, reason: 'アプリ固有名' };
  if (code.length > 40_000) return { ok: false, reason: '大きすぎる' };
  if (/(api[_-]?key\s*[:=]|password\s*[:=]\s*['"][^'"]+['"]|BEGIN PRIVATE KEY)/i.test(code)) {
    return { ok: false, reason: '秘密情報の疑い' };
  }
  const imports = listImports(code, ext);
  if (ext === '.py') {
    const std = new Set([
      'os', 'sys', 're', 'json', 'csv', 'math', 'typing', 'dataclasses', 'pathlib', 'datetime',
      'collections', 'functools', 'itertools', 'hashlib', 'subprocess', 'argparse', 'logging',
      'tempfile', 'shutil', 'time', 'uuid', 'copy', 'enum', 'abc', 'contextlib', 'io', 'textwrap',
      'yaml', 'yaml_io',
    ]);
    const bad = imports.filter((i) => !std.has(i) && !i.startsWith('.'));
    // allow same-package relative and common light deps yaml
    if (bad.length > 2) return { ok: false, reason: `Python依存多: ${bad.slice(0, 5).join(',')}` };
    if (!/^def |^class |^async def /m.test(code)) return { ok: false, reason: 'def/classなし' };
    return { ok: true };
  }
  if (ext === '.sh' || ext === '.ps1') {
    if (code.split(/\r?\n/).length > 120) return { ok: false, reason: 'スクリプト長すぎ' };
    return { ok: true };
  }
  // TS/JS: must be self-contained (no relative imports, no Vite env)
  if (/import\.meta\.env/.test(code)) return { ok: false, reason: 'import.meta.env' };
  if (/\bwindow\.\w+\s*=/.test(code)) return { ok: false, reason: 'window 拡張' };
  if (/\b(SpeechRecognition|webkitSpeechRecognition)\b/.test(code)) return { ok: false, reason: 'DOM特殊型' };
  const relImports = imports.filter((i) => i.startsWith('.'));
  if (relImports.length) return { ok: false, reason: `相対依存: ${relImports[0]}` };
  const external = imports.filter((i) => !i.startsWith('.') && !i.startsWith('node:'));
  const allowedExt = new Set(['express', 'zod', 'semver']);
  const unknown = external.filter((i) => {
    const root = i.startsWith('@') ? i.split('/').slice(0, 2).join('/') : i.split('/')[0];
    return !allowedExt.has(root);
  });
  if (unknown.length) return { ok: false, reason: `外部依存: ${unknown.slice(0, 3).join(',')}` };
  if (!/\bexport\s+(async\s+)?(function|const|class)\b/.test(code)) {
    return { ok: false, reason: '値のexportなし' };
  }
  // Skip type-only modules (examples would break)
  const valueExports = (code.match(/\bexport\s+(async\s+)?(function|const|class)\b/g) || []).length;
  if (valueExports === 0) return { ok: false, reason: '実行可能なexportなし' };
  return { ok: true };
}

function buildExample(fileName: string, ext: string, code: string, exports: Snippet['reuse']['exports']): string {
  const stem = fileName.replace(/\.[^.]+$/, '');
  if (ext === '.py') {
    const fn = exports.find((e) => e.file === fileName)?.name || stem;
    return `from ${stem} import ${fn}\n\n# 利用例: ${fn} の入出力を対象アプリで確認する\nprint(${fn})\n`;
  }
  if (ext === '.sh' || ext === '.ps1') {
    return `# 例: ${fileName} を配置し、シェルから実行する\n# ./${fileName}\n`;
  }
  // Prefer callable/value exports; never import type-only names as values
  const valueNames = [...code.matchAll(/\bexport\s+(?:async\s+)?(?:function|const|class)\s+([A-Za-z_][\w]*)/g)].map(
    (m) => m[1],
  );
  const name = valueNames[0] || stem;
  return `import { ${name} } from './${stem}';\nexport const example = typeof ${name};\n`;
}

function purposeFromCode(rel: string, code: string): string {
  const block = code.match(/\/\*\*([\s\S]*?)\*\//)?.[1] || code.match(/"""([\s\S]*?)"""/)?.[1] || '';
  const line = block
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*\*\s?/, '').trim())
    .find((l) => l && !l.startsWith('@'));
  if (line) return line.slice(0, 120);
  return `${basename(rel)} の再利用可能な処理。`;
}

function gitCommit(filePath: string): string | null {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: dirname(filePath),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

const store = new CatalogStore();
const existing = await store.list();
const bySource = new Set(
  existing.map((s) => (typeof s.source?.path === 'string' ? s.source.path.replace(/\\/g, '/') : '')).filter(Boolean),
);
const byHash = new Set(
  existing.map((s) => (typeof s.source?.sha256 === 'string' ? s.source.sha256 : '')).filter(Boolean),
);

const selected: Adopted[] = [];
const skipped: { rel: string; reason: string }[] = [];

for (const c of report.adopted) {
  if (c.score < 70) {
    skipped.push({ rel: c.rel, reason: 'score<70' });
    continue;
  }
  if (c.lines > 350) {
    skipped.push({ rel: c.rel, reason: 'lines>350' });
    continue;
  }
  const short = c.rel.replace(/^aiplatform\//, '');
  if (bySource.has(c.rel) || bySource.has(short)) {
    skipped.push({ rel: c.rel, reason: 'already registered path' });
    continue;
  }
  if (byHash.has(c.sha256)) {
    skipped.push({ rel: c.rel, reason: 'already registered hash' });
    continue;
  }
  let code: string;
  try {
    code = await readFile(c.path, 'utf8');
  } catch {
    skipped.push({ rel: c.rel, reason: 'read fail' });
    continue;
  }
  const purity = isPure(code, c.ext, c.rel);
  if (!purity.ok) {
    skipped.push({ rel: c.rel, reason: purity.reason || 'impure' });
    continue;
  }
  selected.push(c);
}

// Prefer diversity: cap per directory prefix
const capped: Adopted[] = [];
const perDir = new Map<string, number>();
for (const c of selected.sort((a, b) => b.score - a.score)) {
  const dir = c.rel.split('/').slice(0, 3).join('/');
  const n = perDir.get(dir) || 0;
  if (n >= 25) continue;
  perDir.set(dir, n + 1);
  capped.push(c);
}

const now = new Date().toISOString();
let added = 0;
const registered: string[] = [];

for (const c of capped) {
  const code = await readFile(c.path, 'utf8');
  const fileName = basename(c.path).replace(/[^\w.-]/g, '_');
  // ensure allowed extension preserved
  const ext = extname(c.path).toLowerCase();
  const safeName = fileName.endsWith(ext) ? fileName : `${fileName}${ext}`;
  const meta = langMeta(ext);
  const exampleName = ext === '.py' ? 'example.py' : ext === '.sh' ? 'example.sh' : ext === '.ps1' ? 'example.ps1' : 'Example.ts';
  const sourcePath = c.rel.replace(/^aiplatform\//, '');
  if (bySource.has(sourcePath) || bySource.has(c.rel)) continue;

  const purpose = purposeFromCode(c.rel, code);
  const implFile = {
    name: safeName,
    language: meta.language,
    code: code.replace(/\r\n/g, '\n'),
    role: 'implementation' as const,
  };
  const analyzed = analyzeFiles([implFile]);
  // node: の組み込みモジュールを使う TS/JS はブラウザでは動かないので、universal ではなく node にする
  const runtime = meta.runtime === 'universal' && analyzed.imports.some((x) => x.startsWith('node:')) ? 'node' : meta.runtime;
  const exampleCode = buildExample(safeName, ext, code, analyzed.exports);
  const exampleFile = {
    name: exampleName,
    language: meta.language === 'tsx' ? 'typescript' : meta.language,
    code: exampleCode.endsWith('\n') ? exampleCode : exampleCode + '\n',
    role: 'example' as const,
  };

  const deps = analyzed.imports
    .filter((x) => !x.startsWith('.'))
    .map((x) => {
      const name = x.startsWith('node:')
        ? x.slice(5).split('/')[0]
        : x.startsWith('@')
          ? x.split('/').slice(0, 2).join('/')
          : x.split('/')[0];
      return {
        name,
        range: null as string | null,
        kind: (x.startsWith('node:') ? 'builtin' : 'runtime') as 'builtin' | 'runtime',
        notes: x.startsWith('node:') ? 'Node.js builtin' : '元コードに依存。',
      };
    });
  // dedupe deps
  const depMap = new Map(deps.map((d) => [d.name, d]));

  const commit = gitCommit(c.path);
  const snippet = normalizeSnippet({
    schemaVersion: 2,
    id: randomUUID(),
    title: safeName.replace(/\.[^.]+$/, ''),
    description: [
      purpose,
      `前提・注意: 抽出元は ${sourcePath}。利用先の規約に合わせて調整する。`,
      `出典: ${sourcePath}${commit ? ` (commit ${commit})` : ''}`,
      '抽出時の変更: 変更なし。',
    ].join('\n'),
    technologies: [meta.technology],
    category: 'Utilities',
    tags: [meta.language, 'scanned', ...c.reasons.slice(0, 2).map((r) => r.slice(0, 20))],
    files: [implFile, exampleFile],
    favorite: false,
    createdAt: now,
    updatedAt: now,
    revision: 1,
    reuse: {
      status: 'ready',
      purpose,
      useCases: [`${safeName} の処理を他プロジェクトで再利用するとき。`, purpose],
      notFor: ['アプリ固有の配線・画面全体の代替'],
      aliases: [safeName.replace(/\.[^.]+$/, ''), meta.language, '共通処理', '関数'],
      runtime,
      ssr: runtime === 'browser' ? 'client-only' : 'compatible',
      dependencies: [...depMap.values()],
      requirements: [
        meta.language === 'python'
          ? 'Python 3 系で実行できることを確認する。'
          : runtime === 'node'
            ? 'Node.js / シェル環境で使用する。'
            : '必要な標準APIが実行環境にあることを確認する。',
      ],
      exports: analyzed.exports,
      exampleFiles: [exampleName],
      steps: [
        '対象アプリのルールと既存実装を確認する。',
        `実装ファイル ${safeName} を配置し、import/パスを調整する。`,
        `${exampleName} を参考に呼び出す。`,
      ],
      adaptations: ['配置先・名前を対象アプリの規約に合わせる。'],
      invariants: ['入力条件とエラー時の挙動を維持する。'],
      limitations: ['個別アプリとの組み合わせは未検証。', '利用先での動作を検証する。'],
      checks: ['対象アプリの型チェック／構文チェックを実行する。', '使用例の入出力を確認する。'],
    },
    source: {
      path: sourcePath,
      commit,
      sha256: createHash('sha256').update(code).digest('hex'),
      modified: false,
      scannedFrom: c.rel,
    },
    provenance: [
      {
        file: safeName,
        path: sourcePath,
        commit,
        note: 'スキャン抽出。',
      },
    ],
  });

  await store.write(snippet);
  bySource.add(sourcePath);
  byHash.add(c.sha256);
  registered.push(`${snippet.id} ${sourcePath}`);
  added++;
}

await mkdir(join(projectRoot, 'reports'), { recursive: true });
await writeFile(
  join(projectRoot, 'reports/register-from-scan.json'),
  JSON.stringify(
    {
      added,
      selected: selected.length,
      capped: capped.length,
      skipped: skipped.length,
      registered,
      skippedSample: skipped.slice(0, 100),
    },
    null,
    2,
  ) + '\n',
);
console.log(`registered ${added} snippets (selected=${selected.length}, capped=${capped.length}, skipped=${skipped.length})`);
