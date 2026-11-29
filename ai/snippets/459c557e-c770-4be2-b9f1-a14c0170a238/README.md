# Garmin Connect API 連携（OAuth 2.0 + PKCE・トークン自動更新・24時間ごとの取得・バックフィル・Webhook・睡眠/歩数/アクティビティの要約）

ID: 459c557e-c770-4be2-b9f1-a14c0170a238
Revision: 1
Fingerprint: 14c8ceef907c0a10ea1f17ca14f392d2f798127fa3a670b84c2bb8059f3c8e23

## 用途
fetch だけで動く Garmin Connect Developer Program（Health / Activity API）のクライアント。PKCE（S256）の生成と認可 URL・callback の検証、code → トークンの交換、失効前の自動更新（同時でも 1 回・保存に成功してから採用・401 は 1 回だけ再試行）、429 の Retry-After に従う再試行、期間を 24 時間ずつに分けた取得（dailies・sleeps・activities など）、90 日ずつのバックフィル依頼、Webhook（push の展開・ping の callbackURL は Garmin の HTTPS ホスト以外を拒否）、日次・睡眠・アクティビティの要約（欠けた項目は出さない）を備える。
- Garmin Connect API 連携（OAuth 2.0 + PKCE・トークン自動更新・24時間ごとの取得・バックフィル・Webhook・睡眠/歩数/アクティビティの要約）が必要な案件の実装で。
- fetch だけで動く Garmin Connect Developer Program（Health / Activity API）のクライアント。PKCE（S256）の生成と認可 URL・callback の検証、code → トークンの交換、失効前の自動更新（同時でも 1 回・保存に成功してから採用・401 は 1 回だけ再試行）、429 の Retry-After に従う再試行、期間を 24 時間ずつに分けた取得（dailies・sleeps・activities など）、90 日ずつのバックフィル依頼、Webhook（push の展開・ping の callbackURL は Garmin の HTTPS ホスト以外を拒否）、日次・睡眠・アクティビティの要約（欠けた項目は出さない）を備える。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- garminClient.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル garminClient.ts を同じフォルダへ配置し、import パスを調整する。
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
- Garmin Connect Developer Program への申請・承認が必要（個人の利用は原則不可）。エンドポイント・項目名・認可 URL は承認後の公式ドキュメントで必ず照合する（URL は設定で差し替え可能）。client_secret・トークンはサーバー側だけで保持し、refresh_token は更新のたびに onTokens で保存し直す。Webhook は署名がなく、HTTPS と推測できない URL・userId の照合で守り、すぐ 200 を返してから処理する。非公式の Garmin Connect（パスワードでのログイン）は規約上の問題があり、この部品の対象外。実際の Garmin への接続は未検証。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（garminClient.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/garminClient.ts",
    "commit": null,
    "sha256": "c38117eae74e3a77ac0756b7e8aaf485e50e4a82c26f98e561cc7a447eae7884",
    "modified": false
  },
  "provenance": [
    {
      "file": "garminClient.ts",
      "path": "scripts/catalog/pc-library/garminClient.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
