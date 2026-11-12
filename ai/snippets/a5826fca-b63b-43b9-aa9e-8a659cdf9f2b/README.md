# LINE Webhook の署名検証と再送 Inbox 取り込み

ID: a5826fca-b63b-43b9-aa9e-8a659cdf9f2b
Revision: 3
Fingerprint: ca31a169ac08ca3f545d987427cac1e67dfb3807c70a2847751a198e20d9cc4a

## 用途
生バイト列の署名と destination を検証し、webhookEventId を使って永続ストアで重複排除できる形で受信する。
- LINE Webhook の署名検証と再送 Inbox 取り込みが必要な案件の実装で。
- 生バイト列の署名と destination を検証し、webhookEventId を使って永続ストアで重複排除できる形で受信する。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- lineWebhookInbox.ts
- webhookSignature.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル lineWebhookInbox.ts、webhookSignature.ts を同じフォルダへ配置し、import パスを調整する。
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
- ストアは宛先とイベント ID に一意制約を付けて原子的に保存し、保存成功後に HTTP 成功応答を返す。業務処理、取り消しイベントの反映、本文サイズの制限は利用先で行う。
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
    "path": "scripts/catalog/biz-library/lineWebhookInbox.ts",
    "commit": null,
    "sha256": "c6a767c01375bd477880be0c5769be5ed27cf2075b166faca6f4e183191f286e",
    "modified": false
  },
  "provenance": [
    {
      "file": "lineWebhookInbox.ts",
      "path": "scripts/catalog/biz-library/lineWebhookInbox.ts",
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
