# Delta Lake への増分反映（重複除去・MERGE による upsert と削除・SCD Type 2 の履歴）

ID: 98738bf5-eec9-4eeb-94ec-a37b418bed09
Revision: 1
Fingerprint: 626a9ca7aa5550c062718bca84ea6abb0e9154d0f8e865a6381f18047ba4c128

## 用途
変更データを Delta テーブルへ反映する。キーごとに最新の 1 行を選び、値が変わったときだけ更新し、削除の印がある行を削除する。SCD Type 2 では古い版を閉じて新しい版を追加し、全件の入力から消えたキーを閉じられる。キーの NULL と重複を先に検出し、再実行しても結果は変わらない。
- Databricks の案件で、Delta Lake への増分反映が必要なとき。
- 変更データを Delta テーブルへ反映する。キーごとに最新の 1 行を選び、値が変わったときだけ更新し、削除の印がある行を削除する。SCD Type 2 では古い版を閉じて新しい版を追加し、全件の入力から消えたキーを閉じられる。キーの NULL と重複を先に検出し、再実行しても結果は変わらない。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- Databricks の標準機能（予測最適化・宣言型パイプラインの自動管理など）で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- re: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- delta.tables: 対応バージョン未確認 (runtime) Databricks Runtime に含まれる。ローカルでは pip install delta-spark（pyspark の版に対応するもの）。
- pyspark.sql: 対応バージョン未確認 (runtime) Databricks Runtime に含まれる。ローカルでは pip install pyspark（Runtime と同じ系列の版）。
- Databricks Runtime 13.3 LTS 以上、またはローカルの PySpark 3.5 以上 + delta-spark（Java 17 以上）。

## 配置する実装
- delta_merge.py

## 導入手順
1. 対象の案件の構成（カタログ・スキーマ・層・Databricks Runtime の版）と既存の規約を確認する。
2. 実装ファイル delta_merge.py を同じフォルダーへ配置する（ワークスペースのファイル、または Python パッケージとして）。
3. example.py を参考に、表名・列・しきい値を案件に合わせて組み込む。
4. 同梱のテスト（test_delta_merge.py と conftest.py）を同じフォルダーに置き、pytest で実行する。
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
- 同じ表へ同時に書き込むジョブは 1 つにする。SCD Type 2 は 1 回の実行でキーごとに 1 つの変更だけを反映する（途中の変更は最新にまとめられる）。現在の版より古い日時の変更は反映しない。表にない列が入力にある場合は例外にする（列の追加は ALTER TABLE で行う）。
- ローカルの PySpark 4.0.1 + delta-spark 4.0.0（Java 21）で同梱の pytest を実行して確認済み。 Databricks のワークスペース上では未実行（Unity Catalog・サーバーレス・Photon での動作は利用先で確認する）。

## 導入先での確認
- 同梱のテストをローカルの PySpark + delta-spark で実行する（pip install pyspark delta-spark pytest）。
- example.py の内容を、開発環境の Databricks で実際のデータの一部を使って試す。
- 同じ日付・同じ入力で 2 回実行し、件数と内容が変わらないことを確認する。
- 権限のない利用者・空の入力・不正なデータでの挙動を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Python 3.13.18; pytest; PySpark 4.0.1; delta-spark 4.0.0（ローカル。Databricks 上では未実行）; 同梱テストを実装と同じフォルダーへ展開して実行（9 passed）; npm run catalog:test-databricks

## 出典
{
  "source": {
    "path": "scripts/catalog/databricks-library/delta_merge.py",
    "commit": null,
    "sha256": "1a73958b2bb44f90125bb4b40f65a5ea18b052c112216cca5c0ae5314d105052",
    "modified": false
  },
  "provenance": [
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
