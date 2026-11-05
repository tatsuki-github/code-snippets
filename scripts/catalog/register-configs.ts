/**
 * Register hand-picked config/infra templates (vite, vitest, eslint, tailwind, Dockerfile, CI ...).
 * Idempotent by source.path / content hash. Usage: tsx scripts/catalog/register-configs.ts
 */
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, extname, join, relative } from 'node:path';
import { execFileSync } from 'node:child_process';
import { CatalogStore } from '../../backend/src/catalog/store';
import { analyzeFiles } from '../../backend/src/catalog/analyze';
import { normalizeSnippet } from '../../shared/snippet';

const D = 'Desktop/';
const A = 'Desktop/work/aiplatform/';
type Spec = { path: string; title: string; tech: string; purpose: string; note: string };
const SPECS: Spec[] = [
  { path: A + 'narekomu-ai-agent-studio/frontend/vite.config.ts', title: 'viteReactConfig', tech: 'Vite', purpose: 'React + Vite の設定（API プロキシ・ビルド出力）の雛形。', note: 'プロキシ先ポートとエイリアスを対象アプリに合わせる。' },
  { path: A + 'narekomu-ai-agent-studio/frontend/vitest.config.ts', title: 'vitestJsdomConfig', tech: 'Vitest', purpose: 'jsdom 環境で React を試験する Vitest 設定。', note: 'setup ファイルのパスとカバレッジ対象を調整する。' },
  { path: A + 'narekomu-ai-agent-studio/frontend/eslint.config.js', title: 'eslintFlatReactConfig', tech: 'ESLint', purpose: 'React・TypeScript 向けの ESLint flat config。', note: '必要なプラグインを devDependencies に追加する。' },
  { path: A + 'narekomu-ai-agent-studio/frontend/tailwind.config.js', title: 'tailwindExtendedConfig', tech: 'Tailwind CSS', purpose: 'テーマ拡張を含む Tailwind 設定の雛形。', note: 'content のパスとテーマ値を対象アプリに合わせる。' },
  { path: A + 'narekomu-ai-agent-studio/frontend/public/staticwebapp.config.json', title: 'azureStaticWebAppsRoutes', tech: 'Azure Static Web Apps', purpose: 'SPA のフォールバックとヘッダーを定義する Azure Static Web Apps 設定。', note: 'ルート・許可ロール・ヘッダーを対象アプリに合わせる。' },
  { path: A + 'narekomu-ai-help/frontend/public/staticwebapp.config.json', title: 'azureStaticWebAppsSpaFallback', tech: 'Azure Static Web Apps', purpose: 'SPA フォールバックと静的資産除外の最小設定。', note: '除外パターンを実際の静的ファイルに合わせる。' },
  { path: A + 'narekomu-ai-chatbot-functions/host.json', title: 'azureFunctionsHostJson', tech: 'Azure Functions', purpose: 'Azure Functions の host.json（ログ・拡張バンドル）。', note: 'バンドル範囲とサンプリング設定を確認する。' },
  { path: A + 'narekomu-ai-strands-agents/backend/Dockerfile', title: 'pythonNodeBackendDockerfile', tech: 'Docker', purpose: 'Python バックエンドに Node.js も同梱する Dockerfile。', note: 'ベースイメージ・ポート・起動コマンドを調整する。' },
  { path: A + 'narekomu-ai-strands-agents/frontend/Dockerfile', title: 'nodeFrontendDockerfile', tech: 'Docker', purpose: 'フロントエンドをビルドして配信する Dockerfile。', note: 'ビルドコマンドと配信方法を調整する。' },
  { path: A + 'narekomu-ai-strands-agents/docker-compose.yml', title: 'dockerComposeBackendFrontend', tech: 'Docker', purpose: 'バックエンドとフロントエンドをまとめて起動する docker-compose。', note: '環境変数は .env から渡す。' },
  { path: D + 'private/ekiden-gap/.github/workflows/cleanup-caches.yml', title: 'githubActionsCleanupCaches', tech: 'GitHub Actions', purpose: 'GitHub Actions のキャッシュを定期的に掃除するワークフロー。', note: '対象ブランチ・保持数・スケジュールを調整する。' },
  { path: D + 'INBOX/.github/workflows/data-validation.yml', title: 'githubActionsDataValidation', tech: 'GitHub Actions', purpose: 'データ検証スクリプトを PR で実行するワークフロー。', note: '実行コマンドと対象パスを調整する。' },
  { path: A + 'narekomu-ai-strands-agents/backend/e-gov-law-mcp/.github/workflows/claude.yml', title: 'githubActionsClaudeCode', tech: 'GitHub Actions', purpose: 'Issue・PR のコメントから Claude Code を起動するワークフロー。', note: 'シークレット CLAUDE_CODE_OAUTH_TOKEN をリポジトリに登録する。' },
];

