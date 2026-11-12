# Shopify 注文作成 Webhook の署名検証と配送 ID 抽出

ID: d5efd266-655a-4dfa-a385-2652b90cf35a
Revision: 3
Fingerprint: 585de1811c733d370f1d6e15403274d615362bd7e56d7264b42b97c9c39c2800

## 用途
orders/create の署名、ショップ、トピックを確認し、注文 GID と Webhook ID を返す。Event ID は別の相関キーとして保持する。
- Shopify 注文作成 Webhook の署名検証と配送 ID 抽出が必要な案件の実装で。
- orders/create の署名、ショップ、トピックを確認し、注文 GID と Webhook ID を返す。Event ID は別の相関キーとして保持する。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- shopifyOrderWebhook.ts
- webhookSignature.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル shopifyOrderWebhook.ts、webhookSignature.ts を同じフォルダへ配置し、import パスを調整する。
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
- HTTPS 配送のみ。ショップに紐づいたサーバー設定を使い、配送 ID を永続ストアで一意化する。注文の取り消し、再照合、Webhook 登録は利用先で行う。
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
    "path": "scripts/catalog/biz-library/shopifyOrderWebhook.ts",
    "commit": null,
    "sha256": "721d13e098c89831e94884b91ce7c513aaab886576f68518fe9e2950acca9bd4",
    "modified": false
  },
  "provenance": [
    {
      "file": "shopifyOrderWebhook.ts",
      "path": "scripts/catalog/biz-library/shopifyOrderWebhook.ts",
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
