# Unity Catalog の初期設定 SQL（カタログ・層ごとのスキーマ・ボリューム・権限・行フィルター・列マスク）

ID: 2b5ee645-3f31-4fdc-b9a4-458d49eb4db0
Revision: 3
Fingerprint: 205bb44593ae90fb7b084ba29ea9b7f4f4426cbe41039fa7258e747b878c2f63

## 用途
カタログ、層ごとのスキーマ（bronze / silver / gold / ops / landing）、ボリューム、グループへの権限、担当地域の行フィルター、メールアドレスの列マスクを作る SQL。繰り返し実行できる。
- Databricks の案件で、Unity Catalog の初期設定 SQLが必要なとき。
- カタログ、層ごとのスキーマ（bronze / silver / gold / ops / landing）、ボリューム、グループへの権限、担当地域の行フィルター、メールアドレスの列マスクを作る SQL。繰り返し実行できる。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- Databricks の標準機能（予測最適化・宣言型パイプラインの自動管理など）で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- Unity Catalog が有効な Databricks のワークスペース（SQL ウェアハウス）。
- Databricks 上でしか動かない部分: すべて（Unity Catalog の SQL）。

## 配置する実装
- uc_setup.sql

## 導入手順
1. 対象の案件の構成（カタログ・スキーマ・層・Databricks Runtime の版）と既存の規約を確認する。
2. 実装ファイル uc_setup.sql を同じフォルダーへ配置する。
3. example.sql を参考に、表名・列・しきい値を案件に合わせて組み込む。
4. 同梱のテスト（test_uc_setup_sql.py）を同じフォルダーに置き、pytest で実行する。
5. 開発環境の Databricks で実行し、前提・注意に書かれた未確認の点を確かめる。

## 使用例
- example.sql

## 調整できる箇所
- 表名・列名・キー・しきい値を案件のデータに合わせる。
- 配置先（ワークスペースのフォルダー / パッケージ）と import の書き方を既存の構成に合わせる。

## 維持すべき動作
- 同じ入力で再実行しても結果が変わらないこと（重複して取り込まない・二重に反映しない）。
- 不正な入力（キーの NULL・重複・不正な名前）を黙って通さず、例外にする。
- 名前は検査してから SQL に埋め込み、値はパラメーターで渡す。

## 制約
- Databricks では未実行（文の形・再実行できること・付与先がグループであることを静的に確認しただけ）。カタログ名・グループ名・地域の値は例なので置き換える。実行にはメタストアの CREATE CATALOG 権限が必要。行フィルターと列マスクは、表を作った後に ALTER TABLE で適用する。
- 同梱の pytest で、文の形・再実行できること・権限の内容を静的に確認済み。Databricks では未実行。

## 導入先での確認
- 同梱のテストを pytest で実行する。
- example.sql の内容を、開発環境の Databricks で実際のデータの一部を使って試す。
- 同じ日付・同じ入力で 2 回実行し、件数と内容が変わらないことを確認する。
- 権限のない利用者・空の入力・不正なデータでの挙動を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（1 passed, 1 skipped）; npm run catalog:test-databricks

## 出典
{
  "source": {
    "path": "scripts/catalog/databricks-library/uc_setup.sql",
    "commit": null,
    "sha256": "24f652100b0f35372a6da1d5ebe1ab0ae960ccd73cf1cc496fc2a28bce6660c0",
    "modified": false
  },
  "provenance": [
    {
      "file": "uc_setup.sql",
      "path": "scripts/catalog/databricks-library/uc_setup.sql",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
