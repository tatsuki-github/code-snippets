# 汎用 HTTP クライアント（再試行・指数バックオフ・Retry-After・タイムアウト・レート制限・サーキットブレーカー・ページング・GraphQL・冪等キー）

ID: 08433add-099f-4adf-b52a-29c201b06e98
Revision: 2
Fingerprint: 73465caa25ee6fdc3bade2b346adc3a99e50b2bbdf6a3c61a948d1f5dccc03b4

## 用途
fetch だけで動く API クライアント。冪等なメソッドは 408 / 425 / 429 / 5xx と通信エラーを指数バックオフ + フルジッターで再試行し、Retry-After（秒・日付）に従う。POST は冪等キー（Idempotency-Key・再試行でも同じ値）を付けたときだけ再試行する。1 回ごとのタイムアウト（本文の読み込み中も）、トークンバケットのレート制限、サーキットブレーカー（開く・半開き・閉じる）、応答の大きさの上限、baseUrl と別のオリジンへの送信の拒否、page / offset / cursor / Link ヘッダーのページング（無限ループの検出）、GraphQL（errors を例外に）を備える。
- 汎用 HTTP クライアント（再試行・指数バックオフ・Retry-After・タイムアウト・レート制限・サーキットブレーカー・ページング・GraphQL・冪等キー）が必要な案件の実装で。
- fetch だけで動く API クライアント。冪等なメソッドは 408 / 425 / 429 / 5xx と通信エラーを指数バックオフ + フルジッターで再試行し、Retry-After（秒・日付）に従う。POST は冪等キー（Idempotency-Key・再試行でも同じ値）を付けたときだけ再試行する。1 回ごとのタイムアウト（本文の読み込み中も）、トークンバケットのレート制限、サーキットブレーカー（開く・半開き・閉じる）、応答の大きさの上限、baseUrl と別のオリジンへの送信の拒否、page / offset / cursor / Link ヘッダーのページング（無限ループの検出）、GraphQL（errors を例外に）を備える。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible
- http: 対応バージョン未確認 (builtin) 標準ライブラリ。
- net: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- httpClient.ts
- mockServer.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル httpClient.ts、mockServer.ts を同じフォルダへ配置し、import パスを調整する。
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
- POST・PATCH は既定では再試行しない（二重に実行されるため）。サーバーが冪等キーに対応していることを確かめてから idempotencyKey を使う。レート制限・サーキットブレーカーは 1 プロセス内の状態で、複数台では共有されない。リダイレクト時の Authorization は fetch の仕様（別オリジンでは外れる）に従う。実在の外部サービスへの接続は未検証（ローカルの HTTP サーバーで検証）。Node.js 20 以上 / Deno / Bun / Cloudflare Workers。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（httpClient.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/httpClient.ts",
    "commit": null,
    "sha256": "8c74f7657ecc2555f12e5c95b0d2c7303ea5909887ff7c8a791877a0ac0ce5ee",
    "modified": false
  },
  "provenance": [
    {
      "file": "httpClient.ts",
      "path": "scripts/catalog/pc-library/httpClient.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "mockServer.ts",
      "path": "scripts/catalog/pc-library/mockServer.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
