# Lakeflow 宣言型パイプライン（DLT）の雛形（Auto Loader・expectations・SCD Type 2・集計）

ID: b04d5b1c-e24b-476e-9981-e27c61d5cca7
Revision: 1
Fingerprint: 4f9f4d83f71ecc57b0e175a0cb67feae10715095d47e372e89fa54fc0d4fc1e4

## 用途
宣言型パイプラインで、取り込み（Auto Loader）、検査つきの整形、不合格の隔離、変更データからの SCD Type 2、日次の集計を定義する雛形。変換の中身は関数に分けてあり、dlt モジュールを差し替えてローカルの PySpark でテストできる。
- Databricks の案件で、Lakeflow 宣言型パイプラインが必要なとき。
- 宣言型パイプラインで、取り込み（Auto Loader）、検査つきの整形、不合格の隔離、変更データからの SCD Type 2、日次の集計を定義する雛形。変換の中身は関数に分けてあり、dlt モジュールを差し替えてローカルの PySpark でテストできる。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- Databricks の標準機能（予測最適化・宣言型パイプラインの自動管理など）で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- pyspark.sql: 対応バージョン未確認 (runtime) Databricks Runtime に含まれる。ローカルでは pip install pyspark（Runtime と同じ系列の版）。
- dq_checks: 対応バージョン未確認 (builtin) 同梱のファイル（dq_checks.py）。同じフォルダーに置く。
- dlt: 対応バージョン未確認 (runtime) Databricks の宣言型パイプラインの中だけで使える（pip では入らない）。
- re: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- dataclasses: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- Databricks Runtime 13.3 LTS 以上、またはローカルの PySpark 3.5 以上 + delta-spark（Java 17 以上）。
- Databricks 上でしか動かない部分: dlt / Auto Loader / apply_changes。

## 配置する実装
- dlt_pipeline.py
- dq_checks.py

## 導入手順
1. 対象の案件の構成（カタログ・スキーマ・層・Databricks Runtime の版）と既存の規約を確認する。
2. 実装ファイル dlt_pipeline.py、dq_checks.py を同じフォルダーへ配置する（ワークスペースのファイル、または Python パッケージとして）。
3. example.py を参考に、表名・列・しきい値を案件に合わせて組み込む。
4. 同梱のテスト（test_dlt_pipeline.py と conftest.py）を同じフォルダーに置き、pytest で実行する。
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
- dlt モジュール・Auto Loader・apply_changes は Databricks のパイプラインの中でしか動かない。テーブルの定義と変換の中身は代わりのモジュールで検証しているが、パイプラインとしての実行（依存の解決・チェックポイント・イベントログ）は未検証。新しい書き方（pyspark.pipelines）へ移す場合は、デコレーターの名前を読み替える。
- ローカルの PySpark 4.0.1 + delta-spark 4.0.0（Java 21）で同梱の pytest を実行して確認済み。 dlt を差し替えて、定義されるテーブル・検査・apply_changes の引数と、変換の結果を確認した。Databricks のパイプラインとしては未実行。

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
    "path": "scripts/catalog/databricks-library/dlt_pipeline.py",
    "commit": null,
    "sha256": "fcbebb94c80e12ad2f1818863176058c366fbe79fc583e288e83cf5b7c2448e3",
    "modified": false
  },
  "provenance": [
    {
      "file": "dlt_pipeline.py",
      "path": "scripts/catalog/databricks-library/dlt_pipeline.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "dq_checks.py",
      "path": "scripts/catalog/databricks-library/dq_checks.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
