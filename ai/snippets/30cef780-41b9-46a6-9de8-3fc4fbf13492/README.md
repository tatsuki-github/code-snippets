# Stripe Entitlements の全ページ取得と機能権限の差分

ID: 30cef780-41b9-46a6-9de8-3fc4fbf13492
Revision: 1
Fingerprint: 5e5840fb57871e454232ce9cabfce1d6b74e64141a4b21c781a3c362fa45673b

## 用途
顧客の有効な機能キーを全ページから取得し、Stripe 管理分の追加・削除を計算する。空の継続ページや重複 ID は拒否する。
- Stripe Entitlements の全ページ取得と機能権限の差分が必要な案件の実装で。
- 顧客の有効な機能キーを全ページから取得し、Stripe 管理分の追加・削除を計算する。空の継続ページや重複 ID は拒否する。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- stripeEntitlements.ts
- stripeApi.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル stripeEntitlements.ts、stripeApi.ts を同じフォルダへ配置し、import パスを調整する。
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
- Webhook の要約を全件として保存せず、取得完了後に顧客単位で更新する。顧客とテナントの対応、署名済みイベントの受信、更新の直列化は呼び出し側で行う。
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
    "path": "scripts/catalog/biz-library/stripeEntitlements.ts",
    "commit": null,
    "sha256": "4afa7a805723174f66bd63aabe013f6dea1f898a146e6c05099ab9d0cc360342",
    "modified": false
  },
  "provenance": [
    {
      "file": "stripeEntitlements.ts",
      "path": "scripts/catalog/biz-library/stripeEntitlements.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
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
