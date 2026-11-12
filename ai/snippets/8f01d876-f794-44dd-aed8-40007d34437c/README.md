# システムテーブルによる費用と運用の監視クエリ（製品別・ジョブ別・タグ別の費用、失敗率、遅い問い合わせ、下流の表）

ID: 8f01d876-f794-44dd-aed8-40007d34437c
Revision: 2
Fingerprint: 145218377c55410114b45ced8375ca53a2df6945f40c2f1ddf268571f924e645

## 用途
Databricks のシステムテーブルから、日別・製品別の費用、費用の大きいジョブ、タグ別の費用、ジョブの失敗率と実行時間、遅い問い合わせ、ある表を参照している下流の表を調べる SQL。ダッシュボードやアラートの元にする。
- Databricks の案件で、システムテーブルによる費用と運用の監視クエリが必要なとき。
- Databricks のシステムテーブルから、日別・製品別の費用、費用の大きいジョブ、タグ別の費用、ジョブの失敗率と実行時間、遅い問い合わせ、ある表を参照している下流の表を調べる SQL。ダッシュボードやアラートの元にする。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- Databricks の標準機能（予測最適化・宣言型パイプラインの自動管理など）で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- Unity Catalog が有効な Databricks のワークスペース（SQL ウェアハウス）。
- Databricks 上でしか動かない部分: すべて（システムテーブルの問い合わせ）。

## 配置する実装
- system_tables_monitoring.sql

## 導入手順
1. 対象の案件の構成（カタログ・スキーマ・層・Databricks Runtime の版）と既存の規約を確認する。
2. 実装ファイル system_tables_monitoring.sql を同じフォルダーへ配置する。
3. example.sql を参考に、表名・列・しきい値を案件に合わせて組み込む。
4. 同梱のテスト（test_system_tables_monitoring.py と conftest.py）を同じフォルダーに置き、pytest で実行する。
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
- Databricks では未実行。システムテーブルの列名は公開されている定義に基づくが、更新で増減するので、使う前に DESCRIBE TABLE で確かめる。金額は定価での概算で、契約の割引は反映されない。システムスキーマの有効化と SELECT 権限が必要。
- 同梱の pytest で、読み取り専用であること・期間の絞り込み・単価の結合条件を静的に確認し、Spark の SQL の構文解析に通ることを確認済み。システムテーブルがないため、実行と列名の確認は未実施。

## 導入先での確認
- 同梱のテストをローカルの PySpark + delta-spark で実行する（pip install pyspark delta-spark pytest）。
- example.sql の内容を、開発環境の Databricks で実際のデータの一部を使って試す。
- 同じ日付・同じ入力で 2 回実行し、件数と内容が変わらないことを確認する。
- 権限のない利用者・空の入力・不正なデータでの挙動を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Python 3.13.18; pytest; PySpark 4.0.1; delta-spark 4.0.0（ローカル。Databricks 上では未実行）; 同梱テストを実装と同じフォルダーへ展開して実行（4 passed）; npm run catalog:test-databricks

## 出典
{
  "source": {
    "path": "scripts/catalog/databricks-library/system_tables_monitoring.sql",
    "commit": null,
    "sha256": "4a35bcc485e4106f8f276b278b2964b093083b1a4886855f77a157a305cbf8f0",
    "modified": false
  },
  "provenance": [
    {
      "file": "system_tables_monitoring.sql",
      "path": "scripts/catalog/databricks-library/system_tables_monitoring.sql",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
