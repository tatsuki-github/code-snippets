# API エラー応答の統一（RFC 9457 Problem Details）

ID: f22c84ff-75b2-48ce-8270-58acc9253c30
Revision: 1
Fingerprint: e6f489b65464bc5d6bb53c7cdf144abfb8d45f0f2172b708ca4d6dd36a7ae808

## 用途
エラー応答を application/problem+json の type / title / status / detail / errors にそろえる。想定外の例外は中身を隠して 500 と traceId だけを返し、429 / 503 には Retry-After を付ける。クライアント側の読み取りも含む。
- API エラー応答の統一（RFC 9457 Problem Details）が必要な案件の実装で。
- エラー応答を application/problem+json の type / title / status / detail / errors にそろえる。想定外の例外は中身を隠して 500 と traceId だけを返し、429 / 503 には Retry-After を付ける。クライアント側の読み取りも含む。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- problemDetails.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル problemDetails.ts を同じフォルダへ配置し、import パスを調整する。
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
- 利用者へ見せてよい例外には expose: true と 4xx の status を持たせる約束に従う。detail に個人情報や内部情報を入れない。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（problemDetails.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/problemDetails.ts",
    "commit": null,
    "sha256": "a54fcfc243988cb79d0ed926068f8641368ba8acd19c738f12ca281514b38c73",
    "modified": false
  },
  "provenance": [
    {
      "file": "problemDetails.ts",
      "path": "scripts/catalog/biz-library/problemDetails.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
