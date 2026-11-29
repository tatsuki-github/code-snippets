# AIワークフローの役割別承認・否決・提案版照合

ID: 65b33226-48a7-4fce-8fe1-1cf702f1ce29
Revision: 2
Fingerprint: 02fe8ae078febddabdf1f455fd7fd1ee8963b4a5bf9d1279b2e7d7410cd71748

## 用途
同じ提案版に対する承認を役割別に数え、担当者の二重投票と自分の申請の承認を防ぎます。
- AIワークフローの役割別承認・否決・提案版照合が必要な案件の実装で。
- 同じ提案版に対する承認を役割別に数え、担当者の二重投票と自分の申請の承認を防ぎます。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- workflowApprovalQuorum.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル workflowApprovalQuorum.ts を同じフォルダへ配置し、import パスを調整する。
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
- 承認者の一覧はサーバーから渡します。承認後の操作は提案ダイジェストと結び付け、永続ストアで一度だけ確定します。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（workflowApprovalQuorum.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/workflowApprovalQuorum.ts",
    "commit": null,
    "sha256": "54ab8e4bbdc62a168196b9811c91bf005d9cff65864b24f61e2774e92e0b9a6e",
    "modified": false
  },
  "provenance": [
    {
      "file": "workflowApprovalQuorum.ts",
      "path": "scripts/catalog/biz-library/workflowApprovalQuorum.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
