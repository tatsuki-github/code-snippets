# 請求・サブスクリプションのスキーマ（SQL）

ID: 0f8c1fb3-8600-4d0e-9c8c-dbccf2e6f0cd
Revision: 2
Fingerprint: 09105543b0fc32f152334d6ecb4f57dfab58852b6b2f080b55633728f64c1ad7

## 用途
顧客・プラン・サブスク・請求書・明細・決済イベント。有効サブスクは顧客あたり 1 つ、決済 Webhook の冪等処理、税率別集計ビュー。
- 請求・サブスクリプションのスキーマ（SQL）が必要な案件の立ち上げで。
- 顧客・プラン・サブスク・請求書・明細・決済イベント。有効サブスクは顧客あたり 1 つ、決済 Webhook の冪等処理、税率別集計ビュー。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- billing_schema.sql

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル billing_schema.sql を配置する。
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
- 金額は最小通貨単位の整数。税額の端数処理方法（切り捨て等）は取引条件に合わせる。PostgreSQL へは移植メモ参照。
- SQLite（node:sqlite）で制約・一意性・冪等挿入・集計を実行して確認済み。ダミー案件（請求書管理）の本体スキーマとして通し検証済み。PostgreSQL では未実行。

## 導入先での確認
- 対象プロジェクトのビルド・型検査・テストを実行する。
- example.sql の内容を実際に試す。
- 本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/scaffold-library/billing_schema.sql",
    "commit": null,
    "sha256": "72afb6c56e864b2e20ca8f909780ea176eca8c0b4a6c831d0b8ea36ea7980dc8",
    "modified": false
  },
  "provenance": [
    {
      "file": "billing_schema.sql",
      "path": "scripts/catalog/scaffold-library/billing_schema.sql",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
