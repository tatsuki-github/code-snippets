# Spark の性能診断（キーの偏り・偏りに強い結合・実行計画の問題点・表の区切り方の見直し）

ID: 2c0a9886-b7ef-46c8-ad6b-99f44232ea7e
Revision: 1
Fingerprint: 52f8ab7aad8194c8f6e7915c7df1c8edf00d7a1f2eccba3178044d3a58371051

## 用途
処理が遅い原因を調べる。結合や集計のキーの偏りを数え、偏ったキーを散らして結合し、実行計画から直積・等号以外の結合・Python の UDF・1 区画への集中・区切りの絞り込み漏れを見つけ、表の大きさとファイル数から区切り方の見直し点を出す。
- Databricks の案件で、Spark の性能診断が必要なとき。
- 処理が遅い原因を調べる。結合や集計のキーの偏りを数え、偏ったキーを散らして結合し、実行計画から直積・等号以外の結合・Python の UDF・1 区画への集中・区切りの絞り込み漏れを見つけ、表の大きさとファイル数から区切り方の見直し点を出す。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- Databricks の標準機能（予測最適化・宣言型パイプラインの自動管理など）で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- contextlib: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- io: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- re: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- pyspark.sql: 対応バージョン未確認 (runtime) Databricks Runtime に含まれる。ローカルでは pip install pyspark（Runtime と同じ系列の版）。
- Databricks Runtime 13.3 LTS 以上、またはローカルの PySpark 3.5 以上 + delta-spark（Java 17 以上）。

## 配置する実装
- perf_diagnose.py

## 導入手順
1. 対象の案件の構成（カタログ・スキーマ・層・Databricks Runtime の版）と既存の規約を確認する。
2. 実装ファイル perf_diagnose.py を同じフォルダーへ配置する（ワークスペースのファイル、または Python パッケージとして）。
3. example.py を参考に、表名・列・しきい値を案件に合わせて組み込む。
4. 同梱のテスト（test_perf_diagnose.py と conftest.py）を同じフォルダーに置き、pytest で実行する。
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
- 実行計画の判定は文字列の照合なので、Photon やサーバーレスでは演算子の名前が違い、見つけられないことがある。AQE（適応的クエリ実行）が偏りを自動で処理できる場合は、ソルティングは不要。偏りの集計は全件を数えるので、大きな表では標本（sample）にかける。区切り方の助言は目安で、実際の問い合わせの絞り込み方で判断する。
- ローカルの PySpark 4.0.1 + delta-spark 4.0.0（Java 21）で同梱の pytest を実行して確認済み。 実際の実行計画（直積・等号以外の結合・UDF・区切りの絞り込み漏れ）で検出を確認し、ソルティングの結果が通常の結合と一致することを確認した。Photon の計画と Databricks のワークスペース上では未実行（Unity Catalog・サーバーレス・Photon での動作は利用先で確認する）。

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
    "path": "scripts/catalog/databricks-library/perf_diagnose.py",
    "commit": null,
    "sha256": "0d6b8047d07f5dd931fb09b82c3b6c09040a1bdcf553b07b6fa78ca7db32ea97",
    "modified": false
  },
  "provenance": [
    {
      "file": "perf_diagnose.py",
      "path": "scripts/catalog/databricks-library/perf_diagnose.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
