/**
 * Scan Documents/t-tsuchiyama for reusable code candidates.
 * Writes reports/reuse-candidates.json (adopted + rejected with reasons).
 */
import { createHash } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, extname, join, relative, resolve } from 'node:path';
import { CatalogStore, projectRoot } from '../../backend/src/catalog/store';

const WORK_ROOT = join(projectRoot, '..', '..'); // aiplatform/code-snippets -> ../.. (paths stay relative to this for compatibility)
const HOME = homedir();
// SCAN_ROOTS=dir1:dir2 overrides; default scans the whole home directory except system/cache/download areas.
const SCAN_ROOTS = process.env.SCAN_ROOTS
  ? process.env.SCAN_ROOTS.split(':').map((p) => resolve(p))
  : readdirSync(HOME, { withFileTypes: true })
      .filter((e) => e.isDirectory() && !/^(Library|Downloads|Applications|Movies|Music|Pictures|Public|\.[^/]*)$/.test(e.name))
      .map((e) => join(HOME, e.name));
const SELF = join(projectRoot);
const SCAN_ROOT = WORK_ROOT;
const relOf = (full: string) => (full.startsWith(WORK_ROOT + '/') ? relative(WORK_ROOT, full) : relative(HOME, full));
const REPORT_DIR = join(projectRoot, 'reports');
const ALLOWED_EXT = new Set(['.ts', '.tsx', '.js', '.jsx', '.py', '.sh', '.ps1', '.sql', '.go']);
const SKIP_DIR = /(^|[\\/])(node_modules|\.venv|dist|dist-mcp|coverage|\.git|__pycache__|site-packages|vendor|target|\.next|out|build|lcov-report)([\\/]|$)/i;
const SLIDE_LAYOUTS = /slide-gen[\\/]scripts[\\/]layouts/i;
const SECRET_HINT = /(api[_-]?key|secret|password|private[_-]?key|BEGIN (RSA |OPENSSH )?PRIVATE)/i;
const APP_COUPLED =
  /(getMenusSync|getWorkspacesContainer|useAppStore|process\.env\.|AZURE_|COSMOS_|from ['"]\.\.\/(services|config|menus|types))/;

type Candidate = {
  path: string;
  rel: string;
  ext: string;
  bytes: number;
  lines: number;
  score: number;
  reasons: string[];
  sha256: string;
};

type Rejected = { path: string; rel: string; reason: string; sha256?: string };

async function walk(dir: string, out: string[] = []): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const full = join(dir, e.name);
    if (SKIP_DIR.test(full) || full === SELF) continue;
    if (e.isDirectory()) await walk(full, out);
    else if (e.isFile() && ALLOWED_EXT.has(extname(e.name).toLowerCase())) out.push(full);
  }
  return out;
}

function preferredPath(rel: string): boolean {
  const n = rel.replace(/\\/g, '/').toLowerCase();
  return (
    /\/utils\//.test(n) ||
    /\/helpers\//.test(n) ||
    /\/lib\//.test(n) ||
    n.includes('knowledge/scripts') ||
    n.includes('knowledge/プログラム') ||
    /\/rd-[^/]+\/.*utils\//.test(n)
  );
}

