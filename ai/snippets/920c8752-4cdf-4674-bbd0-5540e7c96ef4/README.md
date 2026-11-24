# Claude の Message Batches の前後処理（依頼の分割・custom_id・結果の突き合わせ・再試行）

ID: 920c8752-4cdf-4674-bbd0-5540e7c96ef4
Revision: 1
Fingerprint: e97772dd156eccfa464fbdd9eaaa65a330a115b9caedde30f097cd09a5cdef22

## 用途
項目から custom_id 付きの依頼を作り（形式と重複の検査・使えない ID の置き換え・10 万件 / 256 MB での分割・バッチで使えない指定の検出）、順不同の結果を元の項目へ戻して種類ごとに分け、使用量を合計し、再試行する項目と直す必要がある項目を分ける。
- Claude の Message Batches の前後処理（依頼の分割・custom_id・結果の突き合わせ・再試行）が必要な案件の実装で。
- 項目から custom_id 付きの依頼を作り（形式と重複の検査・使えない ID の置き換え・10 万件 / 256 MB での分割・バッチで使えない指定の検出）、順不同の結果を元の項目へ戻して種類ごとに分け、使用量を合計し、再試行する項目と直す必要がある項目を分ける。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- messageBatches.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル messageBatches.ts を同じフォルダへ配置し、import パスを調整する。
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
- API の呼び出し（create / retrieve / results）は @anthropic-ai/sdk で行う。上限・使えない指定は 2026-11 時点のドキュメントによる。結果は作成から 29 日で取得できなくなる。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（messageBatches.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/messageBatches.ts",
    "commit": null,
    "sha256": "12c43688cc99f9b7f82243d171ee35170b2d6d9dff5da5697e8ed2e0ebde75ff",
    "modified": false
  },
  "provenance": [
    {
      "file": "messageBatches.ts",
      "path": "scripts/catalog/biz-library/messageBatches.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
