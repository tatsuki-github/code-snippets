# Twilio SMS 送信（E.164 変換・分割数見積もり・署名検証）

ID: 893c702a-b877-4905-944b-919165f8cf9e
Revision: 2
Fingerprint: c930e314115f41335fe6fe6333f31bfc16bcc9ce97c2e5b334ef06ce2791263e

## 用途
日本の電話番号の E.164 化、日本語(UCS-2)の分割数見積もり、上限つき SMS 送信、ステータスコールバックの署名検証。
- Twilio SMS 送信（E.164 変換・分割数見積もり・署名検証）が必要な案件の実装で。
- 日本の電話番号の E.164 化、日本語(UCS-2)の分割数見積もり、上限つき SMS 送信、ステータスコールバックの署名検証。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- twilioSms.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル twilioSms.ts を同じフォルダへ配置し、import パスを調整する。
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
- 費用は分割数に比例する。maxSegments の既定は 3。送信元（番号／Messaging Service）の審査・日本の規制は利用先で確認する。実接続は未検証。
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
    "path": "scripts/catalog/biz-library/twilioSms.ts",
    "commit": null,
    "sha256": "25129fb4d83286a1862ab141ccccf658412c30074aa320b088ad1a591ea958a1",
    "modified": false
  },
  "provenance": [
    {
      "file": "twilioSms.ts",
      "path": "scripts/catalog/biz-library/twilioSms.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