function scoreFile(rel: string, code: string, lines: number): { score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];
  if (preferredPath(rel)) {
    score += 40;
    reasons.push('utils/helpers/lib優先パス');
  }
  if (lines <= 200) {
    score += 25;
    reasons.push('200行以下');
  } else if (lines <= 500) {
    score += 10;
    reasons.push('500行以下');
  } else {
    score -= 40;
    reasons.push('500行超');
  }
  const importCount = (code.match(/^\s*(import |from |require\()/gm) || []).length;
  if (importCount <= 3) {
    score += 20;
    reasons.push('依存少');
  } else if (importCount <= 8) {
    score += 5;
  } else {
    score -= 15;
    reasons.push('依存多');
  }
  if (
    /\bexport (function|const|class|type|async function)\b/.test(code) ||
    /^def |^class |^func /m.test(code)
  ) {
    score += 20;
    reasons.push('export/defあり');
  }
  if (
    /(format|parse|normalize|validate|escape|mask|sanitize|is[A-Z]|to[A-Z]|from[A-Z]|encode|decode)/.test(
      code,
    )
  ) {
    score += 15;
    reasons.push('変換・検証系');
  }
  if (APP_COUPLED.test(code)) {
    score -= 35;
    reasons.push('アプリ固有依存');
  }
  if (SECRET_HINT.test(code)) {
    score -= 100;
    reasons.push('秘密情報の疑い');
  }
  if (/\.(tsx)$/.test(rel) && /export (default )?function|export const \w+ = \(/.test(code)) {
    // UI components already largely covered; prefer pure utils unless small hook
    if (!/use[A-Z]/.test(basename(rel))) score -= 10;
  }
  if (/Page\.tsx$|routes?\.ts$|index\.ts$|main\.ts$|App\.tsx$/.test(rel)) {
    score -= 50;
    reasons.push('画面・入口ファイル');
  }
  return { score, reasons };
}

const store = new CatalogStore();
const existing = await store.list();
const registeredPaths = new Set(
  existing
    .map((s) => (typeof s.source?.path === 'string' ? s.source.path.replace(/\\/g, '/') : ''))
    .filter(Boolean),
);
const registeredHashes = new Set(
  existing
    .map((s) => (typeof s.source?.sha256 === 'string' ? s.source.sha256 : ''))
    .filter(Boolean),
);

const files: string[] = [];
for (const r of SCAN_ROOTS) await walk(r, files);
const adopted: Candidate[] = [];
const rejected: Rejected[] = [];
const seenHash = new Set<string>();
let slideLayoutsKept = false;

for (const full of files) {
  const rel = relOf(full).replace(/\\/g, '/');
  if (!preferredPath(rel) && !/\.(py|sh|ps1)$/.test(rel)) {
    // Still consider non-preferred only if under aiplatform utils-like; otherwise skip lightly
    if (!/aiplatform\/[^/]+\/(backend|frontend)\/src\/utils\//.test(rel)) continue;
  }
  if (SLIDE_LAYOUTS.test(rel)) {
    if (slideLayoutsKept) {
      rejected.push({ path: full, rel, reason: 'slide-gen layouts 重複' });
      continue;
    }
    slideLayoutsKept = true;
  }
  if (registeredPaths.has(rel) || [...registeredPaths].some((p) => rel.endsWith(p) || p.endsWith(rel))) {
    rejected.push({ path: full, rel, reason: '既登録 source.path' });
    continue;
  }
  // Also match paths stored as narekomu-ai-*/... without t-tsuchiyama prefix
  const short = rel.replace(/^aiplatform\//, '');
  if (registeredPaths.has(short)) {
    rejected.push({ path: full, rel, reason: '既登録 source.path' });
    continue;
  }

  let code: string;
  let st;
  try {
    st = await stat(full);
    if (st.size > 120_000) {
      rejected.push({ path: full, rel, reason: 'ファイル过大' });
      continue;
    }
    code = await readFile(full, 'utf8');
  } catch {
    rejected.push({ path: full, rel, reason: '読取失敗' });
    continue;
  }
  const sha256 = createHash('sha256').update(code).digest('hex');
  if (seenHash.has(sha256) || registeredHashes.has(sha256)) {
    rejected.push({ path: full, rel, reason: '内容重複', sha256 });
    continue;
  }
  seenHash.add(sha256);
  const lines = code.split(/\r?\n/).length;
  const { score, reasons } = scoreFile(rel, code, lines);
  if (score < 50) {
    rejected.push({ path: full, rel, reason: `低スコア(${score}): ${reasons.join(',')}`, sha256 });
    continue;
  }
  adopted.push({
    path: full,
    rel,
    ext: extname(full).toLowerCase(),
    bytes: st.size,
    lines,
    score,
    reasons,
    sha256,
  });
}

adopted.sort((a, b) => b.score - a.score || a.rel.localeCompare(b.rel));
await mkdir(REPORT_DIR, { recursive: true });
const report = {
  scannedAt: new Date().toISOString(),
  scanRoot: SCAN_ROOTS,
  totals: { filesWalked: files.length, adopted: adopted.length, rejected: rejected.length },
  adopted,
  rejected: rejected.slice(0, 2000),
};
await writeFile(join(REPORT_DIR, 'reuse-candidates.json'), JSON.stringify(report, null, 2) + '\n');
console.log(
  `scan done: walked=${files.length} adopted=${adopted.length} rejected=${rejected.length} -> reports/reuse-candidates.json`,
);
console.log('top scores:');
for (const c of adopted.slice(0, 25)) console.log(`  ${c.score}\t${c.rel}`);
