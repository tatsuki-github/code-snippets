# GitHub Actions: Databricks のテスト・bundle の検証・本番への配置

ID: b006951f-8842-4017-ad02-55cc6d1aadae
Revision: 1
Fingerprint: 012a8a1397ea7a200547a1d8bfec54e5ac36834b1f6d8d21549a16d26d3a0d1f

## 用途
プルリクエストでローカルの Spark によるテストと bundle validate を行い、main へのマージで本番へ配置するワークフロー。サービスプリンシパルの認証情報は Secrets から渡し、本番は Environment の承認を挟める。
- Databricks の案件で、GitHub Actions: Databricks のテスト・bundle の検証・本番への配置が必要なとき。
- プルリクエストでローカルの Spark によるテストと bundle validate を行い、main へのマージで本番へ配置するワークフロー。サービスプリンシパルの認証情報は Secrets から渡し、本番は Environment の承認を挟める。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- Databricks の標準機能（予測最適化・宣言型パイプラインの自動管理など）で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- GitHub Actions と Databricks CLI。
- Databricks 上でしか動かない部分: bundle validate / deploy。

## 配置する実装
- ci-databricks.yml

## 導入手順
1. 対象の案件の構成（カタログ・スキーマ・層・Databricks Runtime の版）と既存の規約を確認する。
2. 実装ファイル ci-databricks.yml を同じフォルダーへ配置する。
3. example.md を参考に、表名・列・しきい値を案件に合わせて組み込む。
4. 同梱のテスト（test_ci_databricks.py）を同じフォルダーに置き、pytest で実行する。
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
- GitHub Actions 上では未実行。databricks/setup-cli は @main を参照しているので、再現性が必要なら版を固定する。フォークからのプルリクエストでは Secrets が渡らない。
- 同梱の pytest で、テストの後に配置されること・権限・認証情報の渡し方を静的に確認済み。GitHub Actions では未実行。

## 導入先での確認
- 同梱のテストを pytest で実行する。
- example.md の内容を、開発環境の Databricks で実際のデータの一部を使って試す。
- 同じ日付・同じ入力で 2 回実行し、件数と内容が変わらないことを確認する。
- 権限のない利用者・空の入力・不正なデータでの挙動を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（1 passed）; npm run catalog:test-databricks

## 出典
{
  "source": {
    "path": "scripts/catalog/databricks-library/ci-databricks.yml",
    "commit": null,
    "sha256": "9744ec9cdcef9d11f89ed2cf791047548f09cea35719136362ec14fdcfc31066",
    "modified": false
  },
  "provenance": [
    {
      "file": "ci-databricks.yml",
      "path": "scripts/catalog/databricks-library/ci-databricks.yml",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
