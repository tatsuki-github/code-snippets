# Strava API 連携（OAuth・トークンの自動更新・レート制限・ページング・Webhook・ペース/ポリライン変換）

ID: 54e44eca-6f65-4eec-91e5-7a7061900d67
Revision: 1
Fingerprint: 83984bd2ae2dfe11a9a7e9a47db9f6f5fe4d823d179d18250496b52b9ff1e00f

## 用途
fetch だけで動く Strava API v3 クライアント。認可 URL の生成と callback の検証（state・許可スコープの不足の検出）、code → トークンの交換、失効前の自動更新（同時呼び出しでも 1 回・保存に成功してから新しい refresh_token を採用・401 は 1 回だけ更新して再試行）、X-RateLimit ヘッダーの追跡と上限間近の送信の抑止、アクティビティ一覧の全件取得（after / before・per_page 200）、詳細・ストリーム・統計・更新・認可の取り消し、Webhook（購読の登録・GET の検証・イベントの検査）、秒・ペース（分/km）・距離の整形と、地図のポリラインの復号を備える。
- Strava API 連携（OAuth・トークンの自動更新・レート制限・ページング・Webhook・ペース/ポリライン変換）が必要な案件の実装で。
- fetch だけで動く Strava API v3 クライアント。認可 URL の生成と callback の検証（state・許可スコープの不足の検出）、code → トークンの交換、失効前の自動更新（同時呼び出しでも 1 回・保存に成功してから新しい refresh_token を採用・401 は 1 回だけ更新して再試行）、X-RateLimit ヘッダーの追跡と上限間近の送信の抑止、アクティビティ一覧の全件取得（after / before・per_page 200）、詳細・ストリーム・統計・更新・認可の取り消し、Webhook（購読の登録・GET の検証・イベントの検査）、秒・ペース（分/km）・距離の整形と、地図のポリラインの復号を備える。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- stravaClient.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル stravaClient.ts を同じフォルダへ配置し、import パスを調整する。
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
- client_secret と refresh_token はサーバー側だけで保持する（ブラウザやモバイルアプリへ出さない）。refresh_token は更新のたびに変わりうるため、onTokens で必ず保存し直す。Strava の既定のレート制限は 15 分あたり 200・1 日あたり 2000 回（アプリにより異なる）で、制限は 1 プロセス内の追跡のみ。Webhook は署名がなく、重い処理は 2 秒以内に 200 を返した後で行う。Strava の API 利用規約（他ユーザーのデータの表示制限・ブランド表記）は利用先で確認する。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（stravaClient.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/stravaClient.ts",
    "commit": null,
    "sha256": "56d401a4378e678ee83d8cfa76cff702348ffdbffb99a2130705249dde9c57ad",
    "modified": false
  },
  "provenance": [
    {
      "file": "stravaClient.ts",
      "path": "scripts/catalog/pc-library/stravaClient.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
