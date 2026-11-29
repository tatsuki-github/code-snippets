# Grok Bot推論フックの署名検証と重複検出

ID: 76d97163-6b21-4c82-8529-4e2f45c25ffc
Revision: 2
Fingerprint: 744c2d441f1628cd7e6e9a3750c847e25a8e5dd9069c47f4de76204dcb85871f

## 用途
署名済みの生ボディを照合し、テナントとリクエストIDで再配信を判定します。
- Grok Bot推論フックの署名検証と重複検出が必要な案件の実装で。
- 署名済みの生ボディを照合し、テナントとリクエストIDで再配信を判定します。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- grokHookSignedIntake.ts
- svixWebhook.ts
- webhookSignature.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル grokHookSignedIntake.ts、svixWebhook.ts、webhookSignature.ts を同じフォルダへ配置し、import パスを調整する。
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
- claimは原子的な登録に接続します。拒否や許可の返却側は、正当な再配信に対し保存済みの判定を取得してください。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（grokHookSignedIntake.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/grokHookSignedIntake.ts",
    "commit": null,
    "sha256": "b6a35e300f317b54de7d4ed8f655d2ae26992cdb6c5253f75d465bc3a31f21ca",
    "modified": false
  },
  "provenance": [
    {
      "file": "grokHookSignedIntake.ts",
      "path": "scripts/catalog/biz-library/grokHookSignedIntake.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "svixWebhook.ts",
      "path": "scripts/catalog/biz-library/svixWebhook.ts",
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
