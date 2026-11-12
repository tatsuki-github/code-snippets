# データ品質の検査（ルールの宣言・行ごとの合否・隔離・集計・しきい値での停止）

ID: 26236362-e542-4371-ba63-559a85dfbfc5
Revision: 1
Fingerprint: 0381c118b22c6ea8c082c7df5da310a218b54eeb1da1e0930ecd8679bfd56064

## 用途
PySpark でデータ品質を検査する。NULL・重複・範囲・選択肢・正規表現・任意の条件をルールとして宣言し、不合格の行を隔離の表へ分け、ルールごとの件数を集計し、割合や件数がしきい値を外れたらジョブを失敗させる。同じルールを宣言型パイプラインの expectations にも渡せる。
- Databricks の案件で、データ品質の検査が必要なとき。
- PySpark でデータ品質を検査する。NULL・重複・範囲・選択肢・正規表現・任意の条件をルールとして宣言し、不合格の行を隔離の表へ分け、ルールごとの件数を集計し、割合や件数がしきい値を外れたらジョブを失敗させる。同じルールを宣言型パイプラインの expectations にも渡せる。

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
- dq_checks.py

## 導入手順
1. 対象の案件の構成（カタログ・スキーマ・層・Databricks Runtime の版）と既存の規約を確認する。
2. 実装ファイル dq_checks.py を同じフォルダーへ配置する（ワークスペースのファイル、または Python パッケージとして）。
3. example.py を参考に、表名・列・しきい値を案件に合わせて組み込む。
4. 同梱のテスト（test_dq_checks.py と conftest.py）を同じフォルダーに置き、pytest で実行する。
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
- 条件の評価が NULL になる行は不合格として扱う。unique は重複した行をすべて不合格にする（どれを残すかは決めない）。expr の条件式は信頼できる設定からだけ渡す。大きな表で unique を使うと並べ替えが発生するので、キーで区切られた範囲に絞る。
- ローカルの PySpark 4.0.1 + delta-spark 4.0.0（Java 21）で同梱の pytest を実行して確認済み。 Databricks のワークスペース上では未実行（Unity Catalog・サーバーレス・Photon での動作は利用先で確認する）。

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
    "path": "scripts/catalog/databricks-library/dq_checks.py",
    "commit": null,
    "sha256": "5278f82421aa8be6f02092a0964688bdaecd73aa55a8c1d5cc6a44e06fdceaf2",
    "modified": false
  },
  "provenance": [
    {
      "file": "dq_checks.py",
      "path": "scripts/catalog/databricks-library/dq_checks.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
