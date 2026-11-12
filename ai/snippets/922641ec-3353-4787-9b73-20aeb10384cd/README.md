# Delta テーブルの保守（小さなファイルの統合 OPTIMIZE・古いファイルの削除 VACUUM を状態から判断）

ID: 922641ec-3353-4787-9b73-20aeb10384cd
Revision: 1
Fingerprint: b4f839bae74fea074edd0ed3305c9cf4b5c40b8152748b2efdf3c1ac913cd936

## 用途
表のファイル数と大きさから OPTIMIZE が必要かを判断し、OPTIMIZE と VACUUM を実行する。保持期間は 7 日未満にできない。複数の表を順に処理し、失敗した表を集めて返す。
- Databricks の案件で、Delta テーブルの保守が必要なとき。
- 表のファイル数と大きさから OPTIMIZE が必要かを判断し、OPTIMIZE と VACUUM を実行する。保持期間は 7 日未満にできない。複数の表を順に処理し、失敗した表を集めて返す。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- Databricks の標準機能（予測最適化・宣言型パイプラインの自動管理など）で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- re: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- dataclasses: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- Databricks Runtime 13.3 LTS 以上、またはローカルの PySpark 3.5 以上 + delta-spark（Java 17 以上）。

## 配置する実装
- delta_maintenance.py

## 導入手順
1. 対象の案件の構成（カタログ・スキーマ・層・Databricks Runtime の版）と既存の規約を確認する。
2. 実装ファイル delta_maintenance.py を同じフォルダーへ配置する（ワークスペースのファイル、または Python パッケージとして）。
3. example.py を参考に、表名・列・しきい値を案件に合わせて組み込む。
4. 同梱のテスト（test_delta_maintenance.py と conftest.py）を同じフォルダーに置き、pytest で実行する。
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
- Unity Catalog のマネージドテーブルで予測最適化が有効なら不要。リキッドクラスタリングの表には ZORDER を指定しない。VACUUM の後は、保持期間より前の版へのタイムトラベルと RESTORE ができなくなる。
- ローカルの PySpark 4.0.1 + delta-spark 4.0.0（Java 21）で同梱の pytest を実行して確認済み。 OPTIMIZE でファイルが統合され、データと前の版が読めることを確認した。Databricks のワークスペース上では未実行（Unity Catalog・サーバーレス・Photon での動作は利用先で確認する）。

## 導入先での確認
- 同梱のテストをローカルの PySpark + delta-spark で実行する（pip install pyspark delta-spark pytest）。
- example.py の内容を、開発環境の Databricks で実際のデータの一部を使って試す。
- 同じ日付・同じ入力で 2 回実行し、件数と内容が変わらないことを確認する。
- 権限のない利用者・空の入力・不正なデータでの挙動を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Python 3.13.18; pytest; PySpark 4.0.1; delta-spark 4.0.0（ローカル。Databricks 上では未実行）; 同梱テストを実装と同じフォルダーへ展開して実行（3 passed）; npm run catalog:test-databricks

## 出典
{
  "source": {
    "path": "scripts/catalog/databricks-library/delta_maintenance.py",
    "commit": null,
    "sha256": "df0e3749869494ee828a9ad77e3d5eb417eb9702593b14c451837d778de81937",
    "modified": false
  },
  "provenance": [
    {
      "file": "delta_maintenance.py",
      "path": "scripts/catalog/databricks-library/delta_maintenance.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
