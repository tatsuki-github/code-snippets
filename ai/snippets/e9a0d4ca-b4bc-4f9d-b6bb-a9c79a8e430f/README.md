# PySpark + Delta Lake のテスト雛形（pytest の fixture・DataFrame の比較）

ID: e9a0d4ca-b4bc-4f9d-b6bb-a9c79a8e430f
Revision: 1
Fingerprint: a7c146cd66c7e71a0b024a8e5f79181d8311386e06237ac09b2aa49cd326185f

## 用途
Databricks 向けの変換処理を、クラスターなしでローカルの Spark で検証するための pytest の雛形。Delta を有効にした SparkSession、テストごとの空のスキーマ、行の順序を問わない DataFrame の比較（差分の表示つき）を提供する。
- Databricks の案件で、PySpark + Delta Lake のテスト雛形が必要なとき。
- Databricks 向けの変換処理を、クラスターなしでローカルの Spark で検証するための pytest の雛形。Delta を有効にした SparkSession、テストごとの空のスキーマ、行の順序を問わない DataFrame の比較（差分の表示つき）を提供する。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- Databricks の標準機能（予測最適化・宣言型パイプラインの自動管理など）で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- uuid: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- pytest: 対応バージョン未確認 (runtime) テストの実行に使う（pip install pytest）。
- pyspark.sql: 対応バージョン未確認 (runtime) Databricks Runtime に含まれる。ローカルでは pip install pyspark（Runtime と同じ系列の版）。
- Databricks Runtime 13.3 LTS 以上、またはローカルの PySpark 3.5 以上 + delta-spark（Java 17 以上）。

## 配置する実装
- conftest.py

## 導入手順
1. 対象の案件の構成（カタログ・スキーマ・層・Databricks Runtime の版）と既存の規約を確認する。
2. 実装ファイル conftest.py を同じフォルダーへ配置する（ワークスペースのファイル、または Python パッケージとして）。
3. example.py を参考に、表名・列・しきい値を案件に合わせて組み込む。
4. 同梱のテスト（test_spark_test_kit.py）を同じフォルダーに置き、pytest で実行する。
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
- Unity Catalog・Auto Loader・宣言型パイプライン・Photon はローカルにないので、Databricks 上で別に確認する。初回は Delta の jar を Maven から取得するため、ネットワークが必要。pyspark と delta-spark の版は、利用する Databricks Runtime の系列に合わせる。
- ローカルの PySpark 4.0.1 + delta-spark 4.0.0（Java 21）で同梱の pytest を実行して確認済み。

## 導入先での確認
- 同梱のテストをローカルの PySpark + delta-spark で実行する（pip install pyspark delta-spark pytest）。
- example.py の内容を、開発環境の Databricks で実際のデータの一部を使って試す。
- 同じ日付・同じ入力で 2 回実行し、件数と内容が変わらないことを確認する。
- 権限のない利用者・空の入力・不正なデータでの挙動を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Python 3.13.18; pytest; PySpark 4.0.1; delta-spark 4.0.0（ローカル。Databricks 上では未実行）; 同梱テストを実装と同じフォルダーへ展開して実行（4 passed）; npm run catalog:test-databricks

## 出典
{
  "source": {
    "path": "scripts/catalog/databricks-library/conftest.py",
    "commit": null,
    "sha256": "ae55d9a00ea95a3cebb70192d3fcd03283decbaaf90f1964ada2e180d913be45",
    "modified": false
  },
  "provenance": [
    {
      "file": "conftest.py",
      "path": "scripts/catalog/databricks-library/conftest.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
