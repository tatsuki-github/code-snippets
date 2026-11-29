/**
 * Register the authored multi-language utilities (scripts/catalog/lang-library/<lang>/*).
 * Each entry pairs implementation file(s) with one runnable example. Idempotent by source.path.
 * Usage: tsx scripts/catalog/register-lang-library.ts
 */
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { CatalogStore, projectRoot } from '../../backend/src/catalog/store';
import { analyzeFiles } from '../../backend/src/catalog/analyze';
import { normalizeSnippet } from '../../shared/snippet';
import { keepVerification, sameAuthored } from './authored';

type Lang = { dir: string; tech: string; language: string; runtime: 'node' | 'universal'; run: string; verified: string };
const LANGS: Record<string, Lang> = {
  python: { dir: 'python', tech: 'Python', language: 'python', runtime: 'universal', run: 'python3 example.py', verified: 'Python 3.13 で example を実行して確認済み。' },
  go: { dir: 'go', tech: 'Go', language: 'go', runtime: 'universal', run: 'go run .', verified: '構文のみ確認対象（Go ツールチェーン未使用）。利用先で go vet / go build を実行する。' },
  rust: { dir: 'rust', tech: 'Rust', language: 'rust', runtime: 'universal', run: 'rustc example.rs && ./example', verified: '構文のみ確認対象（Rust ツールチェーン未使用）。利用先で cargo check を実行する。' },
  java: { dir: 'java', tech: 'Java', language: 'java', runtime: 'universal', run: 'javac *.java && java Example', verified: '未コンパイル（JDK 未使用）。利用先で javac を実行する。' },
  kotlin: { dir: 'kotlin', tech: 'Kotlin', language: 'kotlin', runtime: 'universal', run: 'kotlinc *.kt -include-runtime -d app.jar && java -jar app.jar', verified: '未コンパイル（Kotlin コンパイラ未使用）。利用先でビルドを実行する。' },
  ruby: { dir: 'ruby', tech: 'Ruby', language: 'ruby', runtime: 'universal', run: 'ruby example.rb', verified: 'Ruby 2.6 で構文確認と example の実行を確認済み。' },
  swift: { dir: 'swift', tech: 'Swift', language: 'swift', runtime: 'universal', run: 'example.swift を main.swift にして swiftc で一緒にコンパイル', verified: 'Swift 6.2 で実装と example を一緒にコンパイルして実行確認済み。' },
  csharp: { dir: 'csharp', tech: 'C#', language: 'csharp', runtime: 'universal', run: 'dotnet run（.NET 8 以上、トップレベルステートメント）', verified: '未コンパイル（.NET SDK 未使用）。利用先で dotnet build を実行する。' },
  php: { dir: 'php', tech: 'PHP', language: 'php', runtime: 'universal', run: 'php example.php', verified: '未実行（PHP 未使用）。利用先で php -l と example を実行する。' },
  c: { dir: 'c', tech: 'C', language: 'c', runtime: 'universal', run: 'cc -Wall -Wextra -I. -o example example.c && ./example', verified: 'clang で -Wall -Wextra 付きコンパイルと example の実行を確認済み。' },
  shell: { dir: 'shell', tech: 'Shell', language: 'shell', runtime: 'node', run: 'bash example.sh', verified: 'bash 5 で構文確認と example の実行を確認済み。' },
  sql: { dir: 'sql', tech: 'SQL', language: 'sql', runtime: 'universal', run: 'psql -f <file>.sql（PostgreSQL）', verified: '未実行。ステージング DB で適用して確認する。' },
};

