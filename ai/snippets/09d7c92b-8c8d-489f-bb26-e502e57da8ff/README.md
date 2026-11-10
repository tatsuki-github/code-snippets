# Twilio SMS ステータスコールバックの検証と状態更新判定

ID: 09d7c92b-8c8d-489f-bb26-e502e57da8ff
Revision: 1
Fingerprint: 9a175ae8b4f80518ab8f1a62ae6354b04f52eb18223d241b01556dac4e83422c

## 用途
設定済みの公開 URL とフォームから署名を検証し、同じ SID の途中状態の逆戻りや終端状態の競合を判定する。
- Twilio SMS ステータスコールバックの検証と状態更新判定が必要な案件の実装で。
- 設定済みの公開 URL とフォームから署名を検証し、同じ SID の途中状態の逆戻りや終端状態の競合を判定する。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- twilioSmsStatus.ts
- twilioSms.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル twilioSmsStatus.ts、twilioSms.ts を同じフォルダへ配置し、import パスを調整する。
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
- 送信 SMS のフォームのみ。重複するフォーム項目名は拒否する。SID ごとの状態更新を原子的に保存し、終端競合は Twilio API で照合する。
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
    "path": "scripts/catalog/biz-library/twilioSmsStatus.ts",
    "commit": null,
    "sha256": "00ac49a892c1bc25f388a825cf61856f39ffb267dcf5cb25a9c0c2c9de72610f",
    "modified": false
  },
  "provenance": [
    {
      "file": "twilioSmsStatus.ts",
      "path": "scripts/catalog/biz-library/twilioSmsStatus.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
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
