# authCookiePrefix（narekomu-ai-agent-teams）

ID: d1b15d1d-ac04-45ac-9f05-a578aab98eec
Revision: 1
Fingerprint: 5c5afea0a46c1c776c4838c6e42fac386be19be5f80ca6a876951456ccc4dbcc

## 用途
Prepended to auth cookie names when set (e.g. `dev.` → `dev.sid_teams`).
- authCookiePrefix.ts の処理を他プロジェクトで再利用するとき。
- Prepended to auth cookie names when set (e.g. `dev.` → `dev.sid_teams`).

## 適さない場面
- 他案件へのそのままの流用
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- authCookiePrefix.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル authCookiePrefix.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-agent-teams/backend/src/utils/authCookiePrefix.ts",
    "commit": "e27c924c226944d9fc2e7e3dd90a7a6a139b6f30",
    "sha256": "f715cde8be8a75c2c0aee8460932ad1414315da151a2024fbacbe42f52ffd2d4",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-agent-teams/backend/src/utils/authCookiePrefix.ts"
  },
  "provenance": [
    {
      "file": "authCookiePrefix.ts",
      "path": "narekomu-ai-agent-teams/backend/src/utils/authCookiePrefix.ts",
      "commit": "e27c924c226944d9fc2e7e3dd90a7a6a139b6f30",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
