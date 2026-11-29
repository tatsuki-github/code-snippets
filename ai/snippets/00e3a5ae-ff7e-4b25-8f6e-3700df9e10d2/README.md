# W3C Trace Context の traceparent 検証と子スパン伝搬

ID: 00e3a5ae-ff7e-4b25-8f6e-3700df9e10d2
Revision: 2
Fingerprint: 9cb49a29cb856d3af4337dcc0681b5d932c0bf1b0f31b37a8b9e3b748a0449a1

## 用途
version 00 の traceparent を検証し、信頼済みの親を引き継ぐか、別のトレースとして開始する。送出する予約ビットはゼロにする。
- W3C Trace Context の traceparent 検証と子スパン伝搬が必要な案件の実装で。
- version 00 の traceparent を検証し、信頼済みの親を引き継ぐか、別のトレースとして開始する。送出する予約ビットはゼロにする。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- traceContext.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル traceContext.ts を同じフォルダへ配置し、import パスを調整する。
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
- 信頼境界はサーバー設定で指定する。version 00 のヘッダー処理のみ。tracestate・baggage・スパンの記録やエクスポートは対象外。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（traceContext.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/traceContext.ts",
    "commit": null,
    "sha256": "218296500c7dd978bfc929a237afa4e5c28ab9ab6976d778767ed6d1d4111e8c",
    "modified": false
  },
  "provenance": [
    {
      "file": "traceContext.ts",
      "path": "scripts/catalog/biz-library/traceContext.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
