/**
 * Register the authored Databricks library (scripts/catalog/databricks-library/*): PySpark / Delta Lake modules,
 * Unity Catalog SQL, Asset Bundles and CI definitions. Each snippet bundles its pytest tests (role: test).
 * Idempotent by source.path. Usage: tsx scripts/catalog/register-databricks-library.ts
 */
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CatalogStore, projectRoot } from '../../backend/src/catalog/store';
import { analyzeFiles } from '../../backend/src/catalog/analyze';
import { normalizeSnippet } from '../../shared/snippet';

type Spec = {
  main: string; extra?: string[]; example: string; tests: string[]; title: string; purpose: string;
  area: '取り込み' | '変換・反映' | 'データ品質' | '権限・ガバナンス' | '配置・運用' | 'テスト';
  tags: string[]; aliases: string[]; caution: string; verified: string; spark: 'required' | 'none'; databricksOnly?: string;
};
export const LOCAL = 'ローカルの PySpark 4.0.1 + delta-spark 4.0.0（Java 21）で同梱の pytest を実行して確認済み。';
const NOT_ON_DBX = 'Databricks のワークスペース上では未実行（Unity Catalog・サーバーレス・Photon での動作は利用先で確認する）。';
const SPECS: Spec[] = [
  { main: 'conftest.py', example: 'spark_test_kit.example.py', tests: ['test_spark_test_kit.py'], title: 'PySpark + Delta Lake のテスト雛形（pytest の fixture・DataFrame の比較）', purpose: 'Databricks 向けの変換処理を、クラスターなしでローカルの Spark で検証するための pytest の雛形。Delta を有効にした SparkSession、テストごとの空のスキーマ、行の順序を問わない DataFrame の比較（差分の表示つき）を提供する。', area: 'テスト', tags: ['pyspark', 'pytest', 'delta-lake', 'testing', 'fixture'], aliases: ['PySparkテスト', 'Sparkの単体テスト', 'Databricksのテスト', 'conftest', 'DataFrame比較', 'ローカルSpark', 'ノートブックのテスト'], caution: 'Unity Catalog・Auto Loader・宣言型パイプライン・Photon はローカルにないので、Databricks 上で別に確認する。初回は Delta の jar を Maven から取得するため、ネットワークが必要。pyspark と delta-spark の版は、利用する Databricks Runtime の系列に合わせる。', verified: LOCAL, spark: 'required' },
  { main: 'dbx_config.py', example: 'dbx_config.example.py', tests: ['test_dbx_config.py'], title: 'Databricks ジョブの設定（環境別のカタログ名・安全な表名・パラメーター取得）', purpose: '環境（dev / stg / prod）ごとに Unity Catalog のカタログを分け、層と表名から完全な表名を組み立てる。名前は検査してバッククォートで囲む。パラメーターはウィジェット・引数・環境変数・既定値の順に探すので、ノートブック・Python タスク・ローカルのテストで同じコードが動く。', area: '配置・運用', tags: ['databricks', 'config', 'unity-catalog', 'parameters', 'widgets'], aliases: ['環境切り替え', 'dev/prod', 'カタログ名', 'ジョブパラメーター', 'dbutils.widgets', '表名の組み立て', '処理対象日'], caution: '名前に使えるのは英数字とアンダースコアだけ（日本語や記号を含む既存の表名は扱えない）。値（日付など）は表名のように文へ埋め込まず、spark.sql の args で渡す。', verified: 'Python 3.13 で同梱の pytest を実行して確認済み（Spark 不要）。', spark: 'none' },
  { main: 'bronze_ingest.py', example: 'bronze_ingest.example.py', tests: ['test_bronze_ingest.py', 'conftest.py'], title: 'Bronze 層への取り込み（監査列・バッチ単位の置き換え・Auto Loader の設定とストリーム書き込み）', purpose: 'ファイルを Bronze の Delta テーブルへ取り込む。取り込み日時・元ファイル・バッチ ID を付け、読めなかった行を残し、同じバッチの再実行で重複させない。Auto Loader の設定の組み立てと、新しいファイルだけを処理するストリーム書き込みも含む。', area: '取り込み', tags: ['pyspark', 'delta-lake', 'bronze', 'auto-loader', 'ingestion', 'medallion'], aliases: ['データ取り込み', 'Bronze', 'ブロンズ', 'Auto Loader', 'cloudFiles', 'ファイル取り込み', 'メダリオンアーキテクチャ', '増分取り込み', 'ETL', 'データパイプライン'], caution: 'read_autoloader（cloudFiles）は Databricks 上だけで動く。Delta の列名には空白と , ; { } ( ) = を使えないので、スキーマで英数字の名前を付ける。チェックポイントは表ごとに 1 つにし、消したり使い回したりしない。', verified: `${LOCAL} Auto Loader は設定の内容だけを検証し、ストリームの書き込みはファイルのストリームで確認した。${NOT_ON_DBX}`, spark: 'required', databricksOnly: 'read_autoloader' },
  { main: 'spark_clean.py', example: 'spark_clean.example.py', tests: ['test_spark_clean.py', 'conftest.py'], title: 'Silver 層向けの整形（列名の統一・空白と空文字・失敗を残す型変換・日本時間の日付・入れ子の展開）', purpose: 'Bronze の生データを整える PySpark の関数群。列名を snake_case にし、文字列の前後の空白（全角を含む）と空文字を処理し、型変換に失敗した列名を行ごとに残し、UTC の日時から日本時間の日付を作り、struct を展開する。', area: '変換・反映', tags: ['pyspark', 'silver', 'cleansing', 'transform', 'medallion'], aliases: ['データクレンジング', 'Silver', 'シルバー', '型変換', 'try_cast', 'snake_case', '日本時間', 'JST', '前処理', 'ETL'], caution: '全角英数字の半角化は列名だけに行い、値には行わない。safe_cast の数値変換は「,」「¥」と空白を除くが、全角数字・漢数字・△の負数は扱わない。日付の書式は Spark の既定（yyyy-MM-dd）で、2026/04/01 のような書式は失敗として記録される。', verified: `${LOCAL} ${NOT_ON_DBX}`, spark: 'required' },
  { main: 'dq_checks.py', example: 'dq_checks.example.py', tests: ['test_dq_checks.py', 'conftest.py'], title: 'データ品質の検査（ルールの宣言・行ごとの合否・隔離・集計・しきい値での停止）', purpose: 'PySpark でデータ品質を検査する。NULL・重複・範囲・選択肢・正規表現・任意の条件をルールとして宣言し、不合格の行を隔離の表へ分け、ルールごとの件数を集計し、割合や件数がしきい値を外れたらジョブを失敗させる。同じルールを宣言型パイプラインの expectations にも渡せる。', area: 'データ品質', tags: ['pyspark', 'data-quality', 'expectations', 'validation', 'quarantine'], aliases: ['データ品質', 'データ検査', '品質チェック', 'expectations', '隔離', 'quarantine', 'バリデーション', 'データ検証', 'DQ'], caution: '条件の評価が NULL になる行は不合格として扱う。unique は重複した行をすべて不合格にする（どれを残すかは決めない）。expr の条件式は信頼できる設定からだけ渡す。大きな表で unique を使うと並べ替えが発生するので、キーで区切られた範囲に絞る。', verified: `${LOCAL} ${NOT_ON_DBX}`, spark: 'required' },
  { main: 'delta_merge.py', example: 'delta_merge.example.py', tests: ['test_delta_merge.py', 'conftest.py'], title: 'Delta Lake への増分反映（重複除去・MERGE による upsert と削除・SCD Type 2 の履歴）', purpose: '変更データを Delta テーブルへ反映する。キーごとに最新の 1 行を選び、値が変わったときだけ更新し、削除の印がある行を削除する。SCD Type 2 では古い版を閉じて新しい版を追加し、全件の入力から消えたキーを閉じられる。キーの NULL と重複を先に検出し、再実行しても結果は変わらない。', area: '変換・反映', tags: ['pyspark', 'delta-lake', 'merge', 'upsert', 'scd2', 'cdc', 'silver'], aliases: ['MERGE', 'upsert', 'アップサート', 'SCD', 'SCD2', 'SCD Type 2', '履歴管理', '差分更新', '増分更新', 'CDC', '変更データ', 'マスターの履歴'], caution: '同じ表へ同時に書き込むジョブは 1 つにする。SCD Type 2 は 1 回の実行でキーごとに 1 つの変更だけを反映する（途中の変更は最新にまとめられる）。現在の版より古い日時の変更は反映しない。表にない列が入力にある場合は例外にする（列の追加は ALTER TABLE で行う）。', verified: `${LOCAL} ${NOT_ON_DBX}`, spark: 'required' },
  { main: 'lakehouse_job.py', extra: ['dbx_config.py', 'bronze_ingest.py', 'spark_clean.py', 'dq_checks.py', 'delta_merge.py'], example: 'lakehouse_job.example.py', tests: ['test_lakehouse_job.py', 'conftest.py'], title: 'メダリオン構成の日次ジョブの雛形（Bronze → Silver → Gold。再実行しても同じ結果）', purpose: '1 日分のファイルを取り込み、整形・検査して Silver へ反映し、Gold の日次集計を作り直すジョブの雛形。取り込み・整形・検査・MERGE・設定の部品を組み合わせ、どの段も同じ日付で再実行できる。不合格が多い日は Silver と Gold を更新せずに失敗させる。', area: '変換・反映', tags: ['pyspark', 'delta-lake', 'medallion', 'bronze', 'silver', 'gold', 'job', 'etl'], aliases: ['メダリオンアーキテクチャ', 'メダリオン', 'Bronze Silver Gold', 'レイクハウス', 'データパイプライン', 'ETL', '日次バッチ', 'データ基盤構築', 'DWH移行', '集計ジョブ', 'バックフィル'], caution: '列・検査・集計は受注データの例なので、案件に合わせて書き換える。Gold は日付単位で上書きするため、日をまたぐ訂正は該当する日付を再実行する。大量の過去分を一度に作り直す用途には向かない（1 日ずつ実行する）。', verified: `${LOCAL} 取り込み直し・修正ファイル・品質のしきい値超過・空の入力を通しで確認した。${NOT_ON_DBX}`, spark: 'required' },
  { main: 'dlt_pipeline.py', extra: ['dq_checks.py'], example: 'dlt_pipeline.example.py', tests: ['test_dlt_pipeline.py', 'conftest.py'], title: 'Lakeflow 宣言型パイプライン（DLT）の雛形（Auto Loader・expectations・SCD Type 2・集計）', purpose: '宣言型パイプラインで、取り込み（Auto Loader）、検査つきの整形、不合格の隔離、変更データからの SCD Type 2、日次の集計を定義する雛形。変換の中身は関数に分けてあり、dlt モジュールを差し替えてローカルの PySpark でテストできる。', area: '変換・反映', tags: ['dlt', 'lakeflow', 'declarative-pipelines', 'pyspark', 'auto-loader', 'expectations', 'scd2'], aliases: ['Delta Live Tables', 'DLT', 'Lakeflow', '宣言型パイプライン', 'ストリーミングテーブル', 'マテリアライズドビュー', 'apply_changes', 'パイプライン'], caution: 'dlt モジュール・Auto Loader・apply_changes は Databricks のパイプラインの中でしか動かない。テーブルの定義と変換の中身は代わりのモジュールで検証しているが、パイプラインとしての実行（依存の解決・チェックポイント・イベントログ）は未検証。新しい書き方（pyspark.pipelines）へ移す場合は、デコレーターの名前を読み替える。', verified: `${LOCAL} dlt を差し替えて、定義されるテーブル・検査・apply_changes の引数と、変換の結果を確認した。Databricks のパイプラインとしては未実行。`, spark: 'required', databricksOnly: 'dlt / Auto Loader / apply_changes' },
  { main: 'delta_maintenance.py', example: 'delta_maintenance.example.py', tests: ['test_delta_maintenance.py', 'conftest.py'], title: 'Delta テーブルの保守（小さなファイルの統合 OPTIMIZE・古いファイルの削除 VACUUM を状態から判断）', purpose: '表のファイル数と大きさから OPTIMIZE が必要かを判断し、OPTIMIZE と VACUUM を実行する。保持期間は 7 日未満にできない。複数の表を順に処理し、失敗した表を集めて返す。', area: '配置・運用', tags: ['delta-lake', 'optimize', 'vacuum', 'maintenance', 'pyspark'], aliases: ['OPTIMIZE', 'VACUUM', 'テーブル保守', 'メンテナンス', '小さなファイル', 'コンパクション', 'ZORDER', '性能改善'], caution: 'Unity Catalog のマネージドテーブルで予測最適化が有効なら不要。リキッドクラスタリングの表には ZORDER を指定しない。VACUUM の後は、保持期間より前の版へのタイムトラベルと RESTORE ができなくなる。', verified: `${LOCAL} OPTIMIZE でファイルが統合され、データと前の版が読めることを確認した。${NOT_ON_DBX}`, spark: 'required' },
  { main: 'uc_grants.py', example: 'uc_grants.example.py', tests: ['test_uc_grants.py'], title: 'Unity Catalog の権限を宣言で管理（GRANT / REVOKE の生成・現在との差分・上位の USE 権限の補完）', purpose: '「誰に・何を・どの権限」を宣言し、GRANT / REVOKE 文を作る。対象の種類と権限の組み合わせを検査し、名前をバッククォートで囲み、上位の USE CATALOG / USE SCHEMA を補い、SHOW GRANTS の結果との差分だけを出す。', area: '権限・ガバナンス', tags: ['unity-catalog', 'grants', 'governance', 'access-control', 'databricks'], aliases: ['Unity Catalog', '権限管理', 'GRANT', 'REVOKE', 'アクセス制御', 'ガバナンス', '権限の棚卸し', 'SHOW GRANTS'], caution: '文を作るだけで、実行はしない（表示してレビューしてから spark.sql で実行する）。権限の一覧は主なものだけで、Databricks の更新で増えた権限は PRIVILEGES に追加する。所有者の変更・行フィルター・列マスク・外部ロケーションの権限は扱わない。', verified: 'Python 3.13 で同梱の pytest を実行して確認済み（Spark 不要）。生成した文を Databricks で実行する確認は未実施。', spark: 'none' },
  { main: 'uc_setup.sql', example: 'uc_setup.example.sql', tests: ['test_uc_setup_sql.py'], title: 'Unity Catalog の初期設定 SQL（カタログ・層ごとのスキーマ・ボリューム・権限・行フィルター・列マスク）', purpose: 'カタログ、層ごとのスキーマ（bronze / silver / gold / ops / landing）、ボリューム、グループへの権限、担当地域の行フィルター、メールアドレスの列マスクを作る SQL。繰り返し実行できる。', area: '権限・ガバナンス', tags: ['unity-catalog', 'sql', 'governance', 'row-filter', 'column-mask', 'setup'], aliases: ['Unity Catalog', 'カタログ作成', 'スキーマ作成', '行フィルター', '列マスク', 'マスキング', '個人情報', 'ボリューム', '初期設定'], caution: 'Databricks では未実行（文の形・再実行できること・付与先がグループであることを静的に確認しただけ）。カタログ名・グループ名・地域の値は例なので置き換える。実行にはメタストアの CREATE CATALOG 権限が必要。行フィルターと列マスクは、表を作った後に ALTER TABLE で適用する。', verified: '同梱の pytest で、文の形・再実行できること・権限の内容を静的に確認済み。Databricks では未実行。', spark: 'none', databricksOnly: 'すべて（Unity Catalog の SQL）' },
  { main: 'databricks.yml', example: 'databricks.example.md', tests: ['test_bundle_config.py'], title: 'Databricks Asset Bundles の定義（ジョブ・パイプライン・スキーマを dev / prod へ配置）', purpose: 'Asset Bundles の databricks.yml。変数、スキーマ、サーバーレスのパイプライン、日次のジョブ（パイプラインの更新 → 出力 → 保守）、開発と本番の配置先を定義する。本番はサービスプリンシパルで実行し、スケジュールは本番だけ有効にする。', area: '配置・運用', tags: ['asset-bundles', 'databricks-yml', 'jobs', 'pipelines', 'deployment', 'iac'], aliases: ['Asset Bundles', 'DAB', 'databricks.yml', 'ジョブ定義', 'ワークフロー', 'デプロイ', '環境分離', 'IaC', 'bundle deploy'], caution: 'databricks bundle validate / deploy は未実行（ワークスペースがないため）。ジョブ・パイプライン・スキーマの定義は公式の databricks-bundles の型で検査したが、最上位の構成（targets・variables・permissions）と値の妥当性は CLI で確認する。ワークスペースの URL・通知先・サービスプリンシパルは例の値。スキーマを bundle で管理すると destroy で削除される。', verified: '同梱の pytest で、変数と資源の参照・タスクの依存・スケジュールを確認し、公式の databricks-bundles 1.26.0 の型（未知のフィールドを拒否）でジョブ・パイプライン・スキーマを検査済み。CLI での validate / deploy は未実行。', spark: 'none', databricksOnly: 'bundle validate / deploy' },
  { main: 'ci-databricks.yml', example: 'ci-databricks.example.md', tests: ['test_ci_databricks.py'], title: 'GitHub Actions: Databricks のテスト・bundle の検証・本番への配置', purpose: 'プルリクエストでローカルの Spark によるテストと bundle validate を行い、main へのマージで本番へ配置するワークフロー。サービスプリンシパルの認証情報は Secrets から渡し、本番は Environment の承認を挟める。', area: '配置・運用', tags: ['github-actions', 'ci', 'cd', 'asset-bundles', 'deployment'], aliases: ['CI/CD', 'GitHub Actions', '自動デプロイ', 'bundle validate', 'bundle deploy', 'サービスプリンシパル', 'パイプラインの配置'], caution: 'GitHub Actions 上では未実行。databricks/setup-cli は @main を参照しているので、再現性が必要なら版を固定する。フォークからのプルリクエストでは Secrets が渡らない。', verified: '同梱の pytest で、テストの後に配置されること・権限・認証情報の渡し方を静的に確認済み。GitHub Actions では未実行。', spark: 'none', databricksOnly: 'bundle validate / deploy' },
];