type Spec = { lang: keyof typeof LANGS; title: string; purpose: string; impl: string[]; example?: { src: string; name: string }; tags: string[]; aliases: string[]; note?: string };
const SPECS: Spec[] = [
  { lang: 'python', title: 'retry_backoff', purpose: '指数バックオフとジッターで再試行するデコレーター。', impl: ['retry_backoff.py'], example: { src: 'retry_backoff.example.py', name: 'example.py' }, tags: ['retry', 'backoff', 'resilience'], aliases: ['リトライ', '再試行', '指数バックオフ'] },
  { lang: 'python', title: 'slugify', purpose: '文字列を URL・ファイル名向けスラッグへ変換する（Unicode 保持にも対応）。', impl: ['slugify.py'], example: { src: 'slugify.example.py', name: 'example.py' }, tags: ['string', 'slug', 'url'], aliases: ['スラッグ', 'URL 正規化'] },
  { lang: 'python', title: 'ttl_cache', purpose: '有効期限と最大件数を持つ LRU キャッシュ。', impl: ['ttl_cache.py'], example: { src: 'ttl_cache.example.py', name: 'example.py' }, tags: ['cache', 'lru', 'ttl'], aliases: ['キャッシュ', '有効期限'] },
  { lang: 'python', title: 'token_bucket', purpose: 'スレッドセーフなトークンバケット方式のレートリミッター。', impl: ['token_bucket.py'], example: { src: 'token_bucket.example.py', name: 'example.py' }, tags: ['rate-limit', 'token-bucket'], aliases: ['レート制限', 'スロットリング'] },
  { lang: 'python', title: 'chunked', purpose: 'イテラブルを一定サイズのリストへ遅延分割する。', impl: ['chunked.py'], example: { src: 'chunked.example.py', name: 'example.py' }, tags: ['iterable', 'batch'], aliases: ['分割', 'バッチ処理'] },
  { lang: 'python', title: 'parse_duration', purpose: '"1h30m" 形式の期間文字列を秒へ変換し、逆変換もする。', impl: ['parse_duration.py'], example: { src: 'parse_duration.example.py', name: 'example.py' }, tags: ['duration', 'parse', 'format'], aliases: ['期間', '時間パース'] },
  { lang: 'python', title: 'safe_zip', purpose: 'ZIP の安全な展開（zip slip・絶対パス・シンボリックリンク・zip 爆弾の拒否、検査が通るまで何も書かない、Windows 製 ZIP の cp932 の名前の補正）。標準ライブラリのみ。', impl: ['safe_zip.py'], example: { src: 'safe_zip.example.py', name: 'example.py' }, tags: ['zip', 'security', 'upload'], aliases: ['ZIP 展開', 'zip slip', 'アップロード ZIP', 'Python zip 展開 安全 zip slip', 'パストラバーサル'] },
  { lang: 'python', title: 'detect_encoding', purpose: '日本語テキストの文字コード判定と読み込み（UTF-8・BOM・UTF-16・Shift_JIS(CP932)・EUC-JP・ISO-2022-JP）。かな・漢字が多く読めるほうを採り、読めないバイトがあっても落とさない。', impl: ['detect_encoding.py'], example: { src: 'detect_encoding.example.py', name: 'example.py' }, tags: ['encoding', 'csv', 'japanese'], aliases: ['文字コード 判定', 'Python 文字コード 判定', 'Shift_JIS', 'CP932', 'EUC-JP', 'CSV 文字化け', '文字化け 直す'] },
  { lang: 'python', title: 'async_limit', purpose: 'asyncio の同時実行数の制限つき一括実行（セマフォ・1 回ごとのタイムアウト・指数バックオフの再試行・入力順の結果・失敗時の残りのキャンセル）。', impl: ['async_limit.py'], example: { src: 'async_limit.example.py', name: 'example.py' }, tags: ['asyncio', 'concurrency', 'retry'], aliases: ['Python 非同期 並列 制限 semaphore', 'asyncio 同時実行数', 'gather 制限', '並列数 制限 Python', 'セマフォ'] },
  { lang: 'python', title: 'json_logging', purpose: '構造化ログ（1 行 1 JSON・日本語はそのまま・extra の項目・password や token などの伏せ字・contextvars のリクエスト ID）。', impl: ['json_logging.py'], example: { src: 'json_logging.example.py', name: 'example.py' }, tags: ['logging', 'json', 'observability'], aliases: ['Python ログ 設定 JSON', '構造化ログ Python', 'JSON ログ', 'リクエスト ID ログ', 'logging 設定'] },
  { lang: 'python', title: 'atomic_file', purpose: 'ファイルの原子的な書き込み（一時ファイル → fsync → os.replace）と、ロックファイル方式の排他ロック（タイムアウト・古いロックの回収）。', impl: ['atomic_file.py'], example: { src: 'atomic_file.example.py', name: 'example.py' }, tags: ['file', 'lock', 'atomic'], aliases: ['Python ファイル ロック', 'アトミック 書き込み', '排他制御 ファイル', '書きかけ ファイル 防止', 'Python 一時 ファイル 安全'] },
  { lang: 'python', title: 'wareki', purpose: '和暦と西暦の相互変換（明治〜令和・元年・R8.4.1 形式・全角数字・元号の範囲外と存在しない日付の拒否）。', impl: ['wareki.py'], example: { src: 'wareki.example.py', name: 'example.py' }, tags: ['date', 'japan', 'wareki'], aliases: ['Python 日付 和暦', '和暦 変換 Python', '令和', '西暦 和暦', '元号'] },
  { lang: 'python', title: 'mail_message', purpose: 'メールの組み立てと送信（日本語の件名・本文・HTML 併記・添付の日本語ファイル名・Bcc・ヘッダーインジェクションの拒否・STARTTLS/SSL の送信）。', impl: ['mail_message.py'], example: { src: 'mail_message.example.py', name: 'example.py' }, tags: ['email', 'smtp', 'japanese'], aliases: ['Python メール 送信 添付', 'SMTP 送信', 'smtplib', 'メール 添付 Python', 'ヘッダーインジェクション'] },
  { lang: 'python', title: 'settings_env', purpose: '環境変数からの設定読み込み（型変換・必須・既定値・接頭辞・問題の一括報告・秘密の伏せ字）。', impl: ['settings_env.py'], example: { src: 'settings_env.example.py', name: 'example.py' }, tags: ['config', 'env', 'settings'], aliases: ['Python 設定 読み込み 環境 変数', '環境変数 設定', 'pydantic settings 代わり', '12factor 設定', '設定 検証'] },
  { lang: 'go', title: 'retry', purpose: 'context 対応の指数バックオフ再試行。', impl: ['retry.go'], example: { src: 'example.go', name: 'example.go' }, tags: ['retry', 'backoff', 'context'], aliases: ['リトライ', '再試行'] },
  { lang: 'go', title: 'token_bucket', purpose: 'goroutine セーフなトークンバケット方式のレートリミッター。', impl: ['token_bucket.go'], example: { src: 'example_token_bucket.go', name: 'example.go' }, tags: ['rate-limit', 'token-bucket'], aliases: ['レート制限'] },
  { lang: 'go', title: 'slugify', purpose: '文字列を URL 向けスラッグへ変換する（Unicode 文字を保持）。', impl: ['slugify.go'], example: { src: 'example_slugify.go', name: 'example.go' }, tags: ['string', 'slug'], aliases: ['スラッグ'] },
  { lang: 'go', title: 'parallel_map', purpose: '同時実行数を制限しつつ入力順を保つジェネリックな並列 Map。', impl: ['parallel_map.go'], example: { src: 'example_parallel_map.go', name: 'example.go' }, tags: ['concurrency', 'generics', 'worker-pool'], aliases: ['並列処理', 'ワーカープール', 'Go ワーカープール errgroup', 'Go 並列 同時実行数 制限', 'goroutine 数 制限 順序 保持', 'セマフォ goroutine', 'Go 並列 Map'] },
  { lang: 'go', title: 'chunk', purpose: 'ジェネリックなスライス分割。', impl: ['chunk.go'], example: { src: 'example_chunk.go', name: 'example.go' }, tags: ['slice', 'generics', 'batch'], aliases: ['分割', 'バッチ'] },
  { lang: 'go', title: 'http_kit', purpose: 'Go 標準の net/http だけで作る API の土台。リクエスト ID・構造化アクセスログ（クエリは記録しない）・パニックの 500 化・許可制の CORS・本文サイズ上限のミドルウェアと Chain、problem+json のエラー、未知の項目を拒否する JSON の読み取り、SIGTERM で処理中を待って止める起動例。go vet と httptest のテストで確認済み。', impl: ['http_kit.go'], example: { src: 'example_http_kit.go', name: 'example.go' }, tags: ['http', 'middleware', 'api', 'graceful-shutdown', 'slog'], aliases: ['Go HTTP サーバー', 'Go ミドルウェア', 'Go API', 'net/http', 'Go 標準ライブラリ API', 'Go REST API', 'Go CORS', 'Go グレースフルシャットダウン'] },
  { lang: 'rust', title: 'retry', purpose: '再試行可否の判定付き指数バックオフ（外部クレート不要）。', impl: ['retry.rs'], example: { src: 'example.rs', name: 'example.rs' }, tags: ['retry', 'backoff'], aliases: ['リトライ'] },
  { lang: 'rust', title: 'slugify', purpose: '文字列を URL 向けスラッグへ変換する（Unicode 保持）。', impl: ['slugify.rs'], example: { src: 'example_slugify.rs', name: 'example.rs' }, tags: ['string', 'slug'], aliases: ['スラッグ'] },
  { lang: 'rust', title: 'lru_cache', purpose: '外部クレート不要の容量付き LRU キャッシュ。', impl: ['lru_cache.rs'], example: { src: 'example_lru_cache.rs', name: 'example.rs' }, tags: ['cache', 'lru', 'generics'], aliases: ['キャッシュ'] },
  { lang: 'rust', title: 'token_bucket', purpose: 'トークンバケット方式のレートリミッター。', impl: ['token_bucket.rs'], example: { src: 'example_token_bucket.rs', name: 'example.rs' }, tags: ['rate-limit'], aliases: ['レート制限'] },
  { lang: 'java', title: 'Retry', purpose: '指数バックオフとジッターで Callable を再試行する。', impl: ['Retry.java'], example: { src: 'Example.java', name: 'Example.java' }, tags: ['retry', 'backoff'], aliases: ['リトライ'] },
  { lang: 'java', title: 'Slugify', purpose: '文字列を URL 向けスラッグへ変換する（アクセント除去）。', impl: ['Slugify.java'], example: { src: 'ExampleSlugify.java', name: 'ExampleSlugify.java' }, tags: ['string', 'slug'], aliases: ['スラッグ'] },
  { lang: 'java', title: 'TokenBucket', purpose: 'スレッドセーフなトークンバケット方式のレートリミッター。', impl: ['TokenBucket.java'], example: { src: 'ExampleTokenBucket.java', name: 'ExampleTokenBucket.java' }, tags: ['rate-limit'], aliases: ['レート制限'] },
  { lang: 'kotlin', title: 'retry', purpose: '再試行可否の判定付き指数バックオフ関数。', impl: ['retry.kt'], example: { src: 'example.kt', name: 'example.kt' }, tags: ['retry', 'backoff'], aliases: ['リトライ'] },
  { lang: 'kotlin', title: 'slugify', purpose: 'String 拡張関数としてのスラッグ変換。', impl: ['slugify.kt'], example: { src: 'example_slugify.kt', name: 'example.kt' }, tags: ['string', 'slug', 'extension'], aliases: ['スラッグ'] },
  { lang: 'ruby', title: 'retry_with_backoff', purpose: '指数バックオフとジッターで再試行するモジュール。', impl: ['retry_with_backoff.rb'], example: { src: 'example.rb', name: 'example.rb' }, tags: ['retry', 'backoff'], aliases: ['リトライ'] },
  { lang: 'ruby', title: 'slugify', purpose: '文字列を URL 向けスラッグへ変換する（アクセント除去）。', impl: ['slugify.rb'], example: { src: 'example_slugify.rb', name: 'example.rb' }, tags: ['string', 'slug'], aliases: ['スラッグ'] },
  { lang: 'ruby', title: 'deep_symbolize', purpose: 'ネストした Hash / Array のキーを再帰的にシンボル化・文字列化する。', impl: ['deep_symbolize.rb'], example: { src: 'example_deep_symbolize.rb', name: 'example.rb' }, tags: ['hash', 'symbolize'], aliases: ['キー変換', 'ハッシュ'] },
  { lang: 'swift', title: 'retry', purpose: 'async/await 対応の指数バックオフ再試行。', impl: ['Retry.swift'], example: { src: 'example.swift', name: 'example.swift' }, tags: ['retry', 'backoff', 'concurrency'], aliases: ['リトライ'] },
  { lang: 'swift', title: 'Debouncer', purpose: '連続呼び出しをまとめて最後の 1 回だけ実行するデバウンサー。', impl: ['Debouncer.swift'], example: { src: 'example_debouncer.swift', name: 'example.swift' }, tags: ['debounce', 'mainactor'], aliases: ['デバウンス'] },
  { lang: 'swift', title: 'slugified', purpose: 'String 拡張としてのスラッグ変換。', impl: ['Slugify.swift'], example: { src: 'example_slugify.swift', name: 'example.swift' }, tags: ['string', 'slug', 'extension'], aliases: ['スラッグ'] },
  { lang: 'csharp', title: 'Retry', purpose: 'CancellationToken 対応の非同期再試行。', impl: ['Retry.cs'], example: { src: 'Example.cs', name: 'Example.cs' }, tags: ['retry', 'async'], aliases: ['リトライ'] },
  { lang: 'csharp', title: 'Slugifier', purpose: '文字列を URL 向けスラッグへ変換する（アクセント除去）。', impl: ['Slugify.cs'], example: { src: 'ExampleSlugify.cs', name: 'Example.cs' }, tags: ['string', 'slug'], aliases: ['スラッグ'] },
  { lang: 'csharp', title: 'TokenBucket', purpose: 'スレッドセーフなトークンバケット方式のレートリミッター。', impl: ['TokenBucket.cs'], example: { src: 'ExampleTokenBucket.cs', name: 'Example.cs' }, tags: ['rate-limit'], aliases: ['レート制限'] },
  { lang: 'php', title: 'retry', purpose: '例外クラス指定と待機処理の差し替えに対応した再試行関数。', impl: ['retry.php'], example: { src: 'example.php', name: 'example.php' }, tags: ['retry', 'backoff'], aliases: ['リトライ'] },
  { lang: 'php', title: 'slugify', purpose: '文字列を URL 向けスラッグへ変換する（intl があれば利用）。', impl: ['slugify.php'], example: { src: 'example_slugify.php', name: 'example.php' }, tags: ['string', 'slug'], aliases: ['スラッグ'] },
  { lang: 'c', title: 'ring_buffer', purpose: '動的確保なしの固定長リングバッファ（マクロで型を指定）。', impl: ['ring_buffer.h'], example: { src: 'example_ring_buffer.c', name: 'example.c' }, tags: ['data-structure', 'queue', 'embedded'], aliases: ['リングバッファ', 'FIFO'] },
  { lang: 'c', title: 'str_trim', purpose: '文字列前後の空白をその場で取り除くヘッダー関数。', impl: ['str_trim.h'], example: { src: 'example_str_trim.c', name: 'example.c' }, tags: ['string', 'trim'], aliases: ['トリム', '空白除去'] },
  { lang: 'shell', title: 'safe_script', purpose: '安全なシェルスクリプトのひな形（set -Eeuo pipefail・エラー行の表示・一時ディレクトリの後始末・多重実行のロック・引数の解析・--dry-run）。', impl: ['safe_script.sh'], example: { src: 'example_safe_script.sh', name: 'example.sh' }, tags: ['bash', 'safety', 'cli'], aliases: ['Bash スクリプト 安全 set -euo pipefail 引数', 'シェルスクリプト テンプレート', 'bash ひな形', 'trap cleanup 一時ファイル', 'dry-run オプション シェル', 'getopts 引数 解析', 'シェル 多重実行 防止'] },
  { lang: 'shell', title: 'retry', purpose: '指数バックオフでコマンドを再試行する bash 関数。', impl: ['retry.sh'], example: { src: 'example.sh', name: 'example.sh' }, tags: ['retry', 'backoff', 'bash'], aliases: ['リトライ', 'シェル リトライ 再試行', 'bash 再試行 バックオフ', 'コマンド 失敗 やり直し シェル', 'curl リトライ スクリプト'] },
  { lang: 'shell', title: 'log', purpose: '色付き・レベル付きのログ関数群（LOG_LEVEL / NO_COLOR 対応）。', impl: ['log.sh'], example: { src: 'example_log.sh', name: 'example.sh' }, tags: ['logging', 'bash'], aliases: ['ログ出力'] },
  { lang: 'shell', title: 'require_cmd', purpose: '必要なコマンドの存在を一括確認する関数。', impl: ['require_cmd.sh'], example: { src: 'example_require_cmd.sh', name: 'example.sh' }, tags: ['preflight', 'bash'], aliases: ['依存コマンド確認'] },
  { lang: 'sql', title: 'updated_at_trigger', purpose: 'UPDATE 時に updated_at を自動更新する PostgreSQL トリガー。', impl: ['updated_at_trigger.sql'], tags: ['postgres', 'trigger', 'timestamp'], aliases: ['更新日時', 'トリガー'] },
  { lang: 'sql', title: 'keyset_pagination', purpose: 'OFFSET を使わず深いページでも高速なキーセットページネーション。', impl: ['keyset_pagination.sql'], tags: ['postgres', 'pagination', 'index'], aliases: ['ページネーション', 'カーソル'] },
  { lang: 'sql', title: 'soft_delete', purpose: '論理削除・部分ユニーク制約・削除済み除外ビューのパターン。', impl: ['soft_delete.sql'], tags: ['postgres', 'soft-delete', 'unique'], aliases: ['論理削除'] },
  { lang: 'sql', title: 'upsert_counter', purpose: 'INSERT ... ON CONFLICT で原子的にカウンターを加算する。', impl: ['upsert_counter.sql'], tags: ['postgres', 'upsert', 'counter'], aliases: ['アップサート', 'カウンター'] },
  { lang: 'sql', title: 'dedupe_keep_latest', purpose: '重複行の整理（同じキーで最新の 1 行だけ残す・消える行を先に確認・トランザクション・再発防止のユニークインデックス）。', impl: ['dedupe_keep_latest.sql'], tags: ['postgres', 'dedupe', 'window-function'], aliases: ['SQL 重複 削除 最新だけ残す', '重複データ 削除', 'ROW_NUMBER 重複 行', '重複 レコード 整理', 'メールアドレス 重複'] },
  { lang: 'sql', title: 'recursive_hierarchy', purpose: '再帰 CTE で階層（組織図・カテゴリ・スレッド）をたどる（配下すべて・祖先・深さとパス・循環の防止・配下の人数の集計）。', impl: ['recursive_hierarchy.sql'], tags: ['postgres', 'recursive-cte', 'tree'], aliases: ['SQL 再帰 CTE 階層 組織図', '組織図 SQL', 'ツリー 構造 SQL', 'カテゴリ 階層 取得', 'WITH RECURSIVE', '親子 テーブル 配下 すべて'] },
];

