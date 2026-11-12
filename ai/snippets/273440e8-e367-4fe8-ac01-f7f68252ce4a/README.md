# Shopify Bulk Operation の商品とバリエーション復元

ID: 273440e8-e367-4fe8-ac01-f7f68252ce4a
Revision: 2
Fingerprint: 9dafcb6860e9c851ff4ebf90bfbc163e921fdc6d85f7bfa7d2938816aede340f

## 用途
ShopifyのBulk Operation出力を読み、商品ごとにバリエーションをまとめて取り込みます。
- Shopify Bulk Operation の商品とバリエーション復元が必要な案件の実装で。
- ShopifyのBulk Operation出力を読み、商品ごとにバリエーションをまとめて取り込みます。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- shopifyBulkCatalog.ts
- ndjsonStream.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル shopifyBulkCatalog.ts、ndjsonStream.ts を同じフォルダへ配置し、import パスを調整する。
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
- 完了済み操作のJSONLを対象にします。products直下にvariantsを持つクエリをgroupObjects=trueで実行してください。途中失敗時は取り込み先でステージングからやり直します。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/shopifyBulkCatalog.ts",
    "commit": null,
    "sha256": "d86fd50b0cf0d2ae93ad673e56b4f01055e3b798f816a795ed4bf739f120bbd8",
    "modified": false
  },
  "provenance": [
    {
      "file": "shopifyBulkCatalog.ts",
      "path": "scripts/catalog/biz-library/shopifyBulkCatalog.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "ndjsonStream.ts",
      "path": "scripts/catalog/biz-library/ndjsonStream.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