const HOME = homedir();
const store = new CatalogStore();
const existing = await store.list();
const bySource = new Set(existing.map((s) => String(s.source?.path ?? '')));
const byHash = new Set(existing.map((s) => String(s.source?.sha256 ?? '')));
const now = new Date().toISOString();
const langOf = (n: string) => (/^Dockerfile/.test(n) ? 'docker' : /\.ya?ml$/.test(n) ? 'yaml' : n.endsWith('.json') ? 'json' : n.endsWith('.js') ? 'javascript' : 'typescript');
let added = 0;
for (const s of SPECS) {
  const full = join(HOME, s.path);
  const rel = relative(HOME, full).replace(/^Desktop\/work\/aiplatform\//, '').replace(/^Desktop\/work\//, '');
  const code = (await readFile(full, 'utf8')).replace(/\r\n/g, '\n');
  const sha256 = createHash('sha256').update(code).digest('hex');
  if (bySource.has(rel) || byHash.has(sha256)) continue;
  const name = basename(full);
  const commit = (() => { try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: dirname(full), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } })();
  const impl = { name, language: langOf(name), code, role: 'implementation' as const };
  const example = { name: 'example.md', language: 'markdown', code: `# ${s.title} の使い方\n\n1. ${name} を対象プロジェクトの該当位置に配置する。\n2. ${s.note}\n3. 関連コマンド（ビルド・テスト・起動）で動作を確認する。\n`, role: 'example' as const };
  const analyzed = analyzeFiles([impl]);
  const imports = [...new Set(analyzed.imports.filter((x) => !x.startsWith('.')).map((x) => (x.startsWith('node:') ? x.slice(5).split('/')[0] : x.startsWith('@') ? x.split('/').slice(0, 2).join('/') : x.split('/')[0])))];
  const snippet = normalizeSnippet({
    schemaVersion: 2, id: randomUUID(), title: s.title,
    description: [s.purpose, `前提・注意: ${s.note}`, `出典: ${rel}${commit ? ` (commit ${commit})` : ''}`, '抽出時の変更: 変更なし。'].join('\n'),
    technologies: [s.tech], category: 'Config', tags: ['config', 'template', 'curated', s.tech.toLowerCase().replace(/\s+/g, '-')],
    files: [impl, example], favorite: false, createdAt: now, updatedAt: now, revision: 1,
    reuse: {
      status: 'ready', purpose: s.purpose, useCases: [`新規プロジェクトで ${s.tech} を設定するとき。`, s.purpose], notFor: ['内容を確認せずそのまま本番へ適用すること'],
      aliases: [s.title, s.tech, '設定', 'テンプレート'], runtime: 'universal', ssr: 'compatible',
      dependencies: imports.map((n) => ({ name: n, range: null, kind: 'runtime' as const, notes: '元コードに依存。' })),
      requirements: [`${s.tech} が利用できること。`], exports: analyzed.exports, exampleFiles: ['example.md'],
      steps: ['対象プロジェクトの構成と既存設定を確認する。', `${name} を配置し、値を調整する。`, 'example.md を参考に動作を確認する。'],
      adaptations: ['パス・ポート・環境変数を対象アプリに合わせる。'], invariants: ['設定のキー構造を維持する。'],
      limitations: ['特定プロジェクト向けの値を含む。利用先で必ず見直す。', 'ツールのバージョン差異は未検証。'], checks: ['設定読み込みと関連コマンドの実行を確認する。'],
    },
    source: { path: rel, commit, sha256, modified: false, scannedFrom: rel },
    provenance: [{ file: name, path: rel, commit, note: '手動選定して抽出。' }],
  });
  await store.write(snippet);
  added++;
}
console.log(`registered ${added} config templates`);
