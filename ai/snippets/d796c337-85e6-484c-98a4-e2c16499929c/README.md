# GitHub PR Webhook の署名検証とレビュー受付フィルター

ID: d796c337-85e6-484c-98a4-e2c16499929c
Revision: 3
Fingerprint: 076a04f655640fae9c4d6e0365d4f5cd4141e697f7213d4a601568e2ef480b5e

## 用途
署名、リポジトリ、対象ブランチを確認し、同一リポジトリの非ドラフト PR からレビュー対象の SHA と配送 ID を取り出す。
- GitHub PR Webhook の署名検証とレビュー受付フィルターが必要な案件の実装で。
- 署名、リポジトリ、対象ブランチを確認し、同一リポジトリの非ドラフト PR からレビュー対象の SHA と配送 ID を取り出す。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- githubPrWebhook.ts
- webhookSignature.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル githubPrWebhook.ts、webhookSignature.ts を同じフォルダへ配置し、import パスを調整する。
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
- JSON の HTTPS 配送が対象。HTTP 側でサイズを制限し、配送 ID で重複を排除する。受信結果はコード実行やマージの承認を表さない。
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
    "path": "scripts/catalog/biz-library/githubPrWebhook.ts",
    "commit": null,
    "sha256": "537d19988897632c995ef6095347dd3ef607e0ec26fc8fc97319f921bb74550f",
    "modified": false
  },
  "provenance": [
    {
      "file": "githubPrWebhook.ts",
      "path": "scripts/catalog/biz-library/githubPrWebhook.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "webhookSignature.ts",
      "path": "scripts/catalog/biz-library/webhookSignature.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
