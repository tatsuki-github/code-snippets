# Databricks Asset Bundles の定義（ジョブ・パイプライン・スキーマを dev / prod へ配置）

ID: 3b36cf64-f510-46f8-870d-df0195cc3dee
Revision: 1
Fingerprint: a7960da4f2d5227f3c8e19afb231fb13e995f9345e55d559afc99ad39ab46bc0

## 用途
Asset Bundles の databricks.yml。変数、スキーマ、サーバーレスのパイプライン、日次のジョブ（パイプラインの更新 → 出力 → 保守）、開発と本番の配置先を定義する。本番はサービスプリンシパルで実行し、スケジュールは本番だけ有効にする。
- Databricks の案件で、Databricks Asset Bundles の定義が必要なとき。
- Asset Bundles の databricks.yml。変数、スキーマ、サーバーレスのパイプライン、日次のジョブ（パイプラインの更新 → 出力 → 保守）、開発と本番の配置先を定義する。本番はサービスプリンシパルで実行し、スケジュールは本番だけ有効にする。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- Databricks の標準機能（予測最適化・宣言型パイプラインの自動管理など）で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- Databricks CLI 0.218 以上（Asset Bundles）。
- Databricks 上でしか動かない部分: bundle validate / deploy。

## 配置する実装
- databricks.yml

## 導入手順
1. 対象の案件の構成（カタログ・スキーマ・層・Databricks Runtime の版）と既存の規約を確認する。
2. 実装ファイル databricks.yml を同じフォルダーへ配置する。
3. example.md を参考に、表名・列・しきい値を案件に合わせて組み込む。
4. 同梱のテスト（test_bundle_config.py）を同じフォルダーに置き、pytest で実行する。
5. 開発環境の Databricks で実行し、前提・注意に書かれた未確認の点を確かめる。

## 使用例
- example.md

## 調整できる箇所
- 表名・列名・キー・しきい値を案件のデータに合わせる。
- 配置先（ワークスペースのフォルダー / パッケージ）と import の書き方を既存の構成に合わせる。

## 維持すべき動作
- 同じ入力で再実行しても結果が変わらないこと（重複して取り込まない・二重に反映しない）。
- 不正な入力（キーの NULL・重複・不正な名前）を黙って通さず、例外にする。
- 名前は検査してから SQL に埋め込み、値はパラメーターで渡す。

## 制約
- databricks bundle validate / deploy は未実行（ワークスペースがないため）。ジョブ・パイプライン・スキーマの定義は公式の databricks-bundles の型で検査したが、最上位の構成（targets・variables・permissions）と値の妥当性は CLI で確認する。ワークスペースの URL・通知先・サービスプリンシパルは例の値。スキーマを bundle で管理すると destroy で削除される。
- 同梱の pytest で、変数と資源の参照・タスクの依存・スケジュールを確認し、公式の databricks-bundles 1.26.0 の型（未知のフィールドを拒否）でジョブ・パイプライン・スキーマを検査済み。CLI での validate / deploy は未実行。

## 導入先での確認
- 同梱のテストを pytest で実行する。
- example.md の内容を、開発環境の Databricks で実際のデータの一部を使って試す。
- 同じ日付・同じ入力で 2 回実行し、件数と内容が変わらないことを確認する。
- 権限のない利用者・空の入力・不正なデータでの挙動を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（4 passed）; npm run catalog:test-databricks

## 出典
{
  "source": {
    "path": "scripts/catalog/databricks-library/databricks.yml",
    "commit": null,
    "sha256": "f447866849ececa990016fdbdd47888b71ec669ad7ea0ddd7317dbdcbf447b18",
    "modified": false
  },
  "provenance": [
    {
      "file": "databricks.yml",
      "path": "scripts/catalog/databricks-library/databricks.yml",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
