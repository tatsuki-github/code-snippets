# Stripe API クライアント（Checkout・サブスク状態）

ID: e74016b9-3981-422b-afa3-3ca1f50e9db3
Revision: 1
Fingerprint: 49d8940f730913ad569dbf3b5cd28a9218acb5ed07d20dd94043d96ef864c8ba

## 用途
SDK なしで Stripe を呼ぶ最小クライアント。フォームエンコード・冪等性キー・Checkout 作成・利用可否判定。
- Stripe API クライアント（Checkout・サブスク状態）が必要な案件の実装で。
- SDK なしで Stripe を呼ぶ最小クライアント。フォームエンコード・冪等性キー・Checkout 作成・利用可否判定。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- stripeApi.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル stripeApi.ts を同じフォルダへ配置し、import パスを調整する。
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
- テストモードのキーで実接続を確認してから本番化すること。金額はクライアント入力を信用せず、サーバー側の price ID で指定する。API バージョンは固定を推奨。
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
    "path": "scripts/catalog/biz-library/stripeApi.ts",
    "commit": null,
    "sha256": "f5dc17bec9707e0fe640e30c87a85c47008ec3fe5be1edece31259e7670b5684",
    "modified": false
  },
  "provenance": [
    {
      "file": "stripeApi.ts",
      "path": "scripts/catalog/biz-library/stripeApi.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
