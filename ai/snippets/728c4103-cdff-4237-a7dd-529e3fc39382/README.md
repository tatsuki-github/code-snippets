# 変更データフィード（CDF）による増分処理（変わった行だけの伝播・集計の差分更新・処理済みの版の管理）

ID: 728c4103-cdff-4237-a7dd-529e3fc39382
Revision: 1
Fingerprint: 8da6993a8c9b5f6564a71766db295cca329852ee5679608a561d01bf07df9a58

## 用途
上流の Delta テーブルで変わった行だけを読み、下流へ反映する。処理済みの版を管理表に持ち、期間内の変更をキーごとの最終状態にまとめて MERGE し、集計表は変更分の足し引きだけで更新する。同じ版の範囲を二重に足さないよう冪等にし、変更データが残っていない場合は検出して全件の作り直しへ切り替えられる。
- Databricks の案件で、変更データフィードが必要なとき。
- 上流の Delta テーブルで変わった行だけを読み、下流へ反映する。処理済みの版を管理表に持ち、期間内の変更をキーごとの最終状態にまとめて MERGE し、集計表は変更分の足し引きだけで更新する。同じ版の範囲を二重に足さないよう冪等にし、変更データが残っていない場合は検出して全件の作り直しへ切り替えられる。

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
- cdf_incremental.py

## 導入手順
1. 対象の案件の構成（カタログ・スキーマ・層・Databricks Runtime の版）と既存の規約を確認する。
2. 実装ファイル cdf_incremental.py を同じフォルダーへ配置する（ワークスペースのファイル、または Python パッケージとして）。
3. example.py を参考に、表名・列・しきい値を案件に合わせて組み込む。
4. 同梱のテスト（test_cdf_incremental.py と conftest.py）を同じフォルダーに置き、pytest で実行する。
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
- 足し引きで更新できるのは合計と件数だけ（平均は合計 ÷ 件数で求める。最大・最小・重複を除いた件数は更新できない）。変更データは VACUUM の保持期間を過ぎると読めなくなるので、止めていた期間が長いと全件の作り直しが必要になる。上流の表でフィードを有効にする必要がある（有効にした後の版から読める）。
- ローカルの PySpark 4.0.1 + delta-spark 4.0.0（Java 21）で同梱の pytest を実行して確認済み。 差分だけの集計が全件の計算と一致すること・二重に反映されないこと・変更データの欠落の検出を確認した。Databricks のワークスペース上では未実行（Unity Catalog・サーバーレス・Photon での動作は利用先で確認する）。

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
    "path": "scripts/catalog/databricks-library/cdf_incremental.py",
    "commit": null,
    "sha256": "145b255a1a65e36f6c9729e96b4de5651ee6fb03e3b8ff26c0f954a2b7a17a2e",
    "modified": false
  },
  "provenance": [
    {
      "file": "cdf_incremental.py",
      "path": "scripts/catalog/databricks-library/cdf_incremental.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
