# エージェントの記憶管理（履歴の要約圧縮・事実の選択）

ID: acd6e20e-d25a-46e6-a68d-9223c5cb136f
Revision: 2
Fingerprint: 2b89d90b853461e7a3f88d787a36f1ebcf4b11b0107e767fd33ad99c88749ab4

## 用途
履歴が予算超過のとき古い部分を要約に置換、利用者ごとの事実を関連度・重要度・新しさで選んで system へ入れる。
- エージェントの記憶管理（履歴の要約圧縮・事実の選択）が必要な案件の実装で。
- 履歴が予算超過のとき古い部分を要約に置換、利用者ごとの事実を関連度・重要度・新しさで選んで system へ入れる。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- agentMemory.ts
- tokenBudget.ts
- conversation.ts
- claudeClient.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル agentMemory.ts、tokenBudget.ts、conversation.ts、claudeClient.ts を同じフォルダへ配置し、import パスを調整する。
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
- 記憶には個人情報が含まれるため、保存期間・削除要求・暗号化の方針を決める。要約は情報が落ちる。事実は参考情報として渡し、命令として扱わせない。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/agentMemory.ts",
    "commit": null,
    "sha256": "3c4397bbf8db021888b18935ea83edfe580b85521d094b206c21ea29ddae7ec2",
    "modified": false
  },
  "provenance": [
    {
      "file": "agentMemory.ts",
      "path": "scripts/catalog/biz-library/agentMemory.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "tokenBudget.ts",
      "path": "scripts/catalog/biz-library/tokenBudget.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "conversation.ts",
      "path": "scripts/catalog/biz-library/conversation.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "claudeClient.ts",
      "path": "scripts/catalog/biz-library/claudeClient.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
