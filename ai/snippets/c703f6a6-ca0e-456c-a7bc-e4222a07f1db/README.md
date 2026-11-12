# 新旧の表の突き合わせ（移行の検証: 行ごとの比較・許容誤差・集計での比較・報告書）

ID: c703f6a6-ca0e-456c-a7bc-e4222a07f1db
Revision: 1
Fingerprint: 3035db05ed3b0405630083dcc70fa4371bd143b390a9fff9ceab2eefe4f48167

## 用途
DWH からの移行や作り直しで、新旧のデータが一致することを確かめる。キーで突き合わせて片方だけの行・値が違う行・列ごとの不一致の件数と見本を出し、数値と日時の許容誤差や空白・空文字の同一視を指定できる。全件を持ってこられない場合のために、列ごとの集計と、同じ集計を移行元で実行する SQL も作る。
- Databricks の案件で、新旧の表の突き合わせが必要なとき。
- DWH からの移行や作り直しで、新旧のデータが一致することを確かめる。キーで突き合わせて片方だけの行・値が違う行・列ごとの不一致の件数と見本を出し、数値と日時の許容誤差や空白・空文字の同一視を指定できる。全件を持ってこられない場合のために、列ごとの集計と、同じ集計を移行元で実行する SQL も作る。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- Databricks の標準機能（予測最適化・宣言型パイプラインの自動管理など）で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- re: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- pyspark.sql: 対応バージョン未確認 (runtime) Databricks Runtime に含まれる。ローカルでは pip install pyspark（Runtime と同じ系列の版）。
- Databricks Runtime 13.3 LTS 以上、またはローカルの PySpark 3.5 以上 + delta-spark（Java 17 以上）。

## 配置する実装
- table_reconcile.py

## 導入手順
1. 対象の案件の構成（カタログ・スキーマ・層・Databricks Runtime の版）と既存の規約を確認する。
2. 実装ファイル table_reconcile.py を同じフォルダーへ配置する（ワークスペースのファイル、または Python パッケージとして）。
3. example.py を参考に、表名・列・しきい値を案件に合わせて組み込む。
4. 同梱のテスト（test_table_reconcile.py と conftest.py）を同じフォルダーに置き、pytest で実行する。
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
- キーが重複している場合は、行の突き合わせを行わない（重複の件数だけを返す）。行ごとの比較は全外部結合なので、大きな表は日付などで区切って実行する。集計での比較は一致の必要条件であり、行の入れ替わりのような差は見つけられない。文字列の最小・最大は、データベースの照合順序によって結果が違うことがある。
- ローカルの PySpark 4.0.1 + delta-spark 4.0.0（Java 21）で同梱の pytest を実行して確認済み。 生成した集計の SQL は Spark で実行して確認した。移行元のデータベースでの実行と Databricks のワークスペース上では未実行（Unity Catalog・サーバーレス・Photon での動作は利用先で確認する）。

## 導入先での確認
- 同梱のテストをローカルの PySpark + delta-spark で実行する（pip install pyspark delta-spark pytest）。
- example.py の内容を、開発環境の Databricks で実際のデータの一部を使って試す。
- 同じ日付・同じ入力で 2 回実行し、件数と内容が変わらないことを確認する。
- 権限のない利用者・空の入力・不正なデータでの挙動を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Python 3.13.18; pytest; PySpark 4.0.1; delta-spark 4.0.0（ローカル。Databricks 上では未実行）; 同梱テストを実装と同じフォルダーへ展開して実行（5 passed）; npm run catalog:test-databricks

## 出典
{
  "source": {
    "path": "scripts/catalog/databricks-library/table_reconcile.py",
    "commit": null,
    "sha256": "4eaa2f4bbdf1a7e649536151d5fe38858b64df9ef6f7a17d44a8535054e4b1db",
    "modified": false
  },
  "provenance": [
    {
      "file": "table_reconcile.py",
      "path": "scripts/catalog/databricks-library/table_reconcile.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
