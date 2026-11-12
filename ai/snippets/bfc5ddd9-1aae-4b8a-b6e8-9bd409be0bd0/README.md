# Structured Streaming から Delta への upsert（foreachBatch・冪等な追記・重複の除去・終了の待ち合わせ）

ID: bfc5ddd9-1aae-4b8a-b6e8-9bd409be0bd0
Revision: 1
Fingerprint: e8b9ddc29d09da65d90e083dbadda9212e833a3de0d059088b6687f2a7775e0a

## 用途
ストリームをマイクロバッチごとに Delta テーブルへ upsert する。同じバッチが再度流れても結果が変わらないようにし、1 つのバッチから複数の表へ書く追記をアプリ ID とバッチ ID で冪等にし、再送されたイベントをウォーターマークの範囲で除き、ストリームの失敗を例外として伝える。
- Databricks の案件で、Structured Streaming から Delta への upsertが必要なとき。
- ストリームをマイクロバッチごとに Delta テーブルへ upsert する。同じバッチが再度流れても結果が変わらないようにし、1 つのバッチから複数の表へ書く追記をアプリ ID とバッチ ID で冪等にし、再送されたイベントをウォーターマークの範囲で除き、ストリームの失敗を例外として伝える。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- Databricks の標準機能（予測最適化・宣言型パイプラインの自動管理など）で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- re: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- pyspark.sql: 対応バージョン未確認 (runtime) Databricks Runtime に含まれる。ローカルでは pip install pyspark（Runtime と同じ系列の版）。
- delta_merge: 対応バージョン未確認 (builtin) 同梱のファイル（delta_merge.py）。同じフォルダーに置く。
- delta.tables: 対応バージョン未確認 (runtime) Databricks Runtime に含まれる。ローカルでは pip install delta-spark（pyspark の版に対応するもの）。
- Databricks Runtime 13.3 LTS 以上、またはローカルの PySpark 3.5 以上 + delta-spark（Java 17 以上）。

## 配置する実装
- stream_merge.py
- delta_merge.py

## 導入手順
1. 対象の案件の構成（カタログ・スキーマ・層・Databricks Runtime の版）と既存の規約を確認する。
2. 実装ファイル stream_merge.py、delta_merge.py を同じフォルダーへ配置する（ワークスペースのファイル、または Python パッケージとして）。
3. example.py を参考に、表名・列・しきい値を案件に合わせて組み込む。
4. 同梱のテスト（test_stream_merge.py と conftest.py）を同じフォルダーに置き、pytest で実行する。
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
- 表より古い変更が後から届いた場合は、そのまま上書きされる（順序を守るには、バッチの前処理で新しい行だけに絞る）。チェックポイントを消してやり直すとバッチ ID が 0 に戻るので、追記のアプリ ID も変える。進捗の入力行数は、1 つのバッチで入力を複数回読むと実際より多く出るため、返さない。常時起動のストリームの監視・再起動は扱わない。
- ローカルの PySpark 4.0.1 + delta-spark 4.0.0（Java 21）で同梱の pytest を実行して確認済み。 書き込み後・記録前の失敗を再現し、再起動後に重複しないことを確認した（ファイルのストリーム）。Kafka などの取り込み元と Databricks のワークスペース上では未実行（Unity Catalog・サーバーレス・Photon での動作は利用先で確認する）。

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
    "path": "scripts/catalog/databricks-library/stream_merge.py",
    "commit": null,
    "sha256": "e995d17b6cc4f7dd375548358418cd3e912d4322b2d7e1b684570141fc3e8e59",
    "modified": false
  },
  "provenance": [
    {
      "file": "stream_merge.py",
      "path": "scripts/catalog/databricks-library/stream_merge.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "delta_merge.py",
      "path": "scripts/catalog/databricks-library/delta_merge.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
