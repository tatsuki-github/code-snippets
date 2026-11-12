# databricks.yml の使い方

1. リポジトリの直下に `databricks.yml` を置き、`src/pipelines/`・`src/jobs/` にコードを置く（`dlt_pipeline.py`・`dq_checks.py` など）。
2. `bundle.name`、`targets.*.workspace.host`、`variables` の既定値、通知先、本番のサービスプリンシパルを置き換える。
3. Databricks CLI（0.218 以上）で認証する: `databricks auth login --host <ワークスペースの URL>`。CI ではサービスプリンシパル（OAuth）を使う。
4. 定義を確認する: `databricks bundle validate -t dev`
5. 開発環境へ配置して実行する: `databricks bundle deploy -t dev` → `databricks bundle run -t dev daily_sales`
6. 本番は CI から配置する（`ci-databricks.yml`）: `databricks bundle deploy -t prod`

注意:
- `mode: development` では、資源の名前に `[dev 利用者名]` が付き、スケジュールは停止される。本番の資源とは別に作られる。
- スキーマを bundle で管理すると、`databricks bundle destroy` でスキーマごと削除される。本番のデータを持つスキーマは、bundle の外（Terraform や SQL）で作る選択もある。
- カタログ・ボリューム・権限は `uc_setup.sql` / `uc_grants.py` で用意する（bundle を配置するアカウントに USE CATALOG・CREATE SCHEMA が必要）。
- クラスターを使う場合は `environments` と `environment_key` の代わりに `job_clusters` と `job_cluster_key` を指定する。
