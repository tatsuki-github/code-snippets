# Silver 層向けの整形（列名の統一・空白と空文字・失敗を残す型変換・日本時間の日付・入れ子の展開）

ID: 06459ff3-f9f8-47a1-a19b-4010aec35615
Revision: 1
Fingerprint: fdc0e83e1043391a247ae9d4f26cdfab3b1077c367ac0c8f450122c69a01f20b

## 用途
Bronze の生データを整える PySpark の関数群。列名を snake_case にし、文字列の前後の空白（全角を含む）と空文字を処理し、型変換に失敗した列名を行ごとに残し、UTC の日時から日本時間の日付を作り、struct を展開する。
- Databricks の案件で、Silver 層向けの整形が必要なとき。
- Bronze の生データを整える PySpark の関数群。列名を snake_case にし、文字列の前後の空白（全角を含む）と空文字を処理し、型変換に失敗した列名を行ごとに残し、UTC の日時から日本時間の日付を作り、struct を展開する。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- Databricks の標準機能（予測最適化・宣言型パイプラインの自動管理など）で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- re: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- unicodedata: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- pyspark.sql: 対応バージョン未確認 (runtime) Databricks Runtime に含まれる。ローカルでは pip install pyspark（Runtime と同じ系列の版）。
- Databricks Runtime 13.3 LTS 以上、またはローカルの PySpark 3.5 以上 + delta-spark（Java 17 以上）。

## 配置する実装
- spark_clean.py

## 導入手順
1. 対象の案件の構成（カタログ・スキーマ・層・Databricks Runtime の版）と既存の規約を確認する。
2. 実装ファイル spark_clean.py を同じフォルダーへ配置する（ワークスペースのファイル、または Python パッケージとして）。
3. example.py を参考に、表名・列・しきい値を案件に合わせて組み込む。
4. 同梱のテスト（test_spark_clean.py と conftest.py）を同じフォルダーに置き、pytest で実行する。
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
- 全角英数字の半角化は列名だけに行い、値には行わない。safe_cast の数値変換は「,」「¥」と空白を除くが、全角数字・漢数字・△の負数は扱わない。日付の書式は Spark の既定（yyyy-MM-dd）で、2026/04/01 のような書式は失敗として記録される。
- ローカルの PySpark 4.0.1 + delta-spark 4.0.0（Java 21）で同梱の pytest を実行して確認済み。 Databricks のワークスペース上では未実行（Unity Catalog・サーバーレス・Photon での動作は利用先で確認する）。

## 導入先での確認
- 同梱のテストをローカルの PySpark + delta-spark で実行する（pip install pyspark delta-spark pytest）。
- example.py の内容を、開発環境の Databricks で実際のデータの一部を使って試す。
- 同じ日付・同じ入力で 2 回実行し、件数と内容が変わらないことを確認する。
- 権限のない利用者・空の入力・不正なデータでの挙動を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Python 3.13.18; pytest; PySpark 4.0.1; delta-spark 4.0.0（ローカル。Databricks 上では未実行）; 同梱テストを実装と同じフォルダーへ展開して実行（6 passed）; npm run catalog:test-databricks

## 出典
{
  "source": {
    "path": "scripts/catalog/databricks-library/spark_clean.py",
    "commit": null,
    "sha256": "bd25b7c6fd3ddbd2be43e3ea890a0822ee7852fe53380b9e64013a85865059cb",
    "modified": false
  },
  "provenance": [
    {
      "file": "spark_clean.py",
      "path": "scripts/catalog/databricks-library/spark_clean.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
