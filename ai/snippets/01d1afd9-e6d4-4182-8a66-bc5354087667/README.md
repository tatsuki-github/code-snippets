# Bronze 層への取り込み（監査列・バッチ単位の置き換え・Auto Loader の設定とストリーム書き込み）

ID: 01d1afd9-e6d4-4182-8a66-bc5354087667
Revision: 1
Fingerprint: 43103c3e81b6a2654eaf31044211b3e72addec6fe473c12bdb8a54ef1d1682bc

## 用途
ファイルを Bronze の Delta テーブルへ取り込む。取り込み日時・元ファイル・バッチ ID を付け、読めなかった行を残し、同じバッチの再実行で重複させない。Auto Loader の設定の組み立てと、新しいファイルだけを処理するストリーム書き込みも含む。
- Databricks の案件で、Bronze 層への取り込みが必要なとき。
- ファイルを Bronze の Delta テーブルへ取り込む。取り込み日時・元ファイル・バッチ ID を付け、読めなかった行を残し、同じバッチの再実行で重複させない。Auto Loader の設定の組み立てと、新しいファイルだけを処理するストリーム書き込みも含む。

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
- pyspark.sql.utils: 対応バージョン未確認 (runtime) Databricks Runtime に含まれる。ローカルでは pip install pyspark（Runtime と同じ系列の版）。
- Databricks Runtime 13.3 LTS 以上、またはローカルの PySpark 3.5 以上 + delta-spark（Java 17 以上）。
- Databricks 上でしか動かない部分: read_autoloader。

## 配置する実装
- bronze_ingest.py

## 導入手順
1. 対象の案件の構成（カタログ・スキーマ・層・Databricks Runtime の版）と既存の規約を確認する。
2. 実装ファイル bronze_ingest.py を同じフォルダーへ配置する（ワークスペースのファイル、または Python パッケージとして）。
3. example.py を参考に、表名・列・しきい値を案件に合わせて組み込む。
4. 同梱のテスト（test_bronze_ingest.py と conftest.py）を同じフォルダーに置き、pytest で実行する。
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
- read_autoloader（cloudFiles）は Databricks 上だけで動く。Delta の列名には空白と , ; { } ( ) = を使えないので、スキーマで英数字の名前を付ける。チェックポイントは表ごとに 1 つにし、消したり使い回したりしない。
- ローカルの PySpark 4.0.1 + delta-spark 4.0.0（Java 21）で同梱の pytest を実行して確認済み。 Auto Loader は設定の内容だけを検証し、ストリームの書き込みはファイルのストリームで確認した。Databricks のワークスペース上では未実行（Unity Catalog・サーバーレス・Photon での動作は利用先で確認する）。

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
    "path": "scripts/catalog/databricks-library/bronze_ingest.py",
    "commit": null,
    "sha256": "4d231ff527b97e131679c1922c684370e5faf3d3486f20b3ec39d6da2ec87129",
    "modified": false
  },
  "provenance": [
    {
      "file": "bronze_ingest.py",
      "path": "scripts/catalog/databricks-library/bronze_ingest.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
