# Unity Catalog の権限を宣言で管理（GRANT / REVOKE の生成・現在との差分・上位の USE 権限の補完）

ID: e1b976bd-ddf0-49d1-9f1a-198447d538e8
Revision: 1
Fingerprint: 5f5ef5233c1d37ca199b4cea5b25365acb004c13fb7a9acfd14184c2280d7441

## 用途
「誰に・何を・どの権限」を宣言し、GRANT / REVOKE 文を作る。対象の種類と権限の組み合わせを検査し、名前をバッククォートで囲み、上位の USE CATALOG / USE SCHEMA を補い、SHOW GRANTS の結果との差分だけを出す。
- Databricks の案件で、Unity Catalog の権限を宣言で管理が必要なとき。
- 「誰に・何を・どの権限」を宣言し、GRANT / REVOKE 文を作る。対象の種類と権限の組み合わせを検査し、名前をバッククォートで囲み、上位の USE CATALOG / USE SCHEMA を補い、SHOW GRANTS の結果との差分だけを出す。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- Databricks の標準機能（予測最適化・宣言型パイプラインの自動管理など）で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- re: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- dataclasses: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- Python 3.9 以上（Spark 不要）。

## 配置する実装
- uc_grants.py

## 導入手順
1. 対象の案件の構成（カタログ・スキーマ・層・Databricks Runtime の版）と既存の規約を確認する。
2. 実装ファイル uc_grants.py を同じフォルダーへ配置する（ワークスペースのファイル、または Python パッケージとして）。
3. example.py を参考に、表名・列・しきい値を案件に合わせて組み込む。
4. 同梱のテスト（test_uc_grants.py）を同じフォルダーに置き、pytest で実行する。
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
- 文を作るだけで、実行はしない（表示してレビューしてから spark.sql で実行する）。権限の一覧は主なものだけで、Databricks の更新で増えた権限は PRIVILEGES に追加する。所有者の変更・行フィルター・列マスク・外部ロケーションの権限は扱わない。
- Python 3.13 で同梱の pytest を実行して確認済み（Spark 不要）。生成した文を Databricks で実行する確認は未実施。

## 導入先での確認
- 同梱のテストを pytest で実行する。
- example.py の内容を、開発環境の Databricks で実際のデータの一部を使って試す。
- 同じ日付・同じ入力で 2 回実行し、件数と内容が変わらないことを確認する。
- 権限のない利用者・空の入力・不正なデータでの挙動を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（15 passed）; npm run catalog:test-databricks

## 出典
{
  "source": {
    "path": "scripts/catalog/databricks-library/uc_grants.py",
    "commit": null,
    "sha256": "5a3da0947a1bd10920f1a77dbae784d2eea58b9981b73f0078b7411de8a9c908",
    "modified": false
  },
  "provenance": [
    {
      "file": "uc_grants.py",
      "path": "scripts/catalog/databricks-library/uc_grants.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
