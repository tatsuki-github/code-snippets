# 通知・メール文面のテンプレート（{{name}} の差し込み・入れ子の値・既定値・未指定の変数の検出・HTML のエスケープ・言語の選択と複数形）

ID: aa8489b8-a8ec-4b1e-a4a7-d306f2520916
Revision: 2
Fingerprint: 6e957b2736ad35a6e26a8995ad6913637513ee4a17f1922bf377b2115153cc8e

## 用途
{{user.name}} のような入れ子の値、{{name|お客様}} の既定値で文面を作る。未指定の変数は例外（または空文字）にし、使う変数の一覧と足りない変数を事前に検出する。HTML メールでは差し込む値だけをエスケープし、プロトタイプの値は読まない。言語は ja-JP → ja → 既定の言語の順で選び、_one / _other の複数形を数で選ぶ。
- 通知・メール文面のテンプレート（{{name}} の差し込み・入れ子の値・既定値・未指定の変数の検出・HTML のエスケープ・言語の選択と複数形）が必要な案件の実装で。
- {{user.name}} のような入れ子の値、{{name|お客様}} の既定値で文面を作る。未指定の変数は例外（または空文字）にし、使う変数の一覧と足りない変数を事前に検出する。HTML メールでは差し込む値だけをエスケープし、プロトタイプの値は読まない。言語は ja-JP → ja → 既定の言語の順で選び、_one / _other の複数形を数で選ぶ。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- messageTemplate.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル messageTemplate.ts を同じフォルダへ配置し、import パスを調整する。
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
- 条件分岐・繰り返し・書式（日付や金額の整形）は含まない（必要なら本格的なテンプレートエンジンや ICU MessageFormat を使う）。複数形は one / other のみ（ロシア語などの区分は非対応）。メールの送信・件名の組み立て・配信停止リンクは別の部品。差し込む値の信頼できない HTML は html:true でエスケープされる前提。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（messageTemplate.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/messageTemplate.ts",
    "commit": null,
    "sha256": "1b0ccbd08de7a31f0492a69a80b1a6f748d85737726687c788b103646ebd51ad",
    "modified": false
  },
  "provenance": [
    {
      "file": "messageTemplate.ts",
      "path": "scripts/catalog/biz-library/messageTemplate.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
