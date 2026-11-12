# Microsoft Teams Workflows の申請通知カード

ID: 0541b824-2776-4775-a582-d812c5340bfa
Revision: 1
Fingerprint: 756d80b7ab1d1e12a1d295ce3bf679703992c4138e0c40f2cbfe08d294dc0ada

## 用途
申請の概要を Adaptive Card にし、HTTPS の Workflows URL へ送る。利用者の文面はプレーンテキストとして表示し、詳細リンクを指定オリジンに制限する。
- Microsoft Teams Workflows の申請通知カードが必要な案件の実装で。
- 申請の概要を Adaptive Card にし、HTTPS の Workflows URL へ送る。利用者の文面はプレーンテキストとして表示し、詳細リンクを指定オリジンに制限する。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- teamsWorkflowCard.ts
- safeUrl.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル teamsWorkflowCard.ts、safeUrl.ts を同じフォルダへ配置し、import パスを調整する。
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
- Anyone 認証の Teams Workflows トリガーが対象。Webhook URL はサーバーの秘密設定から読み込む。送信成功はトリガーの受理を表す。ワークフロー実行結果とチャネル表示は運用環境で確認する。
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
    "path": "scripts/catalog/biz-library/teamsWorkflowCard.ts",
    "commit": null,
    "sha256": "d7b6ae7c3188b7ceb7c8a304ae45d66479d4e4d696e73d71be41955e6b8d0df4",
    "modified": false
  },
  "provenance": [
    {
      "file": "teamsWorkflowCard.ts",
      "path": "scripts/catalog/biz-library/teamsWorkflowCard.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "safeUrl.ts",
      "path": "scripts/catalog/biz-library/safeUrl.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
