# エージェントの前提変更で下流だけを再計画

ID: d18f3f19-26a1-440e-af26-5a0235b2c1f0
Revision: 2
Fingerprint: dcd21ab5fc12392c447d1f23d06128868ce42e4c9c972cf3f4def0d015ffe2a2

## 用途
参照データの版が変わったとき、影響のあるステップだけを失効させ、無関係な結果を再利用します。
- エージェントの前提変更で下流だけを再計画が必要な案件の実装で。
- 参照データの版が変わったとき、影響のあるステップだけを失効させ、無関係な結果を再利用します。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- agentReplanDependencies.ts
- workflowDag.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル agentReplanDependencies.ts、workflowDag.ts を同じフォルダへ配置し、import パスを調整する。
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
- 再利用対象は検証済み成果物だけです。既に確定した外部操作を再実行する場合は別の承認と照合が必要です。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（agentReplanDependencies.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/agentReplanDependencies.ts",
    "commit": null,
    "sha256": "5522c65332d026f11fb10adab05a0c4bb056f08000371c8f8a33b9e48d0a7125",
    "modified": false
  },
  "provenance": [
    {
      "file": "agentReplanDependencies.ts",
      "path": "scripts/catalog/biz-library/agentReplanDependencies.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "workflowDag.ts",
      "path": "scripts/catalog/biz-library/workflowDag.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
