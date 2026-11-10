# Salesforce Bulk API 2.0 の外部 ID 一括 upsert

ID: 85ed82cc-e94b-4d06-a616-524f51e5d6c5
Revision: 2
Fingerprint: 82a2b9bae48d682a9f9fa5bd2fc7258a357e9b17b1c82d27951d99e393b92eb4

## 用途
外部 ID の空・重複を検査し、CSV を生成して Bulk API 2.0 の job 作成・アップロード・UploadComplete を行う。途中失敗では取得済みの job ID を返せる。
- Salesforce Bulk API 2.0 の外部 ID 一括 upsertが必要な案件の実装で。
- 外部 ID の空・重複を検査し、CSV を生成して Bulk API 2.0 の job 作成・アップロード・UploadComplete を行う。途中失敗では取得済みの job ID を返せる。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- salesforceBulkUpsert.ts
- csv.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル salesforceBulkUpsert.ts、csv.ts を同じフォルダへ配置し、import パスを調整する。
3. example.ts を参考に呼び出しを組み込む。
4. 前提・注意に書かれた制約（保存先・上限・外部サービス設定）を満たす。

## 使用例
- example.ts

## 調整できる箇所
- 配置先・import パス・エラー型を対象プロジェクトの規約に合わせる。
- ログ出力・環境変数の取得方法を対象環境に合わせる。

## 維持すべき動作
- セキュリティ上の検証（署名・有効期限・許可リスト・エスケープ）を弱めない。
- 入力が不正な場合は黙って成功させず、例外または明示的な失敗を返す。

## 制約
- サーバー設定の My Domain と OAuth トークンを使う。CSV は直接 API 送信用。空値・#N/A の扱いと外部 ID 設定を事前に確認する。行別結果の取得、ジョブの再開、承認は利用先で行う。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/salesforceBulkUpsert.ts",
    "commit": null,
    "sha256": "a58a446d11d1a8aadec47b42a45167920ef11c5fee08e7ff61d00d523a7e338b",
    "modified": false
  },
  "provenance": [
    {
      "file": "salesforceBulkUpsert.ts",
      "path": "scripts/catalog/biz-library/salesforceBulkUpsert.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "csv.ts",
      "path": "scripts/catalog/biz-library/csv.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
