# Webhook 署名検証（Stripe・Slack・LINE・汎用 HMAC）

ID: a9886ff4-fd42-4829-9993-3d7f122fb9e0
Revision: 6
Fingerprint: 2417222feccaf58bbcd8098bab6bc8f7c3cbbb3b4ceaef93b7f7bb86f3a39c6a

## 用途
Stripe / Slack / LINE / 汎用 HMAC の Webhook 署名を生バイト列または元の文字列から検証する。Stripe と Slack はタイムスタンプも検査する。
- Webhook 署名検証（Stripe・Slack・LINE・汎用 HMAC）が必要な案件の実装で。
- Stripe / Slack / LINE / 汎用 HMAC の Webhook 署名を生バイト列または元の文字列から検証する。Stripe と Slack はタイムスタンプも検査する。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- webhookSignature.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル webhookSignature.ts を同じフォルダへ配置し、import パスを調整する。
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
- デコード・パース前の生バイト列を渡す。従来の文字列引数は、UTF-8 で元のバイト列を再現できるときに使う。イベント ID での重複排除も併用する。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（webhookSignature.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/webhookSignature.ts",
    "commit": null,
    "sha256": "dec0230363eb3ce5bb868c06571cee86513cae9a4e7f87c8ff4914b788599796",
    "modified": false
  },
  "provenance": [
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
