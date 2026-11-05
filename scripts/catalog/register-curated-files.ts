/**
 * Register hand-picked SQL / shell files (patterns worth reusing) as single-file snippets.
 * Idempotent by source.path. Usage: tsx scripts/catalog/register-curated-files.ts
 */
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, extname, join, relative } from 'node:path';
import { execFileSync } from 'node:child_process';
import { CatalogStore, projectRoot } from '../../backend/src/catalog/store';
import { analyzeFiles } from '../../backend/src/catalog/analyze';
import { normalizeSnippet } from '../../shared/snippet';

const HOME = homedir();
type Spec = { path: string; title: string; purpose: string; tags: string[]; note: string; useCases: string[]; limitations?: string[] };
const SPECS: Spec[] = [
  { path: 'Desktop/private/owntra/prisma/migrations/20260418000000_rls_policies/migration.sql', title: 'supabaseRlsAdminPolicies', purpose: 'Supabase Data API 向けに、公開データは全員が閲覧・管理者のみ変更できる RLS ポリシーを定義する。', tags: ['sql', 'supabase', 'rls'], note: 'テーブル名（Page など）と管理者テーブルを対象アプリに合わせて置換する。', useCases: ['Supabase で管理者のみ更新可能な公開テーブルを作るとき。'] },
  { path: 'Desktop/private/owntra/prisma/migrations/20260419000000_page_search_document/migration.sql', title: 'pgTrgmSearchDocument', purpose: 'pg_trgm と検索用列で ILIKE 部分一致を DB 側で高速化する。', tags: ['sql', 'postgres', 'search'], note: 'テーブル・列名を置換し、バックフィル式を実データに合わせる。', useCases: ['PostgreSQL で部分一致検索のインデックスを追加するとき。'] },
  { path: 'Desktop/INBOX/supabase/migrations/202610060006_immutable_records.sql', title: 'immutablePublishedRecordsTrigger', purpose: '公開済みバージョンのレコードを更新・削除できなくするトリガー関数。', tags: ['sql', 'postgres', 'trigger'], note: 'knowledge スキーマ・versions テーブルの構成が前提。名前を置換して使う。', useCases: ['公開済みデータの不変性を DB 側で保証したいとき。'] },
  { path: 'Desktop/INBOX/supabase/migrations/202610060007_publish_guard.sql', title: 'publishGuardTrigger', purpose: '検証済みの公開バージョンだけを有効化できるようにするガード用トリガー。', tags: ['sql', 'postgres', 'trigger'], note: 'knowledge スキーマ・versions/sources テーブルが前提。', useCases: ['公開フローで未検証バージョンの有効化を DB で防ぎたいとき。'] },
  { path: 'Desktop/INBOX/supabase/migrations/202610060010_storage_signer.sql', title: 'supabaseStorageSignerPolicy', purpose: 'app_metadata の値を持つ技術アカウントにだけ Storage の読み取りを許可するポリシー。', tags: ['sql', 'supabase', 'storage'], note: 'バケット名と app_metadata キーを置換する。Storage スキーマがない環境では何もしない。', useCases: ['署名用の技術アカウントに Storage 読み取りのみ許可したいとき。'] },
  { path: '../scripts/git-pull-all.sh', title: 'gitPullAll', purpose: 'ホーム配下の全 git リポジトリに ff-only の git pull を行い、ログに残す。', tags: ['shell', 'git', 'cron'], note: 'cron / launchd から日次実行する想定。macOS の perl alarm に依存する。', useCases: ['複数リポジトリを定期的に最新化するとき。'] },
  { path: 'Desktop/work/aiplatform/narekomu-ai-auth/backend/flush-redis.sh', title: 'flushLocalRedis', purpose: 'ローカルの Docker 上の Redis コンテナを探して FLUSHALL する。', tags: ['shell', 'redis', 'docker'], note: 'ポート 6379 の公開コンテナが対象。開発環境専用。', useCases: ['ローカル開発で Redis の状態を初期化するとき。'], limitations: ['本番では絶対に使用しない。'] },
  { path: 'Desktop/work/aiplatform/narekomu-ai-auth/backend/start-redis.sh', title: 'startLocalRedis', purpose: 'ローカル開発用の Redis を Docker で起動する。', tags: ['shell', 'redis', 'docker'], note: 'Docker が必要。ポート・イメージは変数で変更する。', useCases: ['ローカル開発で Redis を素早く立ち上げるとき。'] },
];

