# 売上集計クエリ集（ウィンドウ関数）

ID: ab5f77e8-95e7-4505-92a3-7938375be8bb
Revision: 1
Fingerprint: c904d165aa2eb9590bc41d4ade9a5b0b4f4a7924227d4c0afc5fd8eb3e755358

## 用途
月次売上と前月比・累計・月別上位N・顧客ごとの最新1件・リピーター抽出。
- 売上集計クエリ集（ウィンドウ関数）が必要な案件の立ち上げで。
- 月次売上と前月比・累計・月別上位N・顧客ごとの最新1件・リピーター抽出。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- reporting_queries.sql

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル reporting_queries.sql を配置する。
3. example.sql を参考に組み込む。
4. 前提・注意に書かれた制約と、実環境での動作（ビルド・起動・権限）を確認する。

## 使用例
- example.sql

## 調整できる箇所
- 名前・パス・ポート・バージョンを対象プロジェクトに合わせる。
- ログ・環境変数・認証の方式を既存の設計に合わせる。

## 維持すべき動作
- セキュリティ上の設定（権限の最小化・非 root・HTTPS・入力検証・秘密情報の非埋め込み）を弱めない。

## 制約
- sales テーブルの列名に合わせて修正する。PostgreSQL では substr(sold_at,1,7) を to_char(date,'YYYY-MM') に置き換えると型が扱いやすい。
- SQLite（node:sqlite）でサンプルデータの期待値と一致することを実行して確認済み。

## 導入先での確認
- 対象プロジェクトのビルド・型検査・テストを実行する。
- example.sql の内容を実際に試す。
- 本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/scaffold-library/reporting_queries.sql",
    "commit": null,
    "sha256": "898835213dcf5be629f2b35f1e858e7f7cae12797c8533c8fe87d2a9c60979f4",
    "modified": false
  },
  "provenance": [
    {
      "file": "reporting_queries.sql",
      "path": "scripts/catalog/scaffold-library/reporting_queries.sql",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
