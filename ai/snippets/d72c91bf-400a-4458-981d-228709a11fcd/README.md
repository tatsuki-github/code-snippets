# Strava 連携の MCP サーバー（Claude からアクティビティ・週ごとの集計・時系列データを読む。初回の認可とトークンの保存つき）

ID: d72c91bf-400a-4458-981d-228709a11fcd
Revision: 4
Fingerprint: 65a44e489d3bd18c7abfb145a302186d5b32fd9b549f5e51d70d9a74007a673c

## 用途
stravaClient と最小の MCP サーバー（stdio）をつなぐ部品。ツール: プロフィール・直近のアクティビティ（距離・ペース・獲得標高・心拍の要約）・詳細・時系列データ（間引き）・週ごとの集計・通算の統計。既定は読み取り専用で、名前や説明の更新は allowWrite を指定したときだけ登録する。件数・期間・点数に上限があり、アクセストークンや client_secret は結果に含めない。初回は 127.0.0.1 の一時サーバーでブラウザの認可を受け、トークンを 0600 のファイルへ保存し、失効前に自動更新して保存し直す。
- Strava 連携の MCP サーバー（Claude からアクティビティ・週ごとの集計・時系列データを読む。初回の認可とトークンの保存つき）が必要な案件の実装で。
- stravaClient と最小の MCP サーバー（stdio）をつなぐ部品。ツール: プロフィール・直近のアクティビティ（距離・ペース・獲得標高・心拍の要約）・詳細・時系列データ（間引き）・週ごとの集計・通算の統計。既定は読み取り専用で、名前や説明の更新は allowWrite を指定したときだけ登録する。件数・期間・点数に上限があり、アクセストークンや client_secret は結果に含めない。初回は 127.0.0.1 の一時サーバーでブラウザの認可を受け、トークンを 0600 のファイルへ保存し、失効前に自動更新して保存し直す。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible

- Node.js 20 以上。

## 配置する実装
- stravaMcp.ts
- stravaClient.ts
- mcpServerTemplate.ts
- structuredOutput.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル stravaMcp.ts、stravaClient.ts、mcpServerTemplate.ts、structuredOutput.ts を同じフォルダへ配置し、import パスを調整する。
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
- client_secret・トークンはローカルの PC 内だけで扱い、リポジトリへ入れない（トークンのファイルは 0600）。Strava アプリの Authorization Callback Domain を 127.0.0.1（または localhost）にする。更新系ツール（allowWrite）は activity:write スコープが必要で、モデルが勝手に書き換えるため、必要なときだけ有効にする。Strava の API 利用規約は、他人のデータを返さない（自分のデータのみ）運用で確認する。実際の Strava・MCP クライアントとの接続は未検証。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（stravaMcp.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/stravaMcp.ts",
    "commit": null,
    "sha256": "c9aae1774736cb2b3286e9b4b251b3d9857afca646d936dae62819c1703fa4f8",
    "modified": false
  },
  "provenance": [
    {
      "file": "stravaMcp.ts",
      "path": "scripts/catalog/pc-library/stravaMcp.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "stravaClient.ts",
      "path": "scripts/catalog/pc-library/stravaClient.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "mcpServerTemplate.ts",
      "path": "scripts/catalog/biz-library/mcpServerTemplate.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "structuredOutput.ts",
      "path": "scripts/catalog/biz-library/structuredOutput.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
