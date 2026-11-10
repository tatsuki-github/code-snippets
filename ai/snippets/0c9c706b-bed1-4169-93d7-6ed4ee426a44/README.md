# Telegram Bot Webhook のシークレット検証とテキスト受付

ID: 0c9c706b-bed1-4169-93d7-6ed4ee426a44
Revision: 2
Fingerprint: 3a5acc992ee67a6db550c2e82fc0ef97e77cfa71e81151656373d8dcb1fa2e5f

## 用途
Telegram BotのWebhookから、認証済みテキストと重複排除用のupdate_idを取り出します。
- Telegram Bot Webhook のシークレット検証とテキスト受付が必要な案件の実装で。
- Telegram BotのWebhookから、認証済みテキストと重複排除用のupdate_idを取り出します。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- crypto: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 20 以上。

## 配置する実装
- telegramTextWebhook.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル telegramTextWebhook.ts を同じフォルダへ配置し、import パスを調整する。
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
- setWebhook の secret_token を設定します。チャットや送信者の利用権限、update_id の永続的な重複排除は処理側で行います。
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
    "path": "scripts/catalog/biz-library/telegramTextWebhook.ts",
    "commit": null,
    "sha256": "4eeff980de7491562e0cd9f9702cf8d70fc1e4c070604484ae16a6f164f45915",
    "modified": false
  },
  "provenance": [
    {
      "file": "telegramTextWebhook.ts",
      "path": "scripts/catalog/biz-library/telegramTextWebhook.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
