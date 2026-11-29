# 調査から承認付き配信計画までのAIワークフロー

ID: efb1bc8e-fcc5-48f9-9a01-4f709b4b8599
Revision: 3
Fingerprint: 7b29ec3d613d994a7bb59f8512fbad874113f1c76a8cfa6b69b72dff73c58b2e

## 用途
調査の根拠、ブリーフ生成、承認、配信計画をDAGとしてつなぎ、再試行と承認待ちを確認します。
- 調査から承認付き配信計画までのAIワークフローが必要な案件の実装で。
- 調査の根拠、ブリーフ生成、承認、配信計画をDAGとしてつなぎ、再試行と承認待ちを確認します。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- workflowResearchBriefApproval.ts
- workflowDag.ts
- assistantResearchEvidence.ts
- workflowApprovalQuorum.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル workflowResearchBriefApproval.ts、workflowDag.ts、assistantResearchEvidence.ts、workflowApprovalQuorum.ts を同じフォルダへ配置し、import パスを調整する。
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
- ローカルの生成処理と配信計画を使います。実行台帳のCAS、承認サービス、送信outboxは呼び出し側に接続します。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（workflowResearchBriefApproval.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/workflowResearchBriefApproval.ts",
    "commit": null,
    "sha256": "4d1f32cb551a2f6644d4e741662bdddacc0bf152784fdd4f943b8577f72d9d76",
    "modified": false
  },
  "provenance": [
    {
      "file": "workflowResearchBriefApproval.ts",
      "path": "scripts/catalog/biz-library/workflowResearchBriefApproval.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "workflowDag.ts",
      "path": "scripts/catalog/biz-library/workflowDag.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "assistantResearchEvidence.ts",
      "path": "scripts/catalog/biz-library/assistantResearchEvidence.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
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
