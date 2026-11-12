# sessionDeletionTombstone

ID: d638689d-8d6b-4e6a-a49e-c6209e5c4071
Revision: 1
Fingerprint: 5047ae81217b1f5a59454d219aaf0587ffc50bc85381a765ac2e34f7a0618c9f

## 用途
削除後 24h 以内の遅延 upsert / インライン永続による「会話復活」を防ぐ tombstone。
- sessionDeletionTombstone.ts の処理を他プロジェクトで再利用するとき。
- 削除後 24h 以内の遅延 upsert / インライン永続による「会話復活」を防ぐ tombstone。

## 適さない場面
- 他案件へのそのままの流用
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- sessionDeletionTombstone.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル sessionDeletionTombstone.ts を配置し、import/パスを調整する。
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
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-chatbot/backend/src/utils/sessionDeletionTombstone.ts",
    "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
    "sha256": "e1005a245dcd528d3bd79a84bdb28fd720bbc74ea3094ba5b910e59f3ef0149b",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-chatbot/backend/src/utils/sessionDeletionTombstone.ts"
  },
  "provenance": [
    {
      "file": "sessionDeletionTombstone.ts",
      "path": "narekomu-ai-chatbot/backend/src/utils/sessionDeletionTombstone.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