const dir = join(projectRoot, 'scripts/catalog/databricks-library');
const langOf = (n: string) => (/\.py$/.test(n) ? 'python' : /\.sql$/.test(n) ? 'sql' : /\.ya?ml$/.test(n) ? 'yaml' : /\.md$/.test(n) ? 'markdown' : 'text');
const STDLIB = new Set(['__future__', 'dataclasses', 'datetime', 'decimal', 'json', 'os', 'pathlib', 're', 'sys', 'typing', 'unicodedata', 'uuid']);
const store = new CatalogStore();
const existing = await store.list();
const bySource = new Map(existing.map((s) => [String(s.source?.path ?? ''), s]));
const now = new Date().toISOString();
let added = 0, updated = 0;
for (const s of SPECS) {
  const rel = `scripts/catalog/databricks-library/${s.main}`;
  const prev = bySource.get(rel);
  const read = async (f: string) => (await readFile(join(dir, f), 'utf8')).replace(/\r\n/g, '\n');
  const impl = { name: s.main, language: langOf(s.main), code: await read(s.main), role: 'implementation' as const };
  const extras = await Promise.all((s.extra ?? []).map(async (n) => ({ name: n, language: langOf(n), code: await read(n), role: 'implementation' as const })));
  const ext = s.example.slice(s.example.lastIndexOf('.'));
  const example = { name: `example${ext}`, language: langOf(s.example), code: await read(s.example), role: 'example' as const };
  // conftest.py が部品そのもの（テスト雛形）の場合は、テスト用の同梱ファイルとしては重複させない
  const tests = await Promise.all(s.tests.filter((n) => n !== s.main).map(async (n) => ({ name: n, language: langOf(n), code: await read(n), role: 'test' as const })));
  const analyzed = analyzeFiles([impl, ...extras]);
  const local = new Set([impl, ...extras].map((f) => f.name.replace(/\.py$/, '')));
  const modules = [...new Set(analyzed.imports.filter((x) => !x.startsWith('.')))];
  const dependencies = modules.map((name) => {
    const root = name.split('.')[0]!;
    if (local.has(root)) return { name, range: null, kind: 'builtin' as const, notes: `同梱のファイル（${root}.py）。同じフォルダーに置く。` };
    if (STDLIB.has(root)) return { name, range: null, kind: 'builtin' as const, notes: 'Python の標準ライブラリ。' };
    if (root === 'pyspark') return { name, range: null, kind: 'runtime' as const, notes: 'Databricks Runtime に含まれる。ローカルでは pip install pyspark（Runtime と同じ系列の版）。' };
    if (root === 'delta') return { name, range: null, kind: 'runtime' as const, notes: 'Databricks Runtime に含まれる。ローカルでは pip install delta-spark（pyspark の版に対応するもの）。' };
    if (root === 'dlt') return { name, range: null, kind: 'runtime' as const, notes: 'Databricks の宣言型パイプラインの中だけで使える（pip では入らない）。' };
    if (root === 'pytest') return { name, range: null, kind: 'runtime' as const, notes: 'テストの実行に使う（pip install pytest）。' };
    throw Error(`${s.main}: 分類されていない import です: ${name}`);
  });
  const isPy = impl.language === 'python';
  const requirement = s.spark === 'required' ? 'Databricks Runtime 13.3 LTS 以上、またはローカルの PySpark 3.5 以上 + delta-spark（Java 17 以上）。' : isPy ? 'Python 3.9 以上（Spark 不要）。' : impl.language === 'sql' ? 'Unity Catalog が有効な Databricks のワークスペース。' : impl.language === 'yaml' && s.main === 'databricks.yml' ? 'Databricks CLI 0.218 以上（Asset Bundles）。' : 'GitHub Actions と Databricks CLI。';
  const testNames = tests.map((t) => t.name).filter((n) => n !== 'conftest.py');
  const snippet = normalizeSnippet({
    schemaVersion: 2, id: prev?.id ?? randomUUID(), title: s.title,
    description: [s.purpose, `前提・注意: ${s.caution}`, `動作環境: ${requirement}`, `検証: ${s.verified}`, '出典: 本リポジトリで作成（scripts/catalog/databricks-library）。'].join('\n'),
    technologies: ['Databricks', ...(isPy ? ['Python', ...(s.spark === 'required' ? ['PySpark', 'Delta Lake'] : [])] : impl.language === 'sql' ? ['SQL', 'Unity Catalog'] : ['YAML'])],
    category: isPy || impl.language === 'sql' ? 'Utilities' : 'Config',
    tags: [impl.language, 'Databricks', 'データ基盤', s.area, ...s.tags, 'authored'],
    files: [impl, ...extras, example, ...tests], favorite: prev?.favorite ?? false, createdAt: prev?.createdAt ?? now, updatedAt: now, revision: prev ? prev.revision + 1 : 1,
    reuse: {
      status: 'ready', purpose: s.purpose, useCases: [`Databricks の案件で、${s.title.replace(/（.*$/, '')}が必要なとき。`, s.purpose],
      notFor: ['内容を確認せずそのまま本番へ適用すること', 'Databricks の標準機能（予測最適化・宣言型パイプラインの自動管理など）で足りる場合の置き換え'],
      aliases: [s.main, 'Databricks', 'データブリックス', 'データ基盤', s.area, ...s.aliases, ...s.tags], runtime: 'universal', ssr: 'compatible',
      dependencies,
      requirements: [requirement, ...(s.databricksOnly ? [`Databricks 上でしか動かない部分: ${s.databricksOnly}。`] : [])],
      exports: analyzed.exports, exampleFiles: [example.name],
      steps: [
        '対象の案件の構成（カタログ・スキーマ・層・Databricks Runtime の版）と既存の規約を確認する。',
        `実装ファイル ${[impl, ...extras].map((f) => f.name).join('、')} を同じフォルダーへ配置する${isPy ? '（ワークスペースのファイル、または Python パッケージとして）' : ''}。`,
        `${example.name} を参考に、表名・列・しきい値を案件に合わせて組み込む。`,
        testNames.length ? `同梱のテスト（${testNames.join('、')}${tests.some((t) => t.name === 'conftest.py') ? ' と conftest.py' : ''}）を同じフォルダーに置き、pytest で実行する。` : '同梱のテストを pytest で実行する。',
        '開発環境の Databricks で実行し、前提・注意に書かれた未確認の点を確かめる。',
      ],
      adaptations: ['表名・列名・キー・しきい値を案件のデータに合わせる。', '配置先（ワークスペースのフォルダー / パッケージ）と import の書き方を既存の構成に合わせる。'],
      invariants: ['同じ入力で再実行しても結果が変わらないこと（重複して取り込まない・二重に反映しない）。', '不正な入力（キーの NULL・重複・不正な名前）を黙って通さず、例外にする。', '名前は検査してから SQL に埋め込み、値はパラメーターで渡す。'],
      limitations: [s.caution, s.verified],
      checks: [
        s.spark === 'required' ? '同梱のテストをローカルの PySpark + delta-spark で実行する（pip install pyspark delta-spark pytest）。' : '同梱のテストを pytest で実行する。',
        `${example.name} の内容を、開発環境の Databricks で実際のデータの一部を使って試す。`,
        '同じ日付・同じ入力で 2 回実行し、件数と内容が変わらないことを確認する。',
        '権限のない利用者・空の入力・不正なデータでの挙動を確認する。',
      ],
    },
    source: { path: rel, commit: null, sha256: createHash('sha256').update([impl, ...extras].map((f) => f.code).join('\n')).digest('hex'), modified: false },
    provenance: [impl, ...extras].map((f) => ({ file: f.name, path: `scripts/catalog/databricks-library/${f.name}`, commit: null, note: '本リポジトリで作成。' })),
  });
  if (prev && JSON.stringify(prev.files) === JSON.stringify(snippet.files) && prev.description === snippet.description && JSON.stringify(prev.reuse) === JSON.stringify(snippet.reuse) && JSON.stringify(prev.tags) === JSON.stringify(snippet.tags)) continue;
  await store.write(snippet);
  if (prev) updated++;
  else added++;
}
console.log(`updated ${updated}, registered ${added} Databricks snippets`);
