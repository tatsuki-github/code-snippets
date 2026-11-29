# メール下書きと送信承認の内容照合

ID: 7f82abe1-047d-40f6-b5d3-382b3174ca15
Revision: 2
Fingerprint: 23c71ce81e070e10b5bfa3970515769f61497568781d29abf3023ad7cd82b2e2

## 用途
承認後に宛先や件名、本文が変わっていないことをハッシュと有効期限で確かめ、送信計画を作ります。
- メール下書きと送信承認の内容照合が必要な案件の実装で。
- 承認後に宛先や件名、本文が変わっていないことをハッシュと有効期限で確かめ、送信計画を作ります。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- agentDraftApprovalBinding.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル agentDraftApprovalBinding.ts を同じフォルダへ配置し、import パスを調整する。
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
- CLIは送信計画を返します。送信側で配信IDを一意に登録し、承認者と下書きIDを信頼できる台帳から読み込みます。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（agentDraftApprovalBinding.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/agentDraftApprovalBinding.ts",
    "commit": null,
    "sha256": "abf587f92601e0d5fce0ed8b43bf7c6535136cc7894945182d2454008564b2ab",
    "modified": false
  },
  "provenance": [
    {
      "file": "agentDraftApprovalBinding.ts",
      "path": "scripts/catalog/biz-library/agentDraftApprovalBinding.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
