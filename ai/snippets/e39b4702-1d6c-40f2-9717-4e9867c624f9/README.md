# contactIssueList

ID: e39b4702-1d6c-40f2-9717-4e9867c624f9
Revision: 1
Fingerprint: 80228836e5bdd7d5c01aeb0f432b753de10d83de038631ae6d3376ffd836b0ba

## 用途
Backlog の「未対応」に相当する一覧表示用ステータス（楽観表示で API の誤った完了等を上書きする）。
- contactIssueList.ts の処理を他プロジェクトで再利用するとき。
- Backlog の「未対応」に相当する一覧表示用ステータス（楽観表示で API の誤った完了等を上書きする）。

## 適さない場面
- 他案件へのそのままの流用
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- contactIssueList.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル contactIssueList.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-console/frontend/src/utils/contactIssueList.ts",
    "commit": "db7b7dd88ccd2341113885ea1e6a1ad54a4f4b8a",
    "sha256": "48c97d892ae575864b8cf614e3214c1c47b9189acdaee1aaf17b9dbd5535fccb",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-console/frontend/src/utils/contactIssueList.ts"
  },
  "provenance": [
    {
      "file": "contactIssueList.ts",
      "path": "narekomu-ai-console/frontend/src/utils/contactIssueList.ts",
      "commit": "db7b7dd88ccd2341113885ea1e6a1ad54a4f4b8a",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
