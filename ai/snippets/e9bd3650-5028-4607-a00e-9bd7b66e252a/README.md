# 個人情報の削除依頼への対応と仮名化（複数の表からの削除・検証・物理削除の文・鍵つきハッシュ）

ID: e9bd3650-5028-4607-a00e-9bd7b66e252a
Revision: 1
Fingerprint: 56df7ac0933516355027074ee71e9f89eaf3583e31019f93eb75216c339b30f0

## 用途
登録した表すべてから対象者の行を削除するか、個人を特定する列だけを消し、表ごとの件数を記録する。現在の版に残っていないことを検証し、古い版のファイルを物理的に消すための文を作り、列を鍵つきのハッシュへ置き換える。
- Databricks の案件で、個人情報の削除依頼への対応と仮名化が必要なとき。
- 登録した表すべてから対象者の行を削除するか、個人を特定する列だけを消し、表ごとの件数を記録する。現在の版に残っていないことを検証し、古い版のファイルを物理的に消すための文を作り、列を鍵つきのハッシュへ置き換える。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- Databricks の標準機能（予測最適化・宣言型パイプラインの自動管理など）で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- re: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- dataclasses: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- delta.tables: 対応バージョン未確認 (runtime) Databricks Runtime に含まれる。ローカルでは pip install delta-spark（pyspark の版に対応するもの）。
- pyspark.sql: 対応バージョン未確認 (runtime) Databricks Runtime に含まれる。ローカルでは pip install pyspark（Runtime と同じ系列の版）。
- Databricks Runtime 13.3 LTS 以上、またはローカルの PySpark 3.5 以上 + delta-spark（Java 17 以上）。
- Databricks 上でしか動かない部分: REORG TABLE ... APPLY (PURGE) の実行確認。

## 配置する実装
- pii_erasure.py

## 導入手順
1. 対象の案件の構成（カタログ・スキーマ・層・Databricks Runtime の版）と既存の規約を確認する。
2. 実装ファイル pii_erasure.py を同じフォルダーへ配置する（ワークスペースのファイル、または Python パッケージとして）。
3. example.py を参考に、表名・列・しきい値を案件に合わせて組み込む。
4. 同梱のテスト（test_pii_erasure.py と conftest.py）を同じフォルダーに置き、pytest で実行する。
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
- DELETE しただけでは古い版のファイルにデータが残り、VACUUM の保持期間（既定 7 日）を過ぎるまでタイムトラベルで読める。上流の表を登録し忘れると、作り直しで下流へ戻ってくる。バックアップ・外部へ連携済みのデータ・ログは対象外。REORG ... APPLY (PURGE) はローカルの組み合わせでは実行できなかったため、文の形だけを確認した。法的な要件は利用先で確認する（法務の助言ではない）。
- ローカルの PySpark 4.0.1 + delta-spark 4.0.0（Java 21）で同梱の pytest を実行して確認済み。 削除・列の消去・再実行・検証・VACUUM と、鍵つきハッシュの値を確認した。REORG の実行と Databricks のワークスペース上では未実行（Unity Catalog・サーバーレス・Photon での動作は利用先で確認する）。

## 導入先での確認
- 同梱のテストをローカルの PySpark + delta-spark で実行する（pip install pyspark delta-spark pytest）。
- example.py の内容を、開発環境の Databricks で実際のデータの一部を使って試す。
- 同じ日付・同じ入力で 2 回実行し、件数と内容が変わらないことを確認する。
- 権限のない利用者・空の入力・不正なデータでの挙動を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Python 3.13.18; pytest; PySpark 4.0.1; delta-spark 4.0.0（ローカル。Databricks 上では未実行）; 同梱テストを実装と同じフォルダーへ展開して実行（4 passed）; npm run catalog:test-databricks

## 出典
{
  "source": {
    "path": "scripts/catalog/databricks-library/pii_erasure.py",
    "commit": null,
    "sha256": "ec03ff9d0a23868d5d13f6097cd2c8146ee9bfe6a1edf486b7bd8ce25535ecf2",
    "modified": false
  },
  "provenance": [
    {
      "file": "pii_erasure.py",
      "path": "scripts/catalog/databricks-library/pii_erasure.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