// Imports detected by analyzeFiles (stdlib included) must be declared; they are all standard-library here.
const importDeps = (imports: string[]) =>
  [...new Set(imports.filter((x) => !x.startsWith('.')).map((x) => (x.startsWith('node:') ? x.slice(5).split('/')[0] : x.startsWith('@') ? x.split('/').slice(0, 2).join('/') : x.split('/')[0])))].map((name) => ({ name, range: null as string | null, kind: 'builtin' as const, notes: '標準ライブラリ。' }));
const root = join(projectRoot, 'scripts/catalog/lang-library');
const store = new CatalogStore();
const existing = await store.list();
const bySource = new Map(existing.map((s) => [String(s.source?.path ?? ''), s]));
let updated = 0;
const now = new Date().toISOString();
let added = 0;
for (const s of SPECS) {
  const L = LANGS[s.lang];
  const rel = `scripts/catalog/lang-library/${L.dir}/${s.impl[0]}`;
  const prev = bySource.get(rel);
  const read = async (f: string) => (await readFile(join(root, L.dir, f), 'utf8')).replace(/\r\n/g, '\n');
  const impls = await Promise.all(s.impl.map(async (f) => ({ name: f, language: L.language, code: await read(f), role: 'implementation' as const })));
  let example;
  if (s.example) {
    example = { name: s.example.name, language: L.language, code: await read(s.example.src), role: 'example' as const };
  } else {
    const ext = extname(s.impl[0]);
    example = { name: `example${ext}`, language: L.language, code: `-- 例: ${s.impl[0]} を対象 DB に適用する（${L.run}）。\n-- :page_size などの :name はプレースホルダー。実行環境のバインド記法に置き換える。\n-- 適用前にステージング環境でテーブル名・列名を確認すること。\n`, role: 'example' as const };
  }
  const analyzed = analyzeFiles(impls);
  const snippet = normalizeSnippet({
    schemaVersion: 2, id: prev?.id ?? randomUUID(), title: `${s.title}（${L.tech}）`,
    description: [s.purpose, `前提・注意: ${L.verified}`, `実行方法の例: ${L.run}`, '出典: 本リポジトリで作成（scripts/catalog/lang-library）。外部ライブラリには依存しない。'].join('\n'),
    technologies: [L.tech], category: 'Utilities', tags: [L.language, ...s.tags, 'authored'],
    files: [...impls, example], favorite: prev?.favorite ?? false, createdAt: prev?.createdAt ?? now, updatedAt: now, revision: prev ? prev.revision + 1 : 1,
    reuse: {
      status: 'ready', purpose: s.purpose, useCases: [`${L.tech} で ${s.purpose.replace(/。$/, '')}必要があるとき。`, s.purpose],
      notFor: ['ライブラリ・フレームワークの標準機能で足りる場合の置き換え'],
      aliases: [s.title, L.tech, L.language, ...s.aliases, ...s.tags], runtime: L.runtime, ssr: 'compatible', dependencies: importDeps(analyzed.imports),
      requirements: [`${L.tech} の実行環境があること。`, '外部ライブラリは不要（標準ライブラリのみ）。'],
      exports: analyzed.exports, exampleFiles: [example.name],
      steps: ['対象プロジェクトの言語バージョンと規約を確認する。', `実装ファイル ${s.impl.join('、')} を配置し、名前空間・パッケージ名を調整する。`, `${example.name} を参考に呼び出す（${L.run}）。`],
      adaptations: ['名前・パッケージ・コーディング規約を対象プロジェクトに合わせる。'],
      invariants: ['入力条件とエラー時の挙動を維持する。'],
      limitations: [L.verified, '個別アプリとの組み合わせは未検証。'],
      checks: ['対象プロジェクトのビルド／構文チェックを実行する。', '使用例の入出力を確認する。'],
    },
    source: { path: rel, commit: null, sha256: createHash('sha256').update(impls.map((f) => f.code).join('\n')).digest('hex'), modified: false },
    provenance: impls.map((f) => ({ file: f.name, path: `scripts/catalog/lang-library/${L.dir}/${f.name}`, commit: null, note: '本リポジトリで作成。' })),
  });
  if (sameAuthored(prev, snippet)) continue;
  await store.write(keepVerification(prev, snippet));
  if (prev) updated++;
  else added++;
}
console.log(`updated ${updated}, registered ${added} language snippets`);
