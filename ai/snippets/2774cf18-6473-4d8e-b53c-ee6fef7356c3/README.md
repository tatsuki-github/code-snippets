# ジョブの制御（書き込みの競合の再試行・表による排他・台帳つきで再開できるバックフィル）

ID: 2774cf18-6473-4d8e-b53c-ee6fef7356c3
Revision: 1
Fingerprint: f373443d2042ab2ce83ac74db46b5292ebf0b46907de215520085e51b2a95c4d

## 用途
同じ表への同時書き込みで起きる Delta の競合だけを間隔を空けて再試行し、「同時に 1 つだけ」を期限つきのリースで保証し、期間を区切ったバックフィルの進み具合を台帳に残して途中から再開できるようにする。
- Databricks の案件で、ジョブの制御が必要なとき。
- 同じ表への同時書き込みで起きる Delta の競合だけを間隔を空けて再試行し、「同時に 1 つだけ」を期限つきのリースで保証し、期間を区切ったバックフィルの進み具合を台帳に残して途中から再開できるようにする。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- Databricks の標準機能（予測最適化・宣言型パイプラインの自動管理など）で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- datetime: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- random: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- re: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- time: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- uuid: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- contextlib: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- delta.tables: 対応バージョン未確認 (runtime) Databricks Runtime に含まれる。ローカルでは pip install delta-spark（pyspark の版に対応するもの）。
- pyspark.sql: 対応バージョン未確認 (runtime) Databricks Runtime に含まれる。ローカルでは pip install pyspark（Runtime と同じ系列の版）。
- Databricks Runtime 13.3 LTS 以上、またはローカルの PySpark 3.5 以上 + delta-spark（Java 17 以上）。

## 配置する実装
- job_control.py

## 導入手順
1. 対象の案件の構成（カタログ・スキーマ・層・Databricks Runtime の版）と既存の規約を確認する。
2. 実装ファイル job_control.py を同じフォルダーへ配置する（ワークスペースのファイル、または Python パッケージとして）。
3. example.py を参考に、表名・列・しきい値を案件に合わせて組み込む。
4. 同梱のテスト（test_job_control.py と conftest.py）を同じフォルダーに置き、pytest で実行する。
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
- リースの期限は、処理にかかる時間より十分長くする（処理中に切れると、他の実行が始まる）。競合の判定は例外のクラス名とメッセージによるので、Databricks の版でエラー名が変わった場合は RETRYABLE に足す。再試行する処理は、読み直しから書き込みまでを含め、再実行で重複しないように作る。バックフィルの区間の並列実行は扱わない（順に処理する）。
- ローカルの PySpark 4.0.1 + delta-spark 4.0.0（Java 21）で同梱の pytest を実行して確認済み。 4 つのスレッドから同時にリースを取りに行き、取れるのが 1 つだけであることを確認した。実際の競合エラーの発生と Databricks のワークスペース上では未実行（Unity Catalog・サーバーレス・Photon での動作は利用先で確認する）。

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
    "path": "scripts/catalog/databricks-library/job_control.py",
    "commit": null,
    "sha256": "17f17a0b394eefbe3732aa409b31ed0bd77ad7a7b74186a152de7011446f0d57",
    "modified": false
  },
  "provenance": [
    {
      "file": "job_control.py",
      "path": "scripts/catalog/databricks-library/job_control.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
