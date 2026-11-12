# SCD Type 2 の履歴の組み立て直し（遅れて届いた変更・過去の訂正・削除と再登録・1 回に複数の変更）

ID: 4ba0055d-d6c3-4003-9740-f9e6ad391466
Revision: 1
Fingerprint: 9b6f936d89b36c46f4fa07c622487185ebb71c9504171dda37af6f4fe4d440c6

## 用途
変更イベントから SCD Type 2 の履歴を正しく保つ。同じキーの変更が 1 回に複数あっても途中の版を残し、過去の日時の変更を履歴の途中へ差し込み、既存の版を訂正し、削除と再登録による期間の空きを扱う。変更のあったキーだけを 1 回の MERGE で置き換え、どの順で流しても同じ結果になる。
- Databricks の案件で、SCD Type 2 の履歴の組み立て直しが必要なとき。
- 変更イベントから SCD Type 2 の履歴を正しく保つ。同じキーの変更が 1 回に複数あっても途中の版を残し、過去の日時の変更を履歴の途中へ差し込み、既存の版を訂正し、削除と再登録による期間の空きを扱う。変更のあったキーだけを 1 回の MERGE で置き換え、どの順で流しても同じ結果になる。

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
- Databricks Runtime 13.3 LTS 以上、またはローカルの PySpark 3.5 以上 + delta-spark（Java 17 以上）。

## 配置する実装
- scd2_history.py

## 導入手順
1. 対象の案件の構成（カタログ・スキーマ・層・Databricks Runtime の版）と既存の規約を確認する。
2. 実装ファイル scd2_history.py を同じフォルダーへ配置する（ワークスペースのファイル、または Python パッケージとして）。
3. example.py を参考に、表名・列・しきい値を案件に合わせて組み込む。
4. 同梱のテスト（test_scd2_history.py と conftest.py）を同じフォルダーに置き、pytest で実行する。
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
- 変更のあったキーの履歴を読み直して組み立てるので、1 つのキーに数万の版がある表では重くなる。同じ表へ同時に書き込むジョブは 1 つにする。同じキー・同じ有効日時のイベントが複数ある場合は、順序を決める列（sequence_col）が必要。業務上の有効日時だけを扱い、「いつ登録されたか」を別に持つ履歴（バイテンポラル）は扱わない。
- ローカルの PySpark 4.0.1 + delta-spark 4.0.0（Java 21）で同梱の pytest を実行して確認済み。 途中への差し込み・訂正・削除と再登録・順不同での一致・再実行を確認した。Databricks のワークスペース上では未実行（Unity Catalog・サーバーレス・Photon での動作は利用先で確認する）。

## 導入先での確認
- 同梱のテストをローカルの PySpark + delta-spark で実行する（pip install pyspark delta-spark pytest）。
- example.py の内容を、開発環境の Databricks で実際のデータの一部を使って試す。
- 同じ日付・同じ入力で 2 回実行し、件数と内容が変わらないことを確認する。
- 権限のない利用者・空の入力・不正なデータでの挙動を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Python 3.13.18; pytest; PySpark 4.0.1; delta-spark 4.0.0（ローカル。Databricks 上では未実行）; 同梱テストを実装と同じフォルダーへ展開して実行（7 passed）; npm run catalog:test-databricks

## 出典
{
  "source": {
    "path": "scripts/catalog/databricks-library/scd2_history.py",
    "commit": null,
    "sha256": "28600a079da36c0661e921d1239e9250e18cfc368938f82aed293149de52f172",
    "modified": false
  },
  "provenance": [
    {
      "file": "scd2_history.py",
      "path": "scripts/catalog/databricks-library/scd2_history.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
