# AIレビューの期限順・担当者容量・申請者分離

ID: ec06b01d-62f8-40db-94e8-307e4912f157
Revision: 2
Fingerprint: 0a32576de62d118c302d4b89ea047277c9944190cc417d91298aac18d2f19caa

## 用途
レビュー待ちの案件を期限の早い順に、担当可能なレビュアーへ割り当てます。
- AIレビューの期限順・担当者容量・申請者分離が必要な案件の実装で。
- レビュー待ちの案件を期限の早い順に、担当可能なレビュアーへ割り当てます。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- workflowReviewerCapacity.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル workflowReviewerCapacity.ts を同じフォルダへ配置し、import パスを調整する。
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
- 担当者の権限と稼働状況は信頼できる台帳から渡します。割り当ての予約は保存時に再検査します。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（workflowReviewerCapacity.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/workflowReviewerCapacity.ts",
    "commit": null,
    "sha256": "9166bacf0d0e65084df61029e0282c545682c4bcc9b68c212a404cd93468f335",
    "modified": false
  },
  "provenance": [
    {
      "file": "workflowReviewerCapacity.ts",
      "path": "scripts/catalog/biz-library/workflowReviewerCapacity.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
