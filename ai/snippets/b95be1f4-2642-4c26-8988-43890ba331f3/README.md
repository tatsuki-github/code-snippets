# 時点を守った結合（point-in-time join）で学習データを作る（リークの防止・有効期間・複数の特徴量の表）

ID: b95be1f4-2642-4c26-8988-43890ba331f3
Revision: 1
Fingerprint: 0cef33989b0f9477a5274e70bcc3169e6295e4771fca6b61b9e1ca88f3a0148f

## 用途
機械学習の学習データで、予測する時点ではまだ分からなかった値が混ざること（リーク）を防ぐ。各ラベルの時点について、その時点までに分かっていた最新の特徴量だけを結合し、古すぎる値を使わない上限を指定でき、複数の特徴量の表を同じ規則で結合し、結合の結果にリークがないことを検査する。
- Databricks の案件で、時点を守った結合が必要なとき。
- 機械学習の学習データで、予測する時点ではまだ分からなかった値が混ざること（リーク）を防ぐ。各ラベルの時点について、その時点までに分かっていた最新の特徴量だけを結合し、古すぎる値を使わない上限を指定でき、複数の特徴量の表を同じ規則で結合し、結合の結果にリークがないことを検査する。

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
- point_in_time_join.py

## 導入手順
1. 対象の案件の構成（カタログ・スキーマ・層・Databricks Runtime の版）と既存の規約を確認する。
2. 実装ファイル point_in_time_join.py を同じフォルダーへ配置する（ワークスペースのファイル、または Python パッケージとして）。
3. example.py を参考に、表名・列・しきい値を案件に合わせて組み込む。
4. 同梱のテスト（test_point_in_time_join.py と conftest.py）を同じフォルダーに置き、pytest で実行する。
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
- Databricks の Feature Engineering（特徴量テーブルと時系列キー）が使える環境では、そちらを優先する。同じキー・同じ時刻の特徴量が複数ある場合は例外にする（先に 1 行にまとめる）。ラベルと特徴量を縦に並べて並べ替えるので、1 つのキーに極端に行が集まると遅くなる。モデルの学習・登録・配信（MLflow・Model Serving）は扱わない。
- ローカルの PySpark 4.0.1 + delta-spark 4.0.0（Java 21）で同梱の pytest を実行して確認済み。 素朴な実装（全組み合わせから条件に合う最新を選ぶ）と、乱数で作ったデータで結果が一致することを確認した。Databricks のワークスペース上では未実行（Unity Catalog・サーバーレス・Photon での動作は利用先で確認する）。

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
    "path": "scripts/catalog/databricks-library/point_in_time_join.py",
    "commit": null,
    "sha256": "21baaedc99cec168d784c86e3731f110864d2564ca79d306a732c6a9f8c7c1bf",
    "modified": false
  },
  "provenance": [
    {
      "file": "point_in_time_join.py",
      "path": "scripts/catalog/databricks-library/point_in_time_join.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
