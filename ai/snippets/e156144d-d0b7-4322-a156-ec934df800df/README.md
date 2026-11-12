# Delta テーブルの巻き戻しと調査（複数の表の一括復元・版の差分・検証用のクローン）

ID: e156144d-d0b7-4322-a156-ec934df800df
Revision: 1
Fingerprint: efe9d846e26bdbb3ac003ad1b9a34c1d62f8cfecb9525d1ca4955e9d12efa4c5

## 用途
複数の表を更新する処理が途中で失敗したら、始める前の版へすべて戻す。表を指定の版へ戻す前に戻せるかを確かめ、2 つの版の間で追加・削除・変更された行を調べ、本番の表のシャロークローンで検証用の表を作る。
- Databricks の案件で、Delta テーブルの巻き戻しと調査が必要なとき。
- 複数の表を更新する処理が途中で失敗したら、始める前の版へすべて戻す。表を指定の版へ戻す前に戻せるかを確かめ、2 つの版の間で追加・削除・変更された行を調べ、本番の表のシャロークローンで検証用の表を作る。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- Databricks の標準機能（予測最適化・宣言型パイプラインの自動管理など）で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- re: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- contextlib: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- delta.tables: 対応バージョン未確認 (runtime) Databricks Runtime に含まれる。ローカルでは pip install delta-spark（pyspark の版に対応するもの）。
- pyspark.sql: 対応バージョン未確認 (runtime) Databricks Runtime に含まれる。ローカルでは pip install pyspark（Runtime と同じ系列の版）。
- Databricks Runtime 13.3 LTS 以上、またはローカルの PySpark 3.5 以上 + delta-spark（Java 17 以上）。

## 配置する実装
- delta_recovery.py

## 導入手順
1. 対象の案件の構成（カタログ・スキーマ・層・Databricks Runtime の版）と既存の規約を確認する。
2. 実装ファイル delta_recovery.py を同じフォルダーへ配置する（ワークスペースのファイル、または Python パッケージとして）。
3. example.py を参考に、表名・列・しきい値を案件に合わせて組み込む。
4. 同梱のテスト（test_delta_recovery.py と conftest.py）を同じフォルダーに置き、pytest で実行する。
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
- 戻す操作は、その間に他のジョブが行った書き込みも取り消す。同じ表へ書くジョブが他にないことを確かめてから使う。下流へ流れたデータ・外部への送信は取り消せない。VACUUM で消えた版には戻せない。シャロークローンは元の表のファイルを参照するので、元の表の VACUUM で読めなくなることがある。ディープクローンはローカルでは使えないため扱わない。
- ローカルの PySpark 4.0.1 + delta-spark 4.0.0（Java 21）で同梱の pytest を実行して確認済み。 Databricks のワークスペース上では未実行（Unity Catalog・サーバーレス・Photon での動作は利用先で確認する）。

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
    "path": "scripts/catalog/databricks-library/delta_recovery.py",
    "commit": null,
    "sha256": "faaa767783655d67bddaf0b1b585f7a3dc8ad5b01056fec61850bff5d6f9d070",
    "modified": false
  },
  "provenance": [
    {
      "file": "delta_recovery.py",
      "path": "scripts/catalog/databricks-library/delta_recovery.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
