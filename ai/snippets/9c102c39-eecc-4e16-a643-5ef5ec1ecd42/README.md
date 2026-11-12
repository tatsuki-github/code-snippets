# スキーマの安全な変更（差分の分類・型の拡張・危険な変更の停止・改名・データ契約の検査）

ID: 9c102c39-eecc-4e16-a643-5ef5ec1ecd42
Revision: 1
Fingerprint: 50e85f4e03ff5464a35fbe2bce96aac3c41dfd50e8c4fa4a355ec12b7d600364

## 用途
Delta テーブルのスキーマを、あるべき定義へ近づける。差分を安全な変更（列の追加・型の拡張・NOT NULL の解除）と危険な変更（列の削除・型の変更・NOT NULL の追加）に分類し、安全なものだけを ALTER TABLE にして実行する。危険な変更が混ざっていれば何も実行しない。列の改名と、取り込むデータが取り決めたスキーマに合っているかの検査も行う。
- Databricks の案件で、スキーマの安全な変更が必要なとき。
- Delta テーブルのスキーマを、あるべき定義へ近づける。差分を安全な変更（列の追加・型の拡張・NOT NULL の解除）と危険な変更（列の削除・型の変更・NOT NULL の追加）に分類し、安全なものだけを ALTER TABLE にして実行する。危険な変更が混ざっていれば何も実行しない。列の改名と、取り込むデータが取り決めたスキーマに合っているかの検査も行う。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- Databricks の標準機能（予測最適化・宣言型パイプラインの自動管理など）で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- re: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- dataclasses: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- pyspark.sql: 対応バージョン未確認 (runtime) Databricks Runtime に含まれる。ローカルでは pip install pyspark（Runtime と同じ系列の版）。
- Databricks Runtime 13.3 LTS 以上、またはローカルの PySpark 3.5 以上 + delta-spark（Java 17 以上）。

## 配置する実装
- schema_evolution.py

## 導入手順
1. 対象の案件の構成（カタログ・スキーマ・層・Databricks Runtime の版）と既存の規約を確認する。
2. 実装ファイル schema_evolution.py を同じフォルダーへ配置する（ワークスペースのファイル、または Python パッケージとして）。
3. example.py を参考に、表名・列・しきい値を案件に合わせて組み込む。
4. 同梱のテスト（test_schema_evolution.py と conftest.py）を同じフォルダーに置き、pytest で実行する。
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
- 型の拡張には Delta の型拡張の機能（Databricks Runtime 15.4 以上 / delta-spark 4）が、改名と削除には列マッピングが必要で、どちらも古い読み取り側からは読めなくなる。差分からは改名を判定できない（削除 + 追加に見える）ので、改名は明示的に呼ぶ。NOT NULL の追加と型の変更は自動では行わない。
- ローカルの PySpark 4.0.1 + delta-spark 4.0.0（Java 21）で同梱の pytest を実行して確認済み。 型の拡張・列の追加・改名・削除の後も値が保たれることを確認した。Databricks のワークスペース上では未実行（Unity Catalog・サーバーレス・Photon での動作は利用先で確認する）。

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
    "path": "scripts/catalog/databricks-library/schema_evolution.py",
    "commit": null,
    "sha256": "0e56a2c718ef28b8cdd19872530e8a0216c335a8aef9cd2af8f79a68934f740b",
    "modified": false
  },
  "provenance": [
    {
      "file": "schema_evolution.py",
      "path": "scripts/catalog/databricks-library/schema_evolution.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
