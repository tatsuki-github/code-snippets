# Databricks ジョブの設定（環境別のカタログ名・安全な表名・パラメーター取得）

ID: b616f19f-0eea-4ce7-932e-7cb3558272bd
Revision: 1
Fingerprint: be8366ff552f216f4b79dd1624b2e5f6318bf23f5b04cc16103d6cc44b981865

## 用途
環境（dev / stg / prod）ごとに Unity Catalog のカタログを分け、層と表名から完全な表名を組み立てる。名前は検査してバッククォートで囲む。パラメーターはウィジェット・引数・環境変数・既定値の順に探すので、ノートブック・Python タスク・ローカルのテストで同じコードが動く。
- Databricks の案件で、Databricks ジョブの設定が必要なとき。
- 環境（dev / stg / prod）ごとに Unity Catalog のカタログを分け、層と表名から完全な表名を組み立てる。名前は検査してバッククォートで囲む。パラメーターはウィジェット・引数・環境変数・既定値の順に探すので、ノートブック・Python タスク・ローカルのテストで同じコードが動く。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- Databricks の標準機能（予測最適化・宣言型パイプラインの自動管理など）で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- os: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- re: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- dataclasses: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- datetime: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- Python 3.9 以上（Spark 不要）。

## 配置する実装
- dbx_config.py

## 導入手順
1. 対象の案件の構成（カタログ・スキーマ・層・Databricks Runtime の版）と既存の規約を確認する。
2. 実装ファイル dbx_config.py を同じフォルダーへ配置する（ワークスペースのファイル、または Python パッケージとして）。
3. example.py を参考に、表名・列・しきい値を案件に合わせて組み込む。
4. 同梱のテスト（test_dbx_config.py）を同じフォルダーに置き、pytest で実行する。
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
- 名前に使えるのは英数字とアンダースコアだけ（日本語や記号を含む既存の表名は扱えない）。値（日付など）は表名のように文へ埋め込まず、spark.sql の args で渡す。
- Python 3.13 で同梱の pytest を実行して確認済み（Spark 不要）。

## 導入先での確認
- 同梱のテストを pytest で実行する。
- example.py の内容を、開発環境の Databricks で実際のデータの一部を使って試す。
- 同じ日付・同じ入力で 2 回実行し、件数と内容が変わらないことを確認する。
- 権限のない利用者・空の入力・不正なデータでの挙動を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（4 passed）; npm run catalog:test-databricks

## 出典
{
  "source": {
    "path": "scripts/catalog/databricks-library/dbx_config.py",
    "commit": null,
    "sha256": "0cc55248dc299056b520a4260a17bcb5e81d01f202cc827d3807890352d42b98",
    "modified": false
  },
  "provenance": [
    {
      "file": "dbx_config.py",
      "path": "scripts/catalog/databricks-library/dbx_config.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