const store = new CatalogStore();
const existing = await store.list();
const bySource = new Set(existing.map((s) => String(s.source?.path ?? '')));
const byHash = new Set(existing.map((s) => String(s.source?.sha256 ?? '')));
const now = new Date().toISOString();
let added = 0;
for (const s of SPECS) {
  const full = join(HOME, s.path.startsWith('..') ? s.path.slice(3) : s.path);
  const rel = s.path.startsWith('..') ? 'scripts/' + basename(full) : relative(HOME, full).replace(/^Desktop\/work\/aiplatform\//, '').replace(/^Desktop\/work\//, '');
  const code = (await readFile(full, 'utf8')).replace(/\r\n/g, '\n');
  const sha256 = createHash('sha256').update(code).digest('hex');
  if (bySource.has(rel) || byHash.has(sha256)) continue;
  const ext = extname(full).toLowerCase();
  const language = ext === '.sql' ? 'sql' : 'shell';
  const name = `${s.title}${ext}`;
  const commit = (() => { try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: dirname(full), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } })();
  const comment = language === 'sql' ? '--' : '#';
  const exName = language === 'sql' ? 'example.sql' : 'example.sh';
  const impl = { name, language, code, role: 'implementation' as const };
  const example = { name: exName, language, code: `${comment} 例: ${name} の内容を対象環境に合わせて調整し、${language === 'sql' ? 'マイグレーションとして適用' : '実行権限を付けて実行'}する。\n${comment} ${s.note}\n`, role: 'example' as const };
  const analyzed = analyzeFiles([impl]);
  const snippet = normalizeSnippet({
    schemaVersion: 2, id: randomUUID(), title: s.title,
    description: [s.purpose, `前提・注意: ${s.note}`, `出典: ${rel}${commit ? ` (commit ${commit})` : ''}`, '抽出時の変更: 変更なし。'].join('\n'),
    technologies: [language === 'sql' ? 'SQL' : 'Shell'], category: 'Utilities', tags: [...s.tags, 'curated'],
    files: [impl, example], favorite: false, createdAt: now, updatedAt: now, revision: 1,
    reuse: {
      status: 'ready', purpose: s.purpose, useCases: s.useCases, notFor: ['アプリ固有のスキーマ・環境をそのまま流用すること'],
      aliases: [s.title, ...s.tags], runtime: language === 'sql' ? 'universal' : 'node', ssr: 'compatible', dependencies: [],
      requirements: [language === 'sql' ? '対象の DB（PostgreSQL / Supabase）で実行できること。' : 'Bash と必要なコマンドが利用できること。'],
      exports: analyzed.exports, exampleFiles: [exName],
      steps: ['対象環境と既存スキーマ／構成を確認する。', `${name} を配置し、名前・パスを調整する。`, `${exName} を参考に適用・実行する。`],
      adaptations: ['名前・パス・環境変数を対象アプリの規約に合わせる。'], invariants: ['入力条件とエラー時の挙動を維持する。'],
      limitations: s.limitations ?? ['個別環境との組み合わせは未検証。'], checks: ['ステージング環境で適用・実行して結果を確認する。'],
    },
    source: { path: rel, commit, sha256, modified: false, scannedFrom: rel },
    provenance: [{ file: name, path: rel, commit, note: '手動選定して抽出。' }],
  });
  await store.write(snippet);
  added++;
}
console.log(`registered ${added} curated files`);
