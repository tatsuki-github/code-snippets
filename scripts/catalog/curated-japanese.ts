/**
 * 手で選んだ設定・SQL・シェルの部品（curated）に、日本語の題名と別名を付ける。冪等。
 * 元の英語名（camelCase）は別名に残すので、これまでの名前でも検索できる。
 * 使い方: tsx scripts/catalog/curated-japanese.ts
 */
import { CatalogStore } from '../../backend/src/catalog/store';

const PATCH: Record<string, { title: string; aliases: string[]; tags: string[] }> = {
  publishGuardTrigger: { title: '公開できるのは検証済みのバージョンだけにする DB トリガー（PostgreSQL）', aliases: ['公開前 検証 DB 制約', '未検証 公開 防止', '公開ガード トリガー', 'ステータス 遷移 制限 DB'], tags: ['公開フロー', '承認'] },
  pythonNodeBackendDockerfile: { title: 'Dockerfile（Python・Node.js のバックエンド）', aliases: ['Dockerfile Python Node バックエンド', 'バックエンド コンテナ 化', 'FastAPI Dockerfile', 'Dockerfile 雛形'], tags: ['Docker', 'バックエンド'] },
  dockerComposeBackendFrontend: { title: 'docker compose（バックエンドとフロントエンドの開発環境）', aliases: ['docker compose 開発環境', 'compose フロント バック', 'ローカル 開発環境 コンテナ', 'docker-compose.yml 雛形'], tags: ['Docker', '開発環境'] },
  tailwindExtendedConfig: { title: 'Tailwind CSS の設定（色・フォント・アニメーションの拡張）', aliases: ['tailwind.config 拡張', 'Tailwind 設定 テーマ', 'Tailwind カラー 追加', 'デザイントークン Tailwind'], tags: ['Tailwind', 'デザイン'] },
  immutablePublishedRecordsTrigger: { title: '公開済みレコードを更新・削除できなくする DB トリガー（PostgreSQL）', aliases: ['公開済み データ 変更 禁止', 'イミュータブル レコード', '履歴 改ざん 防止 DB', '更新 削除 禁止 トリガー'], tags: ['監査', '不変'] },
  viteReactConfig: { title: 'Vite + React の設定（vite.config）', aliases: ['vite.config React', 'Vite 設定 雛形', 'Vite プロキシ 設定', 'Vite エイリアス 設定'], tags: ['Vite', 'React'] },
  startLocalRedis: { title: 'ローカル開発用の Redis を Docker で起動するスクリプト', aliases: ['Redis ローカル 起動', 'Redis Docker 起動', 'ローカル Redis 立ち上げ'], tags: ['Redis', 'ローカル開発'] },
  nodeFrontendDockerfile: { title: 'Dockerfile（Node.js のフロントエンド・ビルドして配信）', aliases: ['Dockerfile フロントエンド', 'Next.js Dockerfile', 'React Dockerfile 配信', 'フロント コンテナ 化'], tags: ['Docker', 'フロントエンド'] },
  flushLocalRedis: { title: 'ローカルの Redis の中身を全部消すスクリプト（開発専用）', aliases: ['Redis 初期化', 'Redis FLUSHALL', 'Redis キャッシュ クリア ローカル'], tags: ['Redis', 'ローカル開発'] },
  gitPullAll: { title: '複数の git リポジトリを一括で最新にするスクリプト（ff-only・ログ付き）', aliases: ['git pull 一括', '全リポジトリ 更新', 'リポジトリ 一括 同期', 'git pull 定期実行'], tags: ['git', '定期実行'] },
  supabaseRlsAdminPolicies: { title: 'Supabase の RLS ポリシー（公開データは全員が閲覧・変更は管理者だけ）', aliases: ['Supabase RLS ポリシー 設計', 'RLS 管理者 のみ 更新', 'Row Level Security 管理者', 'app_admins is_app_admin', 'Supabase 行レベルセキュリティ'], tags: ['RLS', 'セキュリティ'] },
  azureFunctionsHostJson: { title: 'Azure Functions の host.json（ログ・タイムアウト・拡張バンドル）', aliases: ['host.json 設定', 'Azure Functions 設定 雛形', 'Functions ログ サンプリング'], tags: ['Azure', '関数'] },
  eslintFlatReactConfig: { title: 'ESLint のフラット設定（React + TypeScript）', aliases: ['eslint.config.js React', 'ESLint flat config', 'ESLint 設定 雛形 React', 'リント 設定 TypeScript'], tags: ['ESLint', 'リント'] },
  githubActionsClaudeCode: { title: 'GitHub Actions で Claude Code を動かすワークフロー', aliases: ['GitHub Actions Claude', 'PR レビュー 自動 Claude', 'Issue から 実装 自動 Actions', 'AI コードレビュー ワークフロー'], tags: ['CI', 'AI'] },
  supabaseStorageSignerPolicy: { title: 'Supabase Storage の読み取りを特定の技術アカウントだけに許可するポリシー', aliases: ['Supabase Storage ポリシー', 'Storage 読み取り 制限 app_metadata', '署名用 アカウント Storage', 'バケット アクセス 制御 RLS'], tags: ['Storage', 'RLS'] },
  azureStaticWebAppsSpaFallback: { title: 'Azure Static Web Apps の SPA フォールバック設定（staticwebapp.config.json）', aliases: ['SPA ルーティング 404 index.html', 'Static Web Apps navigationFallback', 'SPA リロード 404 対策'], tags: ['Azure', 'SPA'] },
  githubActionsDataValidation: { title: 'GitHub Actions でデータ（JSON・CSV など）を検証するワークフロー', aliases: ['データ検証 CI', 'JSON スキーマ 検証 Actions', 'CSV 検証 プルリク', 'データ 品質 チェック CI'], tags: ['CI', 'データ検証'] },
  pgTrgmSearchDocument: { title: 'PostgreSQL の部分一致検索を速くする（pg_trgm と検索用の列・GIN 索引）', aliases: ['ILIKE 高速化', '部分一致 検索 インデックス', 'LIKE %xxx% 遅い', 'pg_trgm 日本語 検索', 'PostgreSQL 曖昧 検索 インデックス'], tags: ['検索', 'インデックス'] },
  vitestJsdomConfig: { title: 'Vitest の設定（jsdom・React Testing Library・セットアップ）', aliases: ['vitest.config jsdom', 'Vitest 設定 React', 'フロント テスト 環境', 'テスト セットアップ jsdom'], tags: ['Vitest', 'テスト'] },
  azureStaticWebAppsRoutes: { title: 'Azure Static Web Apps のルーティング設定（認証・ロール・リダイレクト・ヘッダー）', aliases: ['staticwebapp.config.json routes', 'Static Web Apps 認証 ロール', 'SWA ルート 制限', 'Static Web Apps リダイレクト'], tags: ['Azure', 'ルーティング'] },
  githubActionsCleanupCaches: { title: 'GitHub Actions のキャッシュを定期的に掃除するワークフロー', aliases: ['Actions キャッシュ 削除', 'キャッシュ 容量 上限 対策', 'GitHub キャッシュ 10GB', 'Actions cache 掃除 定期'], tags: ['CI', 'キャッシュ'] },
};

const store = new CatalogStore();
let changed = 0;
for (const s of await store.list()) {
  const patch = PATCH[s.title] ?? Object.entries(PATCH).find(([en]) => s.reuse.aliases.includes(en))?.[1];
  if (!patch || !s.tags.includes('curated')) continue;
  const english = Object.entries(PATCH).find(([, p]) => p.title === s.title)?.[0] ?? s.title;
  const aliases = [...new Set([english, ...patch.aliases, ...s.reuse.aliases])];
  const tags = [...new Set([...s.tags, ...patch.tags])];
  if (s.title === patch.title && JSON.stringify(aliases) === JSON.stringify(s.reuse.aliases) && tags.length === s.tags.length) continue;
  s.title = patch.title; s.reuse.aliases = aliases; s.tags = tags;
  s.revision++; s.updatedAt = new Date().toISOString();
  await store.write(s);
  changed++;
}
console.log(`${changed} 件を更新しました`);
