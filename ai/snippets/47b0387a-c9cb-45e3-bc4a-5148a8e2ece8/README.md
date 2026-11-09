# workflowLogModelAliases

ID: 47b0387a-c9cb-45e3-bc4a-5148a8e2ece8
Revision: 1
Fingerprint: 67291e3e3115b2c5402630f17467a39a49969445a1c00c92761ee7ccea11de2f

## 用途
Canonical workflow_api_logs `modelName` for rollups (menu `value`, not displayName).
- workflowLogModelAliases.ts の処理を他プロジェクトで再利用するとき。
- Canonical workflow_api_logs `modelName` for rollups (menu `value`, not displayName).

## 適さない場面
- 他案件へのそのままの流用
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- workflowLogModelAliases.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル workflowLogModelAliases.ts を配置し、import/パスを調整する。
3. Example.ts を参考に呼び出す。

## 使用例
- Example.ts

## 調整できる箇所
- 配置先・名前を対象アプリの規約に合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- アプリ固有の概念・名称・定数に依存する。そのままでは他案件に流用できないため、必要な部分だけを抜き出して改変して使うこと（設計の参考用）。
- 個別アプリとの組み合わせは未検証。
- 利用先での動作を検証する。
- draft: 案件固有の前提を確認し、再利用に必要な変更を行ってください

## 導入先での確認
- 対象アプリの型チェック／構文チェックを実行する。
- 使用例の入出力を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-admin/backend/src/utils/workflowLogModelAliases.ts",
    "commit": "3c7ec1a26edb202d6f8dcbf8b487dd3849931621",
    "sha256": "084310a20851d16643a2674b0c4efff52629ce9cdd95416aa2da98c05479c7f6",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-admin/backend/src/utils/workflowLogModelAliases.ts"
  },
  "provenance": [
    {
      "file": "workflowLogModelAliases.ts",
      "path": "narekomu-ai-admin/backend/src/utils/workflowLogModelAliases.ts",
      "commit": "3c7ec1a26edb202d6f8dcbf8b487dd3849931621",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
