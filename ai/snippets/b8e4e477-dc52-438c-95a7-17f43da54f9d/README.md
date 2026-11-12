# メダリオン構成の日次ジョブの雛形（Bronze → Silver → Gold。再実行しても同じ結果）

ID: b8e4e477-dc52-438c-95a7-17f43da54f9d
Revision: 1
Fingerprint: 054da7125bd6b7faf14d7f4d72e50676856a30b2a0ee44801e48350f680d4615

## 用途
1 日分のファイルを取り込み、整形・検査して Silver へ反映し、Gold の日次集計を作り直すジョブの雛形。取り込み・整形・検査・MERGE・設定の部品を組み合わせ、どの段も同じ日付で再実行できる。不合格が多い日は Silver と Gold を更新せずに失敗させる。
- Databricks の案件で、メダリオン構成の日次ジョブの雛形が必要なとき。
- 1 日分のファイルを取り込み、整形・検査して Silver へ反映し、Gold の日次集計を作り直すジョブの雛形。取り込み・整形・検査・MERGE・設定の部品を組み合わせ、どの段も同じ日付で再実行できる。不合格が多い日は Silver と Gold を更新せずに失敗させる。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- Databricks の標準機能（予測最適化・宣言型パイプラインの自動管理など）で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- sys: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- pyspark.sql: 対応バージョン未確認 (runtime) Databricks Runtime に含まれる。ローカルでは pip install pyspark（Runtime と同じ系列の版）。
- bronze_ingest: 対応バージョン未確認 (builtin) 同梱のファイル（bronze_ingest.py）。同じフォルダーに置く。
- dbx_config: 対応バージョン未確認 (builtin) 同梱のファイル（dbx_config.py）。同じフォルダーに置く。
- delta_merge: 対応バージョン未確認 (builtin) 同梱のファイル（delta_merge.py）。同じフォルダーに置く。
- dq_checks: 対応バージョン未確認 (builtin) 同梱のファイル（dq_checks.py）。同じフォルダーに置く。
- spark_clean: 対応バージョン未確認 (builtin) 同梱のファイル（spark_clean.py）。同じフォルダーに置く。
- os: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- re: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- dataclasses: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- datetime: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- delta.tables: 対応バージョン未確認 (runtime) Databricks Runtime に含まれる。ローカルでは pip install delta-spark（pyspark の版に対応するもの）。
- pyspark.sql.utils: 対応バージョン未確認 (runtime) Databricks Runtime に含まれる。ローカルでは pip install pyspark（Runtime と同じ系列の版）。
- unicodedata: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- Databricks Runtime 13.3 LTS 以上、またはローカルの PySpark 3.5 以上 + delta-spark（Java 17 以上）。

## 配置する実装
- lakehouse_job.py
- dbx_config.py
- bronze_ingest.py
- spark_clean.py
- dq_checks.py
- delta_merge.py

## 導入手順
1. 対象の案件の構成（カタログ・スキーマ・層・Databricks Runtime の版）と既存の規約を確認する。
2. 実装ファイル lakehouse_job.py、dbx_config.py、bronze_ingest.py、spark_clean.py、dq_checks.py、delta_merge.py を同じフォルダーへ配置する（ワークスペースのファイル、または Python パッケージとして）。
3. example.py を参考に、表名・列・しきい値を案件に合わせて組み込む。
4. 同梱のテスト（test_lakehouse_job.py と conftest.py）を同じフォルダーに置き、pytest で実行する。
5. 開発環境の Databricks で実行し、前提・注意に書かれた未確認の点を確かめる。

## 使用例
- example.py

## 調整できる箇所
- 表名・列名・キー・しきい値を案件のデータに合わせる。
- 配置先（ワークスペースのフォルダー / パッケージ）と import の書き方を既存の構成に合わせる。

## 維持すべき動作
- 同じ入力で再実行しても結果が変わらないこと（重複して取り込まない・二重に反映しない）。
- 不正な入力（キーの NULL・重複・不正な名前）を黙って通さず、例外にする。
- 名前は検査してから SQL に埋め込み、値はパラメーターで渡す。

## 制約
- 列・検査・集計は受注データの例なので、案件に合わせて書き換える。Gold は日付単位で上書きするため、日をまたぐ訂正は該当する日付を再実行する。大量の過去分を一度に作り直す用途には向かない（1 日ずつ実行する）。
- ローカルの PySpark 4.0.1 + delta-spark 4.0.0（Java 21）で同梱の pytest を実行して確認済み。 取り込み直し・修正ファイル・品質のしきい値超過・空の入力を通しで確認した。Databricks のワークスペース上では未実行（Unity Catalog・サーバーレス・Photon での動作は利用先で確認する）。

## 導入先での確認
- 同梱のテストをローカルの PySpark + delta-spark で実行する（pip install pyspark delta-spark pytest）。
- example.py の内容を、開発環境の Databricks で実際のデータの一部を使って試す。
- 同じ日付・同じ入力で 2 回実行し、件数と内容が変わらないことを確認する。
- 権限のない利用者・空の入力・不正なデータでの挙動を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Python 3.13.18; pytest; PySpark 4.0.1; delta-spark 4.0.0（ローカル。Databricks 上では未実行）; 同梱テストを実装と同じフォルダーへ展開して実行（2 passed）; npm run catalog:test-databricks

## 出典
{
  "source": {
    "path": "scripts/catalog/databricks-library/lakehouse_job.py",
    "commit": null,
    "sha256": "9138cf19e3c336efb679e2e0f5a7b3520c9eca851495d2fd984add92c6248e2a",
    "modified": false
  },
  "provenance": [
    {
      "file": "lakehouse_job.py",
      "path": "scripts/catalog/databricks-library/lakehouse_job.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "dbx_config.py",
      "path": "scripts/catalog/databricks-library/dbx_config.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "bronze_ingest.py",
      "path": "scripts/catalog/databricks-library/bronze_ingest.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "spark_clean.py",
      "path": "scripts/catalog/databricks-library/spark_clean.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "dq_checks.py",
      "path": "scripts/catalog/databricks-library/dq_checks.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "delta_merge.py",
      "path": "scripts/catalog/databricks-library/delta_merge.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
